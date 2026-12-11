"""Claude calls with structured outputs: story selection, fact sheets, leveled writing, glosses."""
from __future__ import annotations

import json
from typing import Literal

import anthropic
from pydantic import BaseModel, Field

from .config import FAST_MODEL, PROMPT_VERSION, WRITER_MODEL, params_for

_client: anthropic.Anthropic | None = None


def client() -> anthropic.Anthropic:
    global _client
    if _client is None:
        _client = anthropic.Anthropic()
    return _client


class Refused(RuntimeError):
    pass


def _parse(model: str, system: str, user: str, schema: type[BaseModel], effort: str = "medium") -> BaseModel:
    kwargs = {}
    if model == WRITER_MODEL:
        # Server-side refusal fallback (news can touch sensitive topics).
        kwargs = dict(extra_headers={"anthropic-beta": "server-side-fallback-2026-07-01"}, extra_body={"fallbacks": "default"})
    r = client().messages.parse(
        model=model,
        max_tokens=16000,
        system=system,
        messages=[{"role": "user", "content": user}],
        output_config={"effort": effort},
        output_format=schema,
        **kwargs,
    )
    if r.stop_reason == "refusal" or r.parsed_output is None:
        raise Refused(f"{model} returned no output (stop_reason={r.stop_reason})")
    return r.parsed_output


# ---------- 1. select ----------

class Pick(BaseModel):
    category: Literal["news", "culture", "cuisine"]
    headline_en: str = Field(description="One-line English summary of the story")
    item_ids: list[int] = Field(description="ids of the headlines (any outlet) that report this same story, best first")
    heavy: bool = Field(description="true for war, terror, violent crime or disasters")


class Selection(BaseModel):
    picks: list[Pick]


SELECT_SYSTEM = """You are the editor of Ivrit Daily, an app that teaches Hebrew to adults through short articles about today's Israel.
From today's headlines, choose stories for learners. Rules:
- News: pick {n_news} distinct stories, ranked by how widely they are covered and how interesting they are to an international learner. Mix sections (politics, economy, science, society, sport, weather, tech).
- At most ONE heavy story (war, terror, violent crime, disaster). No graphic content. Neutral tone, no partisan framing.
- Culture: pick up to 2 light stories about Israeli arts, music, film, TV, festivals, holidays, heritage.
- Cuisine: pick up to 2 light stories about Israeli food, restaurants, markets, recipes, seasonal produce.
- Group the same story across outlets: list every headline id that reports it.
- Never pick celebrity gossip, ads, sponsored content or obituaries of private people."""


def select_stories(items: list[dict], n_news: int) -> Selection:
    lines = "\n".join(f"[{it['id']}] ({it['outlet']}, {it['kind']}) {it['title']} — {(it.get('summary') or '')[:200]}" for it in items)
    return _parse(WRITER_MODEL, SELECT_SYSTEM.format(n_news=n_news), f"Today's headlines:\n{lines}", Selection, effort="medium")


# ---------- 2. fact sheet ----------

class Fact(BaseModel):
    fact: str = Field(description="One fact in plain English")
    outlets: list[str] = Field(description="Outlets that reported it")


class FactSheet(BaseModel):
    title_en: str
    who: str
    what: str
    where: str
    when: str
    facts: list[Fact]
    quotes: list[str] = Field(description="Short quotes attributed by name, translated to English; may be empty")
    learner_angle: str = Field(description="Why an international Hebrew learner might find this interesting, one sentence")


FACT_SYSTEM = """Write a neutral fact sheet from the source texts. Use only facts stated in the sources; when sources disagree, say so.
Record which outlet reported each fact. Paraphrase everything: never copy sentences from the sources. No opinions."""


def fact_sheet(sources: list[dict]) -> FactSheet:
    body = "\n\n".join(f"### {s['outlet']} — {s['title']}\n{s['text'][:6000]}" for s in sources)
    return _parse(WRITER_MODEL, FACT_SYSTEM, body, FactSheet, effort="medium")


def evergreen_sheet(category: str, topic: str, date: str) -> FactSheet:
    return _parse(
        WRITER_MODEL,
        "Write a short, accurate fact sheet about a well-known Israeli topic for a Hebrew-learning article. Only well-established facts. Mention a seasonal or holiday link to the date if there is a natural one.",
        f"Category: {category}\nTopic: {topic}\nDate: {date}",
        FactSheet,
    )


# ---------- 3. leveled writing ----------

class Version(BaseModel):
    title: str = Field(description="Hebrew title, 2 to 6 words, no nikud, no final period")
    body: str = Field(description="Hebrew article, no nikud, full spelling (ktiv male)")
    title_en: str
    title_fr: str
    title_es: str


