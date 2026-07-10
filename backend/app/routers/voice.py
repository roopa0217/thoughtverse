"""Voice capture: browser audio -> ElevenLabs Scribe STT -> transcript.

The audio is forwarded in memory and discarded immediately; only the transcript
enters the dump pipeline (disclosed in the privacy copy).
"""
import httpx
from fastapi import APIRouter, Depends, HTTPException, UploadFile

from ..config import get_settings
from ..models import User
from ..schemas import TranscriptOut
from ..security import get_current_user

router = APIRouter(prefix="/api/voice", tags=["voice"])

MAX_AUDIO_BYTES = 25 * 1024 * 1024


@router.post("/transcribe", response_model=TranscriptOut)
async def transcribe(audio: UploadFile, user: User = Depends(get_current_user)):
    s = get_settings()
    if not s.elevenlabs_api_key:
        raise HTTPException(
            status_code=503,
            detail="Voice capture isn't configured yet (missing ELEVENLABS_API_KEY). Type your thought instead.",
        )
    data = await audio.read()
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Recording too long")

    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.post(
            "https://api.elevenlabs.io/v1/speech-to-text",
            headers={"xi-api-key": s.elevenlabs_api_key},
            data={"model_id": s.elevenlabs_stt_model},
            files={"file": (audio.filename or "capture.webm", data, audio.content_type or "audio/webm")},
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Transcription failed — try again or type it")
    text = (resp.json().get("text") or "").strip()
    if not text:
        raise HTTPException(status_code=422, detail="Couldn't hear anything in that recording")
    return TranscriptOut(text=text)
