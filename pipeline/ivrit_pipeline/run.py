"""Nightly run: ingest -> select -> fact sheets -> leveled versions -> nikud -> glosses -> audio -> publish.

python -m ivrit_pipeline.run [--date YYYY-MM-DD] [--levels 2,4.5] [--max-stories N] [--no-audio] [--dry-run]
"""
from __future__ import annotations

import argparse
import hashlib
import time
import json
import re
import sys
import traceback
from datetime import date as Date

from . import config, ingest, llm, text


LOG: list[str] = []


def log(*a):
    line = " ".join(str(x) for x in a)
    LOG.append(line)
    print(line, file=sys.stderr, flush=True)


def save_run(run_id, status):
    """Keep the run log in Postgres so it can be read without GitHub log access."""
    if run_id is None:
        return
    from datetime import datetime, timezone

    from . import db

    db.sb().table("pipeline_runs").update({"status": status, "log": "\n".join(LOG)[-200000:], "finished_at": datetime.now(timezone.utc).isoformat()}).eq("id", run_id).execute()


def plan_slots(sel: llm.Selection) -> list[tuple[str, int, str, llm.Pick | None]]:
    """(category, slot, status, pick) for every story to produce; evergreen when a category has no pick."""
    out = []
    news = [p for p in sel.picks if p.category == "news"]
    heavy_used = False
    kept = []
    for p in news:
        if p.heavy and heavy_used:
            continue
        heavy_used |= p.heavy
        kept.append(p)
    for i, p in enumerate(kept[: config.SLOTS["news"] + config.EXTRA_NEWS]):
        out.append(("news", i, "ready" if i < config.SLOTS["news"] else "extra", p))
    for cat in ("culture", "cuisine"):
        picks = [p for p in sel.picks if p.category == cat][:2]
        if not picks:
            out.append((cat, 0, "ready", None))
        for i, p in enumerate(picks):
            out.append((cat, i, "ready" if i == 0 else "extra", p))
    return out


def evergreen_topic(cat: str, day: str) -> str:
    opts = config.EVERGREEN[cat]
    return opts[int(hashlib.sha1(f"{cat}{day}".encode()).hexdigest(), 16) % len(opts)]


def build_version(sheet: llm.FactSheet, cat: str, level: float, outlets: list[str]) -> dict:
    p = config.params_for(level)
    feedback = None
    for attempt in range(3):
        v = llm.write_version(sheet, cat, level, outlets, feedback=feedback)
        problems = text.validate_version(v.body, p["words"])
        if not problems:
            break
        feedback = "; ".join(problems)
        log(f"    retry {attempt + 1} at {level}: {feedback}")
    from . import nikud  # lazy: loads the model

    title_plain = " ".join(text.tokens(v.title.rstrip(".")))
    body_plain = "\n\n".join(" ".join(text.tokens(par)) for par in v.body.split("\n\n") if par.strip())
    title_nikud = nikud.add_nikud(title_plain)
    body_nikud = "\n\n".join(nikud.add_nikud(par) for par in body_plain.split("\n\n"))
    assert text.aligned(title_plain + " " + body_plain, title_nikud + " " + body_nikud), "nikud misaligned"
    all_nikud = text.tokens(title_nikud) + text.tokens(body_nikud)
    g = llm.gloss(all_nikud)
    if [t.i for t in g.tokens] != list(range(len(all_nikud))):
        g = llm.gloss(all_nikud)  # one retry for a malformed list
    return dict(v=v, title_plain=title_plain, body_plain=body_plain, title_nikud=title_nikud, body_nikud=body_nikud, gloss=g)


PREFIX_LETTERS = set("והבכלמש")


def repair_prefix_lemma(lemma: str, surface: str) -> str:
    """If the model returned a bare prefix (שֶׁ, וְ, הַ) as the lemma of a longer word, fall back to the
    word itself with its prefix letters removed, so the vault never shows a lone prefix."""
    plain = text.strip_nikud(lemma)
    word = text.strip_nikud(surface)
    letters = [c for c in word if "\u05d0" <= c <= "\u05ea"]
    if not (len(plain) <= 1 and plain in PREFIX_LETTERS and len(letters) > 2):
        return lemma
    # drop leading prefix letters (with their marks) while a 2+ letter word remains
    out, i = surface, 0
    while True:
        m = re.match(r"([\u05d0-\u05ea])([\u0591-\u05c7]*)", out)
        rest = [c for c in text.strip_nikud(out) if "\u05d0" <= c <= "\u05ea"]
        if not m or m.group(1) not in PREFIX_LETTERS or len(rest) <= 3 or i >= 2:
            break
        out, i = out[m.end():], i + 1
    out = re.sub(r"[^\u05d0-\u05ea\u0591-\u05c7]", "", out)
    # the article's doubling dagesh goes with the prefix; keep it only where a word-initial dagesh is normal
    m = re.match(r"([\u05d0-\u05ea])([\u0591-\u05c7]*)", out)
    if m and m.group(1) not in "בגדכפת":
        out = m.group(1) + m.group(2).replace("\u05bc", "") + out[m.end():]
    return out