WRITE_SYSTEM = """You write short Hebrew articles for adult learners of modern Hebrew (Ivrit Daily).
Write ONLY from the fact sheet. Do not add facts.
Hebrew rules:
- No nikud at all. Use standard full spelling (ktiv male) as in Israeli newspapers: אוכל not אכל, מאוד, בינתיים.
- Natural, correct modern Hebrew; check gender and number agreement.
- Separate every word and punctuation mark normally; no hyphens joining words, no Latin letters, no digits written as words of another language (digits are fine).
- Name the sources in the text itself when it is news, at the learner's level, e.g. "לפי ynet" -> write outlet names in Hebrew: "לפי וואלה", "לפי ידיעות אחרונות", "לפי כאן", "לפי מעריב", "לפי ישראל היום", "לפי גלובס", "לפי טיימס אוף ישראל", "לפי ג'רוזלם פוסט", Ynet -> "לפי וויינט" (never Latin letters).
- Warm, clear, adult tone. Short paragraphs; separate paragraphs with a blank line."""


def write_version(sheet: FactSheet, category: str, level: float, outlets: list[str], due_words: list[str] | None = None, feedback: str | None = None) -> Version:
    p = params_for(level)
    req = [
        f"Category: {category}",
        f"Learner level: {level} of 8.5",
        f"Length: {p['words'][0]} to {p['words'][1]} Hebrew words",
        f"Sentences: {p['sentence']}",
        f"Vocabulary: {p['vocab']}. A few (about 5%) new words are fine if the story needs them.",
    ]
    if level < 4:
        req.append(
            "Keep it simple even if the story is complex: tell only the 2 or 3 main facts, one idea per sentence. "
            "Replace jargon with everyday words (not 'הסכמים קואליציוניים' but 'המפלגות חתמו על הסכם'; "
            "not 'ועדה לבחירת שופטים' but 'הקבוצה שבוחרת שופטים'). Proper names and numbers are fine."
        )
    if level < 2:
        req.append(
            "BEGINNER (still learning to read): the reader knows very little Hebrew. Short, flat sentences: "
            "subject, verb, object (\"דני גר בתל אביב.\" \"היום חם.\" \"יש גשם בצפון.\"). "
            "Use patterns like יש / אין / זה / הוא / היא / אני אוהב. One main fact, at most two; skip background, quotes and numbers "
            "(except a simple year or price). No construct chains (סמיכות) beyond very common ones (בית ספר), no relative clauses with ש, "
            "no more than one prefix on a word, no idioms. Repeat the key words of the story 2 or 3 times. Title: 2 or 3 easy words."
        )
    if category == "news" and outlets:
        req.append("Credit these outlets in the text: " + ", ".join(outlets) + (" (at this level: ONE short last line naming them all, e.g. \"לפי וואלה ומעריב.\")" if level < 2 else ""))
    if due_words:
        req.append("If they fit naturally, use these review words: " + ", ".join(due_words))
    if feedback:
        req.append(f"Your previous draft had problems: {feedback}. Fix them.")
    return _parse(WRITER_MODEL, WRITE_SYSTEM, "Fact sheet:\n" + sheet.model_dump_json(indent=1) + "\n\n" + "\n".join(req), Version, effort="medium")


# ---------- 4. glosses ----------

class TokenGloss(BaseModel):
    i: int
    lemma: str = Field(
        description="Dictionary headword WITH nikud of the CONTENT word, prefixes ו ה ב כ ל מ ש removed (never the prefix itself: "
        "שֶׁהַמַּצָּב -> מַצָּב, וּבַבַּיִת -> בַּיִת). Nouns/adjectives: masculine singular. "
        "Verbs: 3rd person masculine singular past IN THIS TOKEN'S OWN BINYAN, never the bare root or another binyan "
        "(סוֹתֵר -> סָתַר, מַסְתִּיר -> הִסְתִּיר, מְדַבֵּר -> דִּבֵּר, נִכְנַס -> נִכְנַס)"
    )
    prefix: str = Field(description="Prefix letters on this token, e.g. 'וב', or empty")
    translit: str = Field(description="Transliteration of this token as read, syllables with hyphens, stressed syllable in CAPITALS, ch for ח/כ")
    pos: Literal["noun", "verb", "adjective", "adverb", "pronoun", "preposition", "conjunction", "particle", "interj", "determiner", "number", "name"]
    en: str = Field(description="Contextual translation of this token including its prefixes, e.g. 'and in the house'; "
                    "plus a gender/number marker when the English doesn't show it, e.g. 'secret (plural)'")
    fr: str
    es: str
    ambiguous: bool = Field(description="true if this word without vowels has two or more common readings (e.g. שם sham/shem, ספר sefer/sapar/siper)")


class Glossary(BaseModel):
    tokens: list[TokenGloss]


FORM_RULE = """When the translation alone does not show the Hebrew word's gender or number, add a marker after it:
'(plural)', '(feminine)' or '(fem. plural)' in English; '(pluriel)', '(féminin)', '(fém. pluriel)' in French; '(plural)', '(femenino)',
'(fem. plural)' in Spanish. This applies to adjectives (סוֹדִיִּים -> 'secret (plural)', סוֹדִית -> 'secret (feminine)'), present-tense
verbs and participles (כּוֹתְבוֹת -> 'write (fem. plural)', כּוֹתֶבֶת -> 'writes (feminine)'), and nouns whose translation looks the same
in singular and plural ('sheep (plural)'). No marker for masculine singular, or when the translation already shows it ('secrets', 'secrètes')."""


