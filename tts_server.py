from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel
import edge_tts

app = FastAPI()

class SpeechRequest(BaseModel):
    text: str
    voice: str = "tr-TR-AhmetNeural"
    language: str = "tr"

@app.post("/tts")
async def tts(req: SpeechRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Text is empty")

    voice = req.voice or "tr-TR-AhmetNeural"

    try:
        communicate = edge_tts.Communicate(
            req.text,
            voice,
            rate="+8%",
            volume="+0%"
        )

        audio = bytearray()

        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio.extend(chunk["data"])

        if not audio:
            raise RuntimeError("No audio generated")

        return Response(
            content=bytes(audio),
            media_type="audio/mpeg"
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/health")
def health():
    return {"status": "online", "voice": "tr-TR-AhmetNeural"}
