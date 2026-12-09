"""Pull headlines from public RSS feeds and source texts for fact sheets."""
from __future__ import annotations

import sys
import time
from datetime import datetime, timedelta, timezone

import feedparser
import httpx

from .config import FEEDS

UA = {"User-Agent": "IvritDailyBot/0.1 (+learning app; headlines only)"}


def fetch_feeds(max_age_hours: int = 30) -> list[dict]:
    cutoff = datetime.now(timezone.utc) - timedelta(hours=max_age_hours)
    items, seen = [], set()
    for outlet, url, kind in FEEDS:
        try:
            r = httpx.get(url, headers=UA, timeout=20, follow_redirects=True)
            r.raise_for_status()
            feed = feedparser.parse(r.content)
        except Exception as e:  # dead feed: log and move on
            print(f"feed skipped {outlet} {url}: {e}", file=sys.stderr)
            continue
        n = 0
        for e in feed.entries[:40]:
            link = e.get("link")
            if not link or link in seen:
                continue
            ts = e.get("published_parsed") or e.get("updated_parsed")
            published = datetime.fromtimestamp(time.mktime(ts), timezone.utc) if ts else None
            if published and published < cutoff:
                continue
            seen.add(link)
            summary = feedparser_text(e.get("summary", ""))
            items.append(dict(outlet=outlet, kind=kind, url=link, title=e.get("title", "").strip(), summary=summary, published_at=published.isoformat() if published else None))
            n += 1
        print(f"feed {outlet} ({kind}): {n} items", file=sys.stderr)
    for i, it in enumerate(items):
        it["id"] = i
    return items


def feedparser_text(html: str) -> str:
    import re

    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html)).strip()[:500]


def source_text(url: str) -> str | None:
    """Main text of a source page, read only to write the neutral fact sheet (never copied into articles)."""
    try:
        import trafilatura

        r = httpx.get(url, headers=UA, timeout=20, follow_redirects=True)
        r.raise_for_status()
        return trafilatura.extract(r.text) or None
    except Exception as e:
        print(f"source fetch failed {url}: {e}", file=sys.stderr)
        return None
