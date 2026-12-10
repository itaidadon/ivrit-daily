"""One-off spike (P0 step A, 2026-12-10): which speech-to-text handles learners' accented Hebrew?

Compares ElevenLabs Scribe and ivrit-ai/whisper-large-v3-turbo (faster-whisper) on short sentences read by
a native voice (control) and by English-accented voices, including sentences read WITH a learner mistake.
For "Say it back" the transcript must keep the mistake (so we can flag it), not silently correct it.
Recordings are synthetic stand-ins until real learner audio exists; results go to the run log and
storage audio/stt-spike/results.json (clips alongside for listening).
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
import time

import httpx

from . import db, tts
from .text import strip_nikud

# (target the learner should say, what they actually say). Same text = read correctly.
SENTENCES = [
    ("אני רוצה לקנות לחם בשוק", None),
    ("הכנסת תצביע על החוק מחר בבוקר", None),
    ("מזג האוויר היום חם מאוד", None),
    ("אנחנו גרים ליד הים בתל אביב", None),
    ("הוא שותה קפה עם חלב כל בוקר", None),
    ("הילדים הולכים לבית הספר ברגל", "הילדים הולכות לבית הספר ברגל"),
    ("קניתי ספר חדש בחנות", "קניתי ספר חדשה בחנות"),
    ("היא נסעה לירושלים באוטובוס", "היא נסע לירושלים באוטובוס"),
]
VOICES = {  # name -> (voice id, accent)
    "dalit": ("MEuFCMd6dNJqQaLoEa8r", "native"),
    "sarah": ("EXAVITQu4vr4xnSDxMaL", "American English"),
    "george": ("JBFqnCBsd6RMkjVDRZzb", "British English"),
}
WHISPER = "ivrit-ai/whisper-large-v3-turbo-ct2"


def norm(s: str) -> list[str]:
    return re.sub(r"[^א-ת ]", " ", strip_nikud(s)).split()


def wer(ref: str, hyp: str) -> float:
    r, h = norm(ref), norm(hyp)
    d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1]))
    return d[len(h)] / max(1, len(r))


def scribe(mp3: bytes) -> str:
    for lang in ("he", None):
        data = {"model_id": "scribe_v2"} | ({"language_code": lang} if lang else {})
        r = httpx.post("https://api.elevenlabs.io/v1/speech-to-text", headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"]},
                       data=data, files={"file": ("clip.mp3", mp3, "audio/mpeg")}, timeout=120)
        if r.status_code < 400:
            return r.json().get("text", "")
        err = f"{r.status_code} {r.text[:200]}"
    raise RuntimeError(f"Scribe {err}")


def decode(path: str):
    """16 kHz mono float32 via ffmpeg (avoids PyAV version clashes in faster-whisper's own decoder)."""
    import numpy as np
    import imageio_ffmpeg
    pcm = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-nostdin", "-loglevel", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", "16000", "-"],
                         check=True, capture_output=True).stdout
    return np.frombuffer(pcm, np.int16).astype(np.float32) / 32768.0


def run(log) -> dict:
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-U", "faster-whisper", "imageio-ffmpeg"], check=True)
    from faster_whisper import WhisperModel

    model = WhisperModel(WHISPER, device="cpu", compute_type="int8")
    rows = []
    tmp = tempfile.mkdtemp()
    for vi, (name, (voice_id, accent)) in enumerate(VOICES.items()):
        for si, (target, spoken) in enumerate(SENTENCES):
            said = spoken or target
            mp3, _ = tts.speak(voice_id, said)
            url = db.upload_audio(f"stt-spike/{name}-{si}.mp3", mp3)
            path = os.path.join(tmp, f"{name}-{si}.mp3")
            open(path, "wb").write(mp3)
            t = time.time()
            try:
                sc = scribe(mp3)
            except Exception as e:  # e.g. key without speech_to_text permission: still measure Whisper
                if not rows:
                    log(f"  scribe unavailable: {e}"[:300])
                sc = ""
            t_sc = time.time() - t
            t = time.time()
            segs, _ = model.transcribe(decode(path), language="he", beam_size=5)
            wh = " ".join(s.text for s in segs).strip()
            t_wh = time.time() - t
            row = dict(voice=name, accent=accent, target=target, said=said, mistake=spoken is not None, url=url,
                       scribe=sc, scribe_wer=round(wer(said, sc), 3), scribe_s=round(t_sc, 1),
                       whisper=wh, whisper_wer=round(wer(said, wh), 3), whisper_s=round(t_wh, 1))
            if spoken:  # did the transcript keep the learner's mistake?
                wrong = [w for w in norm(spoken) if w not in norm(target)]
                row["scribe_kept_mistake"] = all(w in norm(sc) for w in wrong)
                row["whisper_kept_mistake"] = all(w in norm(wh) for w in wrong)
            rows.append(row)
            log(f"  {name:6} #{si} scribe wer {row['scribe_wer']:.2f} ({row['scribe_s']}s) | whisper wer {row['whisper_wer']:.2f} ({row['whisper_s']}s)"
                + (f" | kept mistake: scribe {row['scribe_kept_mistake']}, whisper {row['whisper_kept_mistake']}" if spoken else ""))
            log(f"         said: {said}\n         scribe: {sc}\n         whisper: {wh}")

    def avg(k, f=lambda r: True):
        v = [r[k] for r in rows if f(r)]
        return round(sum(v) / len(v), 3) if v else None

    summary = {
        "scribe_wer_native": avg("scribe_wer", lambda r: r["accent"] == "native"),
        "scribe_wer_accented": avg("scribe_wer", lambda r: r["accent"] != "native"),
        "whisper_wer_native": avg("whisper_wer", lambda r: r["accent"] == "native"),
        "whisper_wer_accented": avg("whisper_wer", lambda r: r["accent"] != "native"),
        "scribe_kept_mistakes": sum(r.get("scribe_kept_mistake", False) for r in rows),
        "whisper_kept_mistakes": sum(r.get("whisper_kept_mistake", False) for r in rows),
        "mistake_clips": sum(r["mistake"] for r in rows),
        "scribe_avg_s": avg("scribe_s"),
        "whisper_avg_s_cpu": avg("whisper_s"),
    }
    log("SUMMARY " + json.dumps(summary))
    out = json.dumps({"summary": summary, "rows": rows}, ensure_ascii=False, indent=1).encode()
    st = db.sb().storage.from_(db.AUDIO_BUCKET)
    try:  # the audio bucket only takes audio types; the log above already has every result
        st.upload("stt-spike/results.json", out, {"content-type": "application/json", "upsert": "true"})
    except Exception as e:
        log(f"  results.json not uploaded: {type(e).__name__}")
    return summary
