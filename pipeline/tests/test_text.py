from ivrit_pipeline import config, text
from ivrit_pipeline.db import version_level
from ivrit_pipeline.nikud import chunks, merge


def test_tokens_and_alignment():
    plain = "שלום! היום אנחנו אוכלים פלאפל."
    nik = "שָׁלוֹם! הַיּוֹם אֲנַחְנוּ אוֹכְלִים פָלָאפֶל."
    assert text.tokens(plain) == ["שלום!", "היום", "אנחנו", "אוכלים", "פלאפל."]
    assert text.aligned(plain, nik)
    assert not text.aligned(plain, "שָׁלוֹם! הַיּוֹם אֲנַחְנוּ")
    assert text.word_of('"מָעוֹז') == "מָעוֹז"


def test_validate_version():
    body = " ".join(["מילה"] * 70)
    assert text.validate_version(body, (60, 90)) == []
    assert "word count" in text.validate_version("מילה " * 10, (60, 90))[0]
    assert any("nikud" in p for p in text.validate_version(" ".join(["שָׁלוֹם"] * 70), (60, 90)))


def test_tts_input_keeps_nikud_only_on_ambiguous_words():
    p = ["כתוב", "שם", "ולא", "פה."]
    n = ["כָּתוּב", "שָׁם", "וְלֹא", "פֹּה."]
    assert text.tts_input(p, n, {1}) == "כתוב שָׁם ולא פה."


def test_word_timings_from_char_alignment():
    s = "אב גד."
    starts = [0.0, 0.1, 0.2, 0.3, 0.4, 0.5]
    ends = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6]
    assert text.word_timings(s, starts, ends) == [[0.0, 0.2], [0.3, 0.6]]


def test_merge_keeps_plain_text_and_copies_marks():
    assert merge("שם טוב", "שָׁם טוֹב") == "שָׁם טוֹב"
    # model re-spaced punctuation and dropped a vav: plain text kept, marks copied where letters match
    assert merge("לפי ynet, אוכל!", "לְפִי ynet , אֹכֶל !") == "לְפִי ynet, אֹוכֶל!"
    assert text.strip_nikud(merge("ה־38 שלום", "הַ־38 שָׁלוֹם")) == "ה־38 שלום"


def test_coverage():
    from ivrit_pipeline.nikud import coverage
    assert coverage("שָׁלוֹם עוֹלָם ynet") == 1.0
    assert coverage("שלום עוֹלָם") == 0.5


def test_ynet_allowed_but_other_latin_flagged():
    body = "לפי ynet " + " ".join(["מילה"] * 70)
    assert text.validate_version(body, (60, 90)) == []
    assert "hello" in text.validate_version(body + " hello", (60, 90))[0]


def test_chunks_split_on_sentences():
    c = chunks("א. " * 300, limit=100)
    assert all(len(x) <= 100 for x in c) and len(c) > 1


def test_levels():
    assert config.params_for(2.0)["words"] == (60, 90)
    assert config.params_for(2.5)["words"] == (75, 110)
    assert config.params_for(8.5)["words"] == (380, 450)
    assert version_level(3.74) == 3.5 and version_level(8.99) == 8.5 and version_level(0.5) == 1.0


def test_normalize_vav():
    from ivrit_pipeline.nikud import normalize_vav

    assert normalize_vav("פֻּורְסְמוּ") == "פּוּרְסְמוּ"
    assert normalize_vav("מְיֻוחָד") == "מְיוּחָד"
    assert normalize_vav("חֹוק") == "חוֹק"
    assert normalize_vav("שָׁלוֹם") == "שָׁלוֹם"  # already standard
    assert normalize_vav("הֹוָה") == "הֹוָה"  # consonantal vav keeps its own vowel


def test_repair_prefix_lemma():
    from ivrit_pipeline.run import repair_prefix_lemma

    assert repair_prefix_lemma("שֶׁ", "שֶׁהַמַּצָּב") == "מַצָּב"
    assert repair_prefix_lemma("וְ", "וְהַבַּיִת,") == "בַּיִת"
    assert repair_prefix_lemma("מַצָּב", "שֶׁהַמַּצָּב") == "מַצָּב"
    assert repair_prefix_lemma("שֶׁ", "שֶׁ") == "שֶׁ"


def test_hint_for_hard_kaf_cluster_and_always_list():
    assert text.needs_hint("כנסת", "כְּנֶסֶת")
    assert text.needs_hint("הכנסת", "הַכְּנֶסֶת")
    assert text.needs_hint("בכנסת", "בַּכְּנֶסֶת")
    assert not text.needs_hint("כולם", "כּוּלָּם")
    assert not text.needs_hint("שלום", "שָׁלוֹם")
