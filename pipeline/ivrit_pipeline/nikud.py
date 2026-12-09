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


def merge(plain: str, vowelled: str) -> str:
    """Keep the plain text's tokens; take nikud from the model only where the letters match exactly."""
    p, v = tokens(plain), tokens(vowelled)
    if len(p) != len(v):
        # fall back token by token on letter equality, scanning forward
        out, j = [], 0
        for t in p:
            while j < len(v) and strip_nikud(v[j]) != t and j < len(v) - 1 and strip_nikud(v[j + 1]) == t:
                j += 1
            out.append(v[j] if j < len(v) and strip_nikud(v[j]) == t else t)
            j += 1
        return " ".join(out)
    return " ".join(b if strip_nikud(b) == a else a for a, b in zip(p, v))


def add_nikud(plain: str) -> str:
    """Vowelise plain Hebrew text. Output splits into exactly the same tokens as the input."""
    model, tok = _load()
    pieces = chunks(" ".join(tokens(plain)))
    out = model.predict(pieces, tok)
    return merge(plain, " ".join(out))
