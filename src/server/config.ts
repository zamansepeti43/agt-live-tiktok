import { resolve } from 'node:path';
import type { Mode } from '../shared/types.js';
export interface Config { host: string; port: number; origin: string; secret: string; dataDir: string; mode: Mode; publicDir: string; ttsVoice: string }
export function config(env: NodeJS.ProcessEnv = process.env): Config {
  const secret = env.WEBHOOK_SECRET ?? '';
  if (secret.length < 32) throw new Error('Run npm run setup: WEBHOOK_SECRET must be at least 32 characters');
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid PORT');
  const mode = env.MODE ?? 'demo';
  if (mode !== 'demo' && mode !== 'live') throw new Error('MODE must be demo or live');
  const origin = new URL(env.PUBLIC_ORIGIN ?? `http://localhost:${port}`).origin;
  return { host: env.HOST ?? '127.0.0.1', port, origin, secret, mode,
    dataDir: resolve(env.DATA_DIR ?? 'data'), publicDir: resolve('dist/public'), ttsVoice: env.TTS_VOICE ?? '' };
}