def lemma_entries(rows: list[tuple[str, str, str]]) -> list[dict]:
    """Unique (lemma, pos) -> entry with full-spelling plain form and precise headword glosses for clues."""
    uniq: dict[tuple[str, str], str] = {}
    for lemma, pos, hint in rows:
        uniq.setdefault((lemma, pos), hint)
    keys = list(uniq)
    info: dict[int, llm.Headword] = {}
    try:
        for start in range(0, len(keys), 120):
            chunk = keys[start:start + 120]
            for h in llm.headwords([(l, p, uniq[(l, p)]) for l, p in chunk]).items:
                if 0 <= h.i < len(chunk):
                    info[start + h.i] = h
    except Exception as e:  # clues are nice to have; never lose the article over them
        log(f"    headwords failed: {type(e).__name__}: {e}")
    out = []
    for n, (lemma, pos) in enumerate(keys):
        h = info.get(n)
        fallback = uniq[(lemma, pos)]
        note = " · ktiv chaser" if h and h.chaser else ""
        out.append(dict(
            lemma_nikud=lemma, pos=pos,
            lemma_plain=(h.plain.strip() if h and h.plain.strip() else text.strip_nikud(lemma)),
            en=(h.en + note) if h else fallback, fr=(h.fr + note) if h else fallback, es=(h.es + note) if h else fallback,
        ))
    return out


def publish_version(story_id: int, level: float, b: dict, outlets_links: list[dict]) -> int:
    from . import db

    v, g = b["v"], b["gloss"]
    from .nikud import normalize_vav

    nikud_all = text.tokens(b["title_nikud"]) + text.tokens(b["body_nikud"])
    for t in g.tokens:
        t.lemma = normalize_vav(t.lemma)
        surface = nikud_all[t.i] if 0 <= t.i < len(nikud_all) else ""
        t.lemma = repair_prefix_lemma(t.lemma, surface)
    plain_toks = text.tokens(b["title_plain"]) + text.tokens(b["body_plain"])
    nikud_toks = text.tokens(b["title_nikud"]) + text.tokens(b["body_nikud"])
    entries = lemma_entries([(t.lemma, t.pos, t.en) for t in g.tokens])
    ids = db.upsert_lemmas(entries)
    vid = db.insert_version(dict(
        story_id=story_id, level=level, title=b["title_plain"], title_nikud=b["title_nikud"],
        body_plain=b["body_plain"], body_nikud=b["body_nikud"], sources=outlets_links, prompt_version=config.PROMPT_VERSION,
        key_lemmas=[], meta={"translations": {"en": v.title_en, "fr": v.title_fr, "es": v.title_es},
                             "ambiguous": [t.i for t in g.tokens if t.ambiguous]},
    ))
    tok_rows = [dict(version_id=vid, idx=t.i, surface_plain=text.word_of(plain_toks[t.i]), surface_nikud=text.word_of(nikud_toks[t.i]),
                     prefix=t.prefix or None, lemma_id=ids[(t.lemma, t.pos)], pos=t.pos, translit=t.translit) for t in g.tokens]
    gl_rows = [dict(version_id=vid, idx=t.i, ui_lang=lang, gloss=getattr(t, lang)) for t in g.tokens for lang in ("en", "fr", "es")]
    db.insert_tokens(tok_rows, gl_rows)
    return vid


