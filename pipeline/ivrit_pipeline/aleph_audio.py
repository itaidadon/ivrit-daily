"""Voice every Aleph lesson text (pipeline/aleph_texts.json) with each voice, word timings included.

Clips go to the public audio bucket under aleph/<voice>/<key>.mp3; the manifest aleph/manifest.json maps
text -> voice -> {url, timings}. Texts already in the manifest are skipped, so a rerun only voices new ones.
Lesson texts are short and isolated, so they are sent with their nikud (an unvowelled syllable or one-word
clip has no context to pick the right reading).
"""
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

TEXTS = Path(__file__).resolve().parent.parent / "aleph_texts.json"
MANIFEST = "aleph/manifest.json"

# What the voice is sent for a text it reads wrong, keyed by the text the lesson shows. Nikud doesn't mark stress,
# so a word stressed on an earlier syllable can need a hint. Changing an entry re-voices that text on the next run.
SPOKEN: dict[str, str] = {
    "אֵלֶּה": "אֵֽלֶּה",  # meteg under the alef: E-le, not e-LE (Itai picked this take, 2026-12-16)
    "אֻלְפָּן": "אולפן",  # with nikud the voice said "ulfan"; the plain spelling gives a clear p (Itai, 2026-12-16)
    "כָ": "חָ",  # a lone kaf without dagesh came out as "ka"; het is the same sound in modern Hebrew (Itai, 2026-12-16)
}


def spoken(text: str) -> str:
    if text in SPOKEN:
        return SPOKEN[text]
    # A lone word or syllable with sin (שׂ) can come out as "sh" (Itai heard "shade" for שָׂדֶה): sin sounds exactly
    # like samekh, so send ס. Sentences give the voice enough context and are left alone.
    if " " not in text.strip():
        text = re.sub("ש([\u05b0-\u05c1\u05c3-\u05c7]*)\u05c2", "ס\\1", text)
        # Same idea for a kaf with dagesh inside a word (סֻכָּה came out "sukha"): send ק, which sounds the same.
        text = re.sub("(?<=[\u05b0-\u05c7])כ(?=[\u05b0-\u05bb\u05bd-\u05c7]*\u05bc)", "ק", text)
        return text
    return text


def clip_key(voice: str, text: str) -> str:
    return hashlib.sha1(f"{voice}|{text}".encode()).hexdigest()[:16]


def plan(texts: list[str], manifest: dict, voices: list[str]) -> list[tuple[str, str]]:
    """(text, voice) pairs still to voice: missing, or voiced from a different spoken form than SPOKEN now gives."""
    return [(t, v) for t in texts for v in voices if manifest.get(t, {}).get(v, {}).get("spoken", t) != spoken(t) or v not in manifest.get(t, {})]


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
            audio, timings = tts.speak(config.VOICES[voice], spoken(text))
        except Exception as e:
            log(f"    {text} ({voice}) failed: {e}")
            continue
        key = clip_key(voice, text) if spoken(text) == text else clip_key(voice, spoken(text))
        url = db.upload_audio(f"aleph/{voice}/{key}.mp3", audio)
        entry = {"url": url, "timings": timings} | ({"spoken": spoken(text)} if spoken(text) != text else {})
        manifest.setdefault(text, {})[voice] = entry
        if i % 20 == 19:
            log(f"    {i + 1}/{len(todo)}")
    st.upload(MANIFEST, json.dumps(manifest, ensure_ascii=False).encode(), {"content-type": "application/json", "upsert": "true", "cache-control": "300"})
    log(f"aleph audio: manifest has {len(manifest)} texts")
