"""Voice every Aleph lesson text (pipeline/aleph_texts.json) with each voice, word timings included.

Clips go to the public audio bucket under aleph/<voice>/<key>.mp3; the manifest aleph/manifest.json maps
text -> voice -> {url, timings}. Texts already in the manifest are skipped, so a rerun only voices new ones.
Lesson texts are short and isolated, so they are sent with their nikud (an unvowelled syllable or one-word
clip has no context to pick the right reading).
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

TEXTS = Path(__file__).resolve().parent.parent / "aleph_texts.json"
MANIFEST = "aleph/manifest.json"


def clip_key(voice: str, text: str) -> str:
    return hashlib.sha1(f"{voice}|{text}".encode()).hexdigest()[:16]


def plan(texts: list[str], manifest: dict, voices: list[str]) -> list[tuple[str, str]]:
    """(text, voice) pairs still to voice."""
    return [(t, v) for t in texts for v in voices if v not in manifest.get(t, {})]


def run(log, voices: list[str] | None = None, redo: bool = False) -> None:
    from . import config, db, tts

    voices = voices or list(config.VOICES)
    texts = json.loads(TEXTS.read_text())
    db.ensure_bucket()
    st = db.sb().storage.from_(config.AUDIO_BUCKET)
    manifest: dict = {}
    if not redo:
        try:
            manifest = json.loads(st.download(MANIFEST))
        except Exception:
            manifest = {}
    manifest = {t: manifest[t] for t in texts if t in manifest}  # drop texts no lesson uses any more
    todo = plan(texts, manifest, voices)
    log(f"aleph audio: {len(texts)} texts, {len(todo)} clips to voice")
    for i, (text, voice) in enumerate(todo):
        try:
            audio, timings = tts.speak(config.VOICES[voice], text)
        except Exception as e:
            log(f"    {text} ({voice}) failed: {e}")
            continue
        url = db.upload_audio(f"aleph/{voice}/{clip_key(voice, text)}.mp3", audio)
        manifest.setdefault(text, {})[voice] = {"url": url, "timings": timings}
        if i % 20 == 19:
            log(f"    {i + 1}/{len(todo)}")
    st.upload(MANIFEST, json.dumps(manifest, ensure_ascii=False).encode(), {"content-type": "application/json", "upsert": "true", "cache-control": "300"})
    log(f"aleph audio: manifest has {len(manifest)} texts")