def voice_version(vid: int, b: dict, voices: set[str], day: str):
    from . import db, tts

    plain_toks = text.tokens(b["title_plain"]) + text.tokens(b["body_plain"])
    nikud_toks = text.tokens(b["title_nikud"]) + text.tokens(b["body_nikud"])
    amb = set(b["ambiguous"]) if "ambiguous" in b else {t.i for t in b["gloss"].tokens if t.ambiguous}
    n_title = len(text.tokens(b["title_plain"]))
    plain_toks[n_title - 1] += "."  # pause after the title
    say = text.tts_input(plain_toks, nikud_toks, amb)
    audio = db.sb().table("article_versions").select("audio").eq("id", vid).execute().data[0]["audio"]
    for name in sorted(voices):
        mp3, timings = tts.speak(config.VOICES[name], say)
        assert len(timings) == len(plain_toks)
        url = db.upload_audio(f"{day}/{vid}-{name}.mp3", mp3) + f"?v={int(time.time())}"  # bust caches on re-voicing
        audio[name] = {"url": url, "timings": timings}
        log(f"    voiced {vid} with {name}")
    db.set_audio(vid, audio)


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    run_id = None
    if "--dry-run" not in argv:
        try:
            from . import db

            run_id = db.sb().table("pipeline_runs").insert({"args": " ".join(argv)}).execute().data[0]["id"]
        except Exception as e:
            log(f"could not open run log: {e}")
    try:
        _main(argv)
        save_run(run_id, "ok")
    except BaseException:
        log(traceback.format_exc())
        save_run(run_id, "failed")
        raise


