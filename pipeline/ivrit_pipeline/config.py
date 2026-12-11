"""Static configuration: feeds, level parameters, voices, models."""
from __future__ import annotations

WRITER_MODEL = "claude-sonnet-5-5"   # fact sheets + leveled writing (spec: Sonnet 5.5 class)
FAST_MODEL = "claude-haiku-5-5"      # glosses (spec: Haiku 5.5 class)
PROMPT_VERSION = "he-2026-12-11"

VOICES = {"dalit": "MEuFCMd6dNJqQaLoEa8r", "itamar": "l7Q9rbdCC6j3J5dNlOOg"}
TTS_MODEL = "eleven_v3"
AUDIO_BUCKET = "audio"

# Levels generated when no learner exists yet (beta bootstrap).
DEFAULT_LEVELS = [2.0, 4.5, 7.0]
# Always written (text only; voiced on demand) so new and demo learners get a version near their level.
BASE_LEVELS = [1.0, 1.5, 2.5, 3.5, 4.5, 6.0, 7.5]

# Spec "Milestones and what the articles look like" (whole level -> parameters).
LEVEL_PARAMS = {
    # Level 1 is a true beginner who is still learning to read (tested 2026-12-10: the old level 1 was too hard).
    1: dict(words=(25, 40), sentence="3 to 5 words, present tense only, one idea per sentence", vocab="the 200 most common words plus international cognates (קפה, טלפון, פיצה)"),
    2: dict(words=(60, 90), sentence="up to 8 words, present and simple past", vocab="the 800 most common words"),
    3: dict(words=(90, 130), sentence="up to 10 words, past and future allowed", vocab="the 1,500 most common words"),
    4: dict(words=(130, 180), sentence="compound sentences allowed", vocab="the 2,500 most common words"),
    5: dict(words=(180, 240), sentence="relative clauses and the passive (nif'al) allowed", vocab="the 4,000 most common words"),
    6: dict(words=(240, 300), sentence="opinions and idioms in context allowed", vocab="the 6,000 most common words"),
    7: dict(words=(300, 380), sentence="near-newspaper register", vocab="the 10,000 most common words"),
    8: dict(words=(380, 450), sentence="authentic register, slang where natural", vocab="unrestricted"),
}


# Level 1.5 is set by hand rather than averaged: still a beginner, a small step up from 1.0.
HALF_LEVEL_OVERRIDES = {
    1.5: dict(words=(35, 55), sentence="4 to 6 words, present tense (a simple past verb now and then)", vocab="the 400 most common words plus international cognates"),
}


def params_for(level: float) -> dict:
    """Parameters for a half level; x.5 levels sit midway between two rows."""
    if level in HALF_LEVEL_OVERRIDES:
        return dict(HALF_LEVEL_OVERRIDES[level])
    lo = LEVEL_PARAMS[int(level)]
    if level % 1 == 0 or int(level) == 8:
        return dict(lo)
    hi = LEVEL_PARAMS[int(level) + 1]
    mid = ((lo["words"][0] + hi["words"][0]) // 2, (lo["words"][1] + hi["words"][1]) // 2)
    return dict(words=mid, sentence=f"{lo['sentence']}; occasionally {hi['sentence']}", vocab=f"mostly {lo['vocab']}, a few from {hi['vocab']}")


# Public RSS feeds (headlines + summaries + links only). Dead feeds are skipped and logged.
FEEDS = [
    # (outlet, url, kind)
    ("Ynet", "https://www.ynet.co.il/Integration/StoryRss2.xml", "news"),
    ("Ynet", "https://www.ynet.co.il/Integration/StoryRss538.xml", "culture"),
    ("Ynet", "https://www.ynet.co.il/Integration/StoryRss975.xml", "cuisine"),
    ("Walla", "https://rss.walla.co.il/feed/1", "news"),
    ("Walla", "https://rss.walla.co.il/feed/4", "culture"),
    ("Walla", "https://rss.walla.co.il/feed/9", "cuisine"),
    ("Maariv", "https://www.maariv.co.il/Rss/RssChadashot", "news"),
    ("Israel Hayom", "https://www.israelhayom.co.il/rss.xml", "news"),
    ("Globes", "https://www.globes.co.il/webservice/rss/rssfeeder.asmx/FeederNode?iID=585", "news"),
    ("Kan", "https://www.kan.org.il/rss/kan-news.xml", "news"),
    ("Times of Israel", "https://www.timesofisrael.com/feed/", "news"),
    ("JPost", "https://www.jpost.com/rss/rssfeedsheadlines.aspx", "news"),
]

# Daily slots: 3 news shown (+ extras for "More articles"), 1 culture, 1 cuisine.
SLOTS = {"news": 3, "culture": 1, "cuisine": 1}
EXTRA_NEWS = 3

# Evergreen fallbacks when the feeds have no usable culture/cuisine item that day.
EVERGREEN = {
    "cuisine": ["shakshuka", "hummus and the hummusiya", "sabich", "jachnun on Saturday morning", "sufganiyot at Hanukkah",
                "the Carmel market", "Israeli salad", "rugelach", "bourekas", "malabi", "Friday-night challah", "Mahane Yehuda market"],
    "culture": ["Israeli folk dancing", "the Israel Museum", "Shabbat in Tel Aviv", "the song 'Yerushalayim shel Zahav'", "matkot on the beach",
                "the Hebrew writer S.Y. Agnon", "Bauhaus buildings in Tel Aviv", "Israeli comedy 'Eretz Nehederet'", "the Kinneret in winter", "Israeli children's author Leah Goldberg"],
}

# Same phrase in both voices for the voice picker (plain full spelling, as all TTS input).
VOICE_SAMPLE_TEXT = "שלום! אני אקריא לך את החדשות של היום, מִילָּה אחרי מִילָּה."  # hint: Itamar read the first as "melila"
