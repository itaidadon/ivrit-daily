"""Pure text helpers: nikud, tokenisation (must match web/src/lib/hebrew.ts), validation, TTS input."""
from __future__ import annotations

import re

NIKUD_RE = re.compile("[֑-ׇֽֿׁׂׅׄ]")
HEB_LETTER = re.compile("[א-ת]")
EDGE = re.compile(r"^([^א-תA-Za-z0-9]*)(.*?)([^א-ת֑-ׇA-Za-z0-9]*)$", re.S)


# Outlet names Israelis write in Latin letters inside Hebrew text.
ALLOWED_LATIN = {"ynet", "mako", "n12", "i24news"}


def strip_nikud(s: str) -> str:
    return NIKUD_RE.sub("", s)


def tokens(text: str) -> list[str]:
    """Whitespace tokens, the unit for timings, glosses and taps (same rule as the web app)."""
    return [t for t in re.split(r"\s+", text) if t]


def token_spans(text: str) -> list[tuple[str, int, int]]:
    return [(m.group(0), m.start(), m.end()) for m in re.finditer(r"\S+", text)]


def word_of(token: str) -> str:
    m = EDGE.match(token)
    return m.group(2) if m else token


def count_words(text: str) -> int:
    return sum(1 for t in tokens(text) if HEB_LETTER.search(t))


def validate_version(body_plain: str, words: tuple[int, int], slack: float = 0.15) -> list[str]:
    """Problems with a generated version (empty list = OK)."""
    problems = []
    n = count_words(body_plain)
    lo, hi = int(words[0] * (1 - slack)), int(words[1] * (1 + slack))
    if not lo <= n <= hi:
        problems.append(f"word count {n} outside {lo}-{hi}")
    if NIKUD_RE.search(body_plain):
        problems.append("plain text contains nikud")
    latin = {w.lower() for w in re.findall(r"[A-Za-z]{3,}", body_plain)} - ALLOWED_LATIN
    if latin:
        problems.append("contains Latin words: " + ", ".join(sorted(latin)))
    return problems


def aligned(plain: str, nikud: str) -> bool:
    """Vowelled text must split into the same tokens as the plain text, letter for letter."""
    a, b = tokens(plain), tokens(nikud)
    return len(a) == len(b) and all(strip_nikud(x) == y for x, y in zip(b, a))


# Words TTS voices misread unless vowelled (Itai, 2026-12-10: "chnesset" for כנסת).
ALWAYS_HINT = {"כנסת"}
_HINT_STEM = re.compile(r"^(?:[ובהלמש][\u0591-\u05c7]*){0,2}?([כפ])([\u0591-\u05c7]*)")


def needs_hint(plain: str, nikud: str) -> bool:
    """Extra nikud hints beyond the writer's ambiguous flags: a word-initial כּ/פּ with sheva (כְּנֶסֶת, הַכְּנֶסֶת),
    which voices tend to soften to ch/f, and a short always-hint list."""
    stem = re.sub(r"^[ובהלמש]{0,2}", "", strip_nikud(plain))
    if strip_nikud(plain) in ALWAYS_HINT or stem in ALWAYS_HINT:
        return True
    m = _HINT_STEM.match(nikud)
    return bool(m and "\u05bc" in m.group(2) and "\u05b0" in m.group(2))


def tts_input(plain_tokens: list[str], nikud_tokens: list[str], ambiguous: set[int]) -> str:
    """Plain full-spelling text; nikud kept only on ambiguous words (2026-12-09 listening test)."""
    return " ".join(n if i in ambiguous or needs_hint(p, n) else p for i, (p, n) in enumerate(zip(plain_tokens, nikud_tokens)))


def word_timings(text: str, starts: list[float], ends: list[float]) -> list[list[float]]:
    """Collapse ElevenLabs per-character alignment into one [start, end] per whitespace token."""
    out = []
    for _, a, b in token_spans(text):
        if b <= len(starts):
            out.append([round(starts[a], 3), round(ends[b - 1], 3)])
        else:
            out.append(out[-1] if out else [0.0, 0.0])
    return out
