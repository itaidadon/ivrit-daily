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
    sb().table("lemma_translations").upsert(tr, on_conflict="lemma_id,ui_lang").execute()
    return ids


def lemmas_for_date(date: str) -> list[dict]:
    """Lemmas used by the date's shared versions, with one contextual English gloss as a hint."""
    stories = sb().table("stories").select("id").eq("date", date).execute().data or []
    vids = [v["id"] for v in (sb().table("article_versions").select("id").in_("story_id", [s["id"] for s in stories]).execute().data or [])] if stories else []
    if not vids:
        return []
    toks = sb().table("tokens").select("version_id, idx, lemma_id, lemmas(id, lemma_nikud, pos)").in_("version_id", vids).not_.is_("lemma_id", "null").execute().data or []
    gl = sb().table("token_glosses").select("version_id, idx, gloss").in_("version_id", vids).eq("ui_lang", "en").execute().data or []
    hint = {(g["version_id"], g["idx"]): g["gloss"] for g in gl}
    out: dict[int, dict] = {}
    for t in toks:
        l = t["lemmas"]
        out.setdefault(l["id"], dict(id=l["id"], lemma_nikud=l["lemma_nikud"], pos=l["pos"], hint=hint.get((t["version_id"], t["idx"]), "")))
    return list(out.values())


def glosses_for_date(date: str) -> list[dict]:
    """Content-word tokens of the date's versions with their current glosses: {version_id, idx, surface_nikud, pos, en, fr, es}."""
    stories = sb().table("stories").select("id").eq("date", date).execute().data or []
    vids = [v["id"] for v in (sb().table("article_versions").select("id").in_("story_id", [s["id"] for s in stories]).execute().data or [])] if stories else []
    out = []
    for vid in vids:
        toks = sb().table("tokens").select("idx, surface_nikud, pos").eq("version_id", vid).in_("pos", ["noun", "verb", "adjective"]).execute().data or []
        gl = sb().table("token_glosses").select("idx, ui_lang, gloss").eq("version_id", vid).execute().data or []
        g = {(r["idx"], r["ui_lang"]): r["gloss"] for r in gl}
        out += [dict(version_id=vid, idx=t["idx"], surface_nikud=t["surface_nikud"], pos=t["pos"],
                     en=g.get((t["idx"], "en"), ""), fr=g.get((t["idx"], "fr"), ""), es=g.get((t["idx"], "es"), "")) for t in toks]
    return out


def update_glosses(rows: list[dict]):
    """rows: {version_id, idx, ui_lang, gloss}"""
    for r in rows:
        sb().table("token_glosses").update({"gloss": r["gloss"]}).eq("version_id", r["version_id"]).eq("idx", r["idx"]).eq("ui_lang", r["ui_lang"]).execute()


def update_lemmas(entries: list[dict], ids: dict[tuple[str, str], int]):
    for e in entries:
        lid = ids[(e["lemma_nikud"], e["pos"])]
        sb().table("lemmas").update({"lemma_plain": e["lemma_plain"]}).eq("id", lid).execute()
    tr = [dict(lemma_id=ids[(e["lemma_nikud"], e["pos"])], ui_lang=lang, gloss=e[lang]) for e in entries for lang in ("en", "fr", "es")]
    for i in range(0, len(tr), 500):
        sb().table("lemma_translations").upsert(tr[i:i + 500], on_conflict="lemma_id,ui_lang").execute()


def insert_tokens(rows: list[dict], gloss_rows: list[dict]):
    sb().table("tokens").insert(rows).execute()
    sb().table("token_glosses").insert(gloss_rows).execute()
