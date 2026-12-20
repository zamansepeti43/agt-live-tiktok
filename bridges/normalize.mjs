import { createHash } from 'node:crypto';
import { chatCommand, cleanChat } from './chat.mjs';
const object = v => v && typeof v === 'object' ? v : {};
const id = v => typeof v === 'string' ? v : typeof v === 'bigint' ? String(v) : typeof v === 'number' && Number.isSafeInteger(v) ? String(v) : '';
const integer = (v, fallback = 0) => Number.isSafeInteger(Number(v)) ? Number(v) : fallback;
const hash = fields => createHash('sha256').update(JSON.stringify(fields)).digest('hex');

/** Normalize TikTok-Live-Connector and TikFinity Desktop legacy event payloads. */
export function normalize(kind, payload, context, now = Date.now()) {
  if (kind === 'member' || kind === 'roomUser') kind = 'join';
  const d = object(payload), u = object(d.user), common = object(d.common);
  const rawName = u.nickname || u.displayId || d.nickname || d.uniqueId || d.username || 'Viewer';
  const name = String(rawName).slice(0, 128);
  // TikFinity's local Event API commonly supplies nickname/uniqueId rather than user.id.
  const userId = id(u.id) || id(d.userId) || id(u.userId) || id(d.uniqueId) || id(d.username) || `name:${String(rawName).toLowerCase()}`;
  // TikFinity local payloads do not always include roomId. One local bridge is bound to one LIVE.
  const roomId = id(context.roomId) || id(d.roomId) || (context.source === 'tikfinity' ? 'tikfinity-local-live' : '');
  if (!userId || !roomId) return null;
  const msgId = id(common.msgId) || id(common.messageId) || id(d.msgId) || id(d.messageId);
  const base = { source: context.source, roomId, timestamp: now, kind, user: { id: userId, name } };
  if (kind === 'gift') {
    const g = object(d.gift), x = object(d.extendedGiftInfo);
    const giftName = String(g.name || x.name || d.giftName || d.name || 'Gift').slice(0,80);
    const giftId = id(d.giftId) || id(g.id) || `name:${giftName.toLocaleLowerCase('tr')}`;
    const recipient = object(d.toUser);
    const recipientId = id(recipient.id) || id(d.receiverUserId);
    const recipientName = String(recipient.displayId || d.receiverUsername || '').toLowerCase().replace(/^@/, '');
    if (recipientId && context.hostId && recipientId !== context.hostId) return null;
    if (recipientName && context.hostUsername && recipientName !== context.hostUsername.toLowerCase().replace(/^@/, '')) return null;
    if (recipientId && !context.hostId && !recipientName) return null;
    const coins = integer(g.diamondCount ?? x.diamondCount ?? x.diamond_count ?? d.diamondCount ?? d.coins ?? d.giftValue, 1);
    const repeat = integer(d.repeatCount ?? d.repeat ?? g.repeatCount, 1);
    const type = integer(g.type ?? g.giftType ?? d.giftType);
    const group = id(d.groupId) || id(d.streakId) || id(d.comboId);
    const ended = d.repeatEnd === true || d.repeatEnd === 1 || d.repeatEnd === 'true';
    if (coins < 1 || coins > 1000000 || repeat < 1 || repeat > 10000) return null;
    // Some TikFinity gift frames omit msgId/groupId. A short stable time bucket prevents a hard drop.
    const series = group || msgId || `${giftId}:${Math.floor(now / 2500)}`;
    const eventId = hash([context.source, roomId, userId, giftId, series, repeat]);
    return { ...base, id: eventId, gift: { id: giftId, name: giftName, coins, repeat, streakId: series, ended } };
  }
  if (kind === 'comment') {
    const raw = d.content ?? d.comment ?? d.text ?? '', command = chatCommand(raw), text = context.forwardChat ? cleanChat(raw) : '';
    if (!command && !text) return null;
    return { ...base, id: msgId || hash([roomId,userId,kind,command,text,Math.floor(now/6000)]), command, ...(text ? { text } : {}) };
  }
  if (kind === 'like') {
    const count = integer(d.count ?? d.likeCount ?? d.totalLikeCount, 1);
    if (count < 1) return null;
    return { ...base, id: msgId || hash([roomId,userId,kind,Math.floor(now/2000)]), count: Math.min(5000,count) };
  }
  if (kind === 'follow') return { ...base, id: msgId || hash([roomId,userId,kind,new Date(now).toISOString().slice(0,10)]) };
  if (kind === 'join') return { ...base, id: msgId || hash([context.source,roomId,userId,kind,Math.floor(now/60000)]) };
  return null;
}
