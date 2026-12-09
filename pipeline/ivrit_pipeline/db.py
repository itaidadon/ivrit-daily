"""Supabase writes with the service role (pipeline only; never shipped to the app)."""
from __future__ import annotations

import os
from functools import lru_cache

from .config import AUDIO_BUCKET


@lru_cache
def sb():
    from supabase import create_client

    return create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_ROLE_KEY"])


def version_level(level: float) -> float:
    """Same rule as web/src/lib/level.ts versionLevel: round down to the half, max 8.5."""
    level = min(8.99, max(1.0, float(level)))
    return min(8.5, int(level * 2) / 2)


def levels_in_use(default: list[float]) -> tuple[list[float], dict[float, set[str]]]:
    """Version levels learners need (plus neighbours for instant too easy / too hard) and the voices per level."""
    rows = sb().table("profiles").select("level, voice_pref").eq("onboarded", True).execute().data or []
    if not rows:
        return sorted(default), {lv: {"dalit"} for lv in default}
    voices: dict[float, set[str]] = {}
    levels: set[float] = set()
    for r in rows:
        v = version_level(r["level"])
        voices.setdefault(v, set()).add(r["voice_pref"])
        levels.update(x for x in (v - 0.5, v, v + 0.5) if 1.0 <= x <= 8.5)
    return sorted(levels), voices


def ensure_bucket():
    st = sb().storage
    if not any(b.name == AUDIO_BUCKET for b in st.list_buckets()):
        st.create_bucket(AUDIO_BUCKET, options={"public": True})


def upload_audio(path: str, data: bytes) -> str:
    st = sb().storage.from_(AUDIO_BUCKET)
    st.upload(path, data, {"content-type": "audio/mpeg", "upsert": "true"})
    return st.get_public_url(path)


def upsert_story(row: dict) -> int:
    r = sb().table("stories").upsert(row, on_conflict="pack_id,date,category,slot").execute()
    return r.data[0]["id"]


def find_story(date: str, category: str, slot: int):
    r = sb().table("stories").select("id, status, fact_sheet").eq("pack_id", "he").eq("date", date).eq("category", category).eq("slot", slot).execute()
    return r.data[0] if r.data else None


def existing_version(story_id: int, level: float):
    r = sb().table("article_versions").select("id, audio, body_nikud").eq("story_id", story_id).eq("level", level).is_("owner_user_id", "null").execute()
    return r.data[0] if r.data else None


def delete_version(version_id: int):
    sb().table("article_versions").delete().eq("id", version_id).execute()


def insert_version(row: dict) -> int:
    return sb().table("article_versions").insert(row).execute().data[0]["id"]


def set_audio(version_id: int, audio: dict):
    sb().table("article_versions").update({"audio": audio}).eq("id", version_id).execute()


def upsert_lemmas(entries: list[dict]) -> dict[tuple[str, str], int]:
    """entries: {lemma_nikud, lemma_plain, pos, translit, en, fr, es}. Returns (lemma_nikud, pos) -> id."""
    uniq = {(e["lemma_nikud"], e["pos"]): e for e in entries}
    rows = [dict(pack_id="he", lemma_nikud=k[0], lemma_plain=e["lemma_plain"], pos=k[1], translit=e.get("translit")) for k, e in uniq.items()]
    data = sb().table("lemmas").upsert(rows, on_conflict="pack_id,lemma_nikud,pos").execute().data
    ids = {(d["lemma_nikud"], d["pos"]): d["id"] for d in data}
    tr = [dict(lemma_id=ids[k], ui_lang=lang, gloss=e[lang]) for k, e in uniq.items() for lang in ("en", "fr", "es")]
    sb().table("lemma_translations").upsert(tr, on_conflict="lemma_id,ui_lang", ignore_duplicates=True).execute()
    return ids


def insert_tokens(rows: list[dict], gloss_rows: list[dict]):
    sb().table("tokens").insert(rows).execute()
    sb().table("token_glosses").insert(gloss_rows).execute()