GLOSS_SYSTEM = """You annotate every token of a vowelled Hebrew text for a learner dictionary. Return exactly one entry per numbered token, same order, same i.
Translations are short and contextual. Punctuation attached to a token is ignored.
lemma and pos always describe the content word, not its prefixes (שֶׁהַמַּצָּב: lemma מַצָּב, pos noun). Numbers: lemma = the digits.
Two tokens share a lemma only if they are forms of the same dictionary word with the same meaning. Words that merely share root letters
(סוֹתֵר "contradicts" and מַסְתִּיר "hides"; כָּתַב and הִכְתִּיב) are different lemmas.
""" + FORM_RULE


GLOSS_CHUNK = 90  # tokens per call: long articles (level 6+) overflowed one response


def gloss(nikud_tokens: list[str]) -> Glossary:
    """Annotate every token; long texts go in chunks, each with the whole text as context."""
    if len(nikud_tokens) <= GLOSS_CHUNK:
        numbered = "\n".join(f"{i}\t{t}" for i, t in enumerate(nikud_tokens))
        return _parse(FAST_MODEL, GLOSS_SYSTEM, numbered, Glossary, effort="low")
    context = " ".join(nikud_tokens)
    out: list[TokenGloss] = []
    for a in range(0, len(nikud_tokens), GLOSS_CHUNK):
        b = min(a + GLOSS_CHUNK, len(nikud_tokens))
        numbered = "\n".join(f"{i}\t{nikud_tokens[i]}" for i in range(a, b))
        user = f"Whole text, for context only:\n{context}\n\nAnnotate ONLY tokens {a} to {b - 1}:\n{numbered}"
        part = _parse(FAST_MODEL, GLOSS_SYSTEM, user, Glossary, effort="low")
        out.extend(t for t in part.tokens if a <= t.i < b)
    return Glossary(tokens=out)


# ---------- 5. headwords (vault + crossword clues) ----------

class FormMark(BaseModel):
    i: int
    en: str
    fr: str
    es: str


class FormMarks(BaseModel):
    items: list[FormMark] = Field(description="Only the lines whose translations change")


FORM_SYSTEM = """You fix existing Hebrew->English/French/Spanish word translations for a learner dictionary.
Each line: i, the vowelled Hebrew word, part of speech, then the current en | fr | es translations.
""" + FORM_RULE + """
Keep everything else in the translation as it is. Return only the lines you changed, same i."""


def form_marks(items: list[tuple[str, str, str, str, str]]) -> FormMarks:
    """items: (vowelled surface, pos, en, fr, es)."""
    lines = "\n".join(f"{i}\t{w}\t{pos}\t{en} | {fr} | {es}" for i, (w, pos, en, fr, es) in enumerate(items))
    return _parse(FAST_MODEL, FORM_SYSTEM, lines, FormMarks, effort="low")


class Headword(BaseModel):
    i: int
    plain: str = Field(description="The crossword answer: the headword's dictionary form without nikud in standard full spelling (ktiv male), "
                       "exactly as an Israeli newspaper writes it. Verbs: the infinitive with ל (להצביע, לאכול, לקבל). "
                       "Nouns: singular. Adjectives: masculine singular")
    chaser: bool = Field(description="true only if the standard spelling has no optional yod/vav that the vowels would suggest (so learners know the answer is short-spelled)")
    en: str = Field(description="Dictionary-form English translation of `plain`, as a learner dictionary lists it: "
                    "verbs as the infinitive 'to vote', 'to eat' (never a tense or person like 'voted (he)' or '(we) eat'); "
                    "nouns singular, adding ' (noun)' only if the English word could also be read as a verb; adjectives plain. "
                    "Pick the sense the word had in context. Max 5 words.")
    fr: str = Field(description="Same, in French, e.g. 'voter', 'manger'")
    es: str = Field(description="Same, in Spanish, e.g. 'votar', 'comer'")


class Headwords(BaseModel):
    items: list[Headword]


HEADWORD_SYSTEM = """You write crossword clues and dictionary glosses for Hebrew headwords for adult learners.
Answer and clue are both in dictionary form: verbs are the Hebrew infinitive with the English infinitive ("to eat"),
nouns singular, adjectives masculine singular. The clue translates the answer itself (not the sentence it came from), in the sense
it had in context, and must not be ambiguous about part of speech. Return one item per numbered line, same i."""


def headwords(items: list[tuple[str, str, str]]) -> Headwords:
    """items: (lemma with nikud, pos, contextual English gloss as a hint)."""
    lines = "\n".join(f"{i}\t{l}\t{pos}\t(seen as: {hint})" for i, (l, pos, hint) in enumerate(items))
    return _parse(FAST_MODEL, HEADWORD_SYSTEM, lines, Headwords, effort="low")


__all__ = ["Selection", "FactSheet", "Version", "Glossary", "select_stories", "fact_sheet", "evergreen_sheet", "write_version", "gloss", "form_marks", "headwords", "Headwords", "Refused", "PROMPT_VERSION", "json"]
