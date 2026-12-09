"""Nikud with Dicta's DictaBERT-large-char-menaked (CC BY 4.0), run locally on CPU."""
from __future__ import annotations

import re

from .text import strip_nikud, tokens

MODEL_ID = "dicta-il/dictabert-large-char-menaked"
_model = None
_tok = None


def _load():
    global _model, _tok
    if _model is None:
        from transformers import AutoModel, AutoTokenizer  # heavy import, only when needed

        _tok = AutoTokenizer.from_pretrained(MODEL_ID)
        _model = AutoModel.from_pretrained(MODEL_ID, trust_remote_code=True)
        _model.eval()
    return _model, _tok


def chunks(text: str, limit: int = 400) -> list[str]:
    """Split on sentence ends so each model call stays short; whitespace between chunks is restored by token merge."""
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    out, cur = [], ""
    for p in parts:
        if cur and len(cur) + len(p) + 1 > limit:
            out.append(cur)
            cur = p
        else:
            cur = f"{cur} {p}".strip()
    if cur:
        out.append(cur)
    return out


NIKUD_CHARS = re.compile("[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]")
LETTER = re.compile("[\u05D0-\u05EA]")


def merge(plain: str, vowelled: str, window: int = 12) -> str:
    """Copy nikud from the model output onto the plain text, letter by letter.

    The plain text's characters are kept exactly (spacing, punctuation, spelling); each Hebrew
    letter takes the marks that follow the same letter in the model output. Robust to the model
    re-spacing punctuation or dropping/adding a mater lectionis.
    """
    out, j, n = [], 0, len(vowelled)
    for ch in plain:
        out.append(ch)
        if not LETTER.match(ch):
            continue
        k = j
        while k < n and vowelled[k] != ch and k - j < window:
            k += 1
        if k < n and vowelled[k] == ch:
            j = k + 1
            while j < n and NIKUD_CHARS.match(vowelled[j]):
                out.append(vowelled[j])
                j += 1
    return "".join(out)


_MARKS = "[\u05B0-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]"
_VAV_MATER = re.compile(f"([\u05D0-\u05EA])({_MARKS}*?)([\u05BB\u05B9])({_MARKS}*)\u05D5(?!{_MARKS})")


def normalize_vav(text: str) -> str:
    """Dicta puts u/o on the consonant before a bare mater vav (פֻּורְסְמוּ, חֹוק).
    Standard full spelling moves it onto the vav: פּוּרְסְמוּ, חוֹק."""

    def fix(m: re.Match) -> str:
        vowel = "\u05BC" if m.group(3) == "\u05BB" else "\u05B9"  # qubuts -> shuruk, holam -> holam male
        return m.group(1) + m.group(2) + m.group(4) + "\u05D5" + vowel

    return _VAV_MATER.sub(fix, text)


def coverage(vowelled: str) -> float:
    """Share of Hebrew words that carry at least one nikud mark."""
    words = [w for w in vowelled.split() if LETTER.search(w)]
    return sum(1 for w in words if NIKUD_CHARS.search(w)) / max(1, len(words))


def add_nikud(plain: str) -> str:
    """Vowelise plain Hebrew text. Output splits into exactly the same tokens as the input."""
    model, tok = _load()
    pieces = chunks(" ".join(tokens(plain)))
    # Keep matres lectionis letters (marked '*') so the output keeps our full spelling.
    out = model.predict(pieces, tok, mark_matres_lectionis="*")
    if out and not isinstance(out[0], str):  # some model versions return nested lists
        out = [" ".join(map(str, o)) if isinstance(o, (list, tuple)) else str(o) for o in out]
    raw = " ".join(out).replace("*", "")
    merged = normalize_vav(merge(plain, raw))
    if coverage(merged) < 0.6:
        raise RuntimeError(f"nikud coverage {coverage(merged):.0%}; model output sample: {raw[:200]!r}")
    return merged