def _main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=Date.today().isoformat())
    ap.add_argument("--levels", help="comma list, overrides levels in use (with --add-voice: only these levels)")
    ap.add_argument("--max-stories", type=int, default=99)
    ap.add_argument("--no-audio", action="store_true")
    ap.add_argument("--dry-run", action="store_true", help="no database writes; print one sample")
    ap.add_argument("--refresh-lemmas", action="store_true", help="redo plain spelling + headword clues for the date's lemmas, then stop")
    ap.add_argument("--stt-spike", action="store_true", help="compare speech-to-text engines on accented Hebrew, then stop")
    ap.add_argument("--add-voice", help="dalit, itamar or dalit,itamar: voice the date's shared versions that lack it, then stop")
    ap.add_argument("--revoice-hinted", action="store_true", help="with --add-voice: also redo versions that now get extra nikud hints")
    ap.add_argument("--refresh-forms", action="store_true", help="add plural/feminine markers to the date's word translations, then stop")
    ap.add_argument("--voice-samples", action="store_true", help="only (re)make the voice-picker clips, then stop")
    ap.add_argument("--aleph-audio", action="store_true", help="voice the Aleph starter-track lesson texts (aleph_texts.json) that lack audio, then stop")
    a = ap.parse_args(argv)

    if a.refresh_lemmas:
        from . import db

        rows = db.lemmas_for_date(a.date)
        log(f"refreshing {len(rows)} lemmas for {a.date}")
        db.update_lemmas(lemma_entries([(r["lemma_nikud"], r["pos"], r["hint"]) for r in rows]), {(r["lemma_nikud"], r["pos"]): r["id"] for r in rows})
        log("done")
        return

    if a.stt_spike:
        from . import stt_spike

        stt_spike.run(log)
        return

    if a.add_voice:
        from . import db

        stories = db.sb().table("stories").select("id").eq("date", a.date).execute().data or []
        rows = db.sb().table("article_versions").select("id, level, title, title_nikud, body_plain, body_nikud, audio, meta").in_(
            "story_id", [x["id"] for x in stories]).is_("owner_user_id", "null").execute().data if stories else []
        def hinted(r):  # versions whose speech input changes under the newer hint rules
            return any(text.needs_hint(pl, nk) for pl, nk in zip(text.tokens(r["title"]) + text.tokens(r["body_plain"]),
                                                                 text.tokens(r["title_nikud"] or r["title"]) + text.tokens(r["body_nikud"])))
        voices = [v for v in a.add_voice.split(",") if v in ("dalit", "itamar")]
        levels = {float(x) for x in a.levels.split(",")} if a.levels else None
        if levels is not None:
            rows = [r for r in rows if float(r["level"]) in levels]
        for voice in voices:
            todo = [r for r in rows if voice not in (r["audio"] or {}) or (a.revoice_hinted and hinted(r))]
            log(f"voicing {len(todo)} versions of {a.date} with {voice}")
            for r in todo:
                b = dict(title_plain=r["title"], body_plain=r["body_plain"], title_nikud=r["title_nikud"] or r["title"],
                         body_nikud=r["body_nikud"], ambiguous=(r["meta"] or {}).get("ambiguous", []))
                try:
                    voice_version(r["id"], b, {voice}, a.date)
                except Exception as e:
                    log(f"    {r['id']} failed: {type(e).__name__}: {e}")
        return

    if a.refresh_forms:
        from . import db

        rows = db.glosses_for_date(a.date)
        log(f"checking {len(rows)} word translations for {a.date}")
        # one entry per distinct (word, translations): the same form repeats across levels
        uniq: dict[tuple, list[dict]] = {}
        for r in rows:
            uniq.setdefault((r["surface_nikud"], r["pos"], r["en"], r["fr"], r["es"]), []).append(r)
        keys = list(uniq)
        changes = []
        for start in range(0, len(keys), 150):
            chunk = keys[start:start + 150]
            for m in llm.form_marks(list(chunk)).items:
                if not 0 <= m.i < len(chunk):
                    continue
                k = chunk[m.i]
                for r in uniq[k]:
                    for lang, new in (("en", m.en), ("fr", m.fr), ("es", m.es)):
                        if new.strip() and new.strip() != r[lang]:
                            changes.append(dict(version_id=r["version_id"], idx=r["idx"], ui_lang=lang, gloss=new.strip()))
        db.update_glosses(changes)
        log(f"updated {len(changes)} translations")
        return

    if a.aleph_audio:
        from . import aleph_audio

        aleph_audio.run(log)
        return

    if a.voice_samples:
        from . import db, tts

        db.ensure_bucket()
        for name, voice_id in config.VOICES.items():
            audio, _ = tts.speak(voice_id, config.VOICE_SAMPLE_TEXT)
            log(f"voice sample {name}: " + db.upload_audio(f"voice-samples/{name}.mp3", audio))
        return

    items = ingest.fetch_feeds()
    log(f"{len(items)} headlines")
    if not items:
        sys.exit("no headlines: all feeds failed")
    sel = llm.select_stories(items, config.SLOTS["news"] + config.EXTRA_NEWS)
    plan = plan_slots(sel)[: a.max_stories]

    if not a.dry_run:
        from . import db

        db.ensure_bucket()
    if a.levels:
        levels = [float(x) for x in a.levels.split(",")]
        voices = {lv: {"dalit"} for lv in levels}
    elif a.dry_run:
        levels, voices = config.DEFAULT_LEVELS[:1], {}
    else:
        from . import db

        in_use, voices = db.levels_in_use(config.DEFAULT_LEVELS)
        levels = sorted(set(in_use) | set(config.BASE_LEVELS))
    log(f"levels {levels}")

    for cat, slot, status, pick in plan:
        prev = None
        if not a.dry_run:
            from . import db

            prev = db.find_story(a.date, cat, slot)
        if prev and prev.get("fact_sheet"):
            # Re-runs on the same day add levels to the stories already chosen, never swap them.
            fs = dict(prev["fact_sheet"])
            links = fs.pop("sources", [])
            sheet, outlets, status = llm.FactSheet.model_validate(fs), sorted({l["name"] for l in links}), prev["status"]
        elif pick:
            srcs = [items[i] for i in pick.item_ids if 0 <= i < len(items)][:3]
            docs = [dict(outlet=s["outlet"], title=s["title"], text=ingest.source_text(s["url"]) or s["summary"]) for s in srcs]
            sheet = llm.fact_sheet(docs)
            outlets = sorted({s["outlet"] for s in srcs})
            links = [{"name": s["outlet"], "url": s["url"]} for s in srcs]
        else:
            topic = evergreen_topic(cat, a.date)
            sheet, outlets, links = llm.evergreen_sheet(cat, topic, a.date), [], []
        log(f"{cat}#{slot} [{status}] {sheet.title_en}")
        story_row = dict(pack_id="he", date=a.date, category=cat, slot=slot, status=status, fact_sheet=json.loads(sheet.model_dump_json()) | {"sources": links})

        if a.dry_run:
            b = build_version(sheet, cat, levels[0], outlets)
            print(json.dumps(dict(title=b["title_nikud"], body=b["body_nikud"], gloss=[t.model_dump() for t in b["gloss"].tokens[:8]]), ensure_ascii=False, indent=1))
            return

        from . import db

        story_id = db.upsert_story(story_row)
        for lv in levels:
            old = db.existing_version(story_id, lv)
            if old:
                from .nikud import coverage

                if coverage(old["body_nikud"]) >= 0.6:
                    log(f"  {lv}: exists")
                    continue
                log(f"  {lv}: replacing version {old['id']} (no nikud)")
                db.delete_version(old["id"])
            try:
                b = build_version(sheet, cat, lv, outlets)
                vid = publish_version(story_id, lv, b, links)
                log(f"  {lv}: version {vid}")
                if not a.no_audio and status == "ready" and voices.get(lv):
                    voice_version(vid, b, voices[lv], a.date)
            except Exception as e:  # one bad version must not stop the night
                log(f"  {lv}: FAILED {type(e).__name__}: {e}\n{traceback.format_exc()}")


if __name__ == "__main__":
    main()
