"""ElevenLabs v3 speech with per-character alignment -> word timings."""
from __future__ import annotations

import base64
import os

import httpx

from .config import TTS_MODEL
from .text import word_timings


def speak(voice_id: str, text: str) -> tuple[bytes, list[list[float]]]:
    r = httpx.post(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps",
        headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"]},
        params={"output_format": "mp3_44100_128"},
        json={"text": text, "model_id": TTS_MODEL, "language_code": "he"},
        timeout=300,
    )
    if r.status_code >= 400:
        raise RuntimeError(f"ElevenLabs {r.status_code}: {r.text[:300]}")
    j = r.json()
    al = j.get("alignment") or {}
    timings = word_timings(text, al.get("character_start_times_seconds", []), al.get("character_end_times_seconds", []))
    return base64.b64decode(j["audio_base64"]), timings
