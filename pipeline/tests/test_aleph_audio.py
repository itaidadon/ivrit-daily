import json

from ivrit_pipeline import aleph_audio


def test_texts_file_lists_unique_hebrew():
    texts = json.loads(aleph_audio.TEXTS.read_text())
    assert texts and len(texts) == len(set(texts))
    assert all(any("א" <= c <= "ת" for c in t) for t in texts)


def test_plan_skips_voiced_clips_and_keys_are_stable():
    manifest = {"שָׁלוֹם": {"dalit": {"url": "u", "timings": [[0, 0.5]]}}}
    todo = aleph_audio.plan(["שָׁלוֹם", "מָה"], manifest, ["dalit", "itamar"])
    assert todo == [("שָׁלוֹם", "itamar"), ("מָה", "dalit"), ("מָה", "itamar")]
    assert aleph_audio.clip_key("dalit", "מָה") == aleph_audio.clip_key("dalit", "מָה") != aleph_audio.clip_key("itamar", "מָה")


def test_spoken_override_revoices(monkeypatch):
    monkeypatch.setitem(aleph_audio.SPOKEN, "אֵלֶּה", "אֵֽלֶּה")
    manifest = {"אֵלֶּה": {"dalit": {"url": "u"}}, "מָה": {"dalit": {"url": "u"}}}
    assert aleph_audio.plan(["אֵלֶּה", "מָה"], manifest, ["dalit"]) == [("אֵלֶּה", "dalit")]
    manifest["אֵלֶּה"]["dalit"]["spoken"] = "אֵֽלֶּה"
    assert aleph_audio.plan(["אֵלֶּה", "מָה"], manifest, ["dalit"]) == []


def test_sin_is_voiced_as_samekh():
    assert aleph_audio.spoken("שָׂדֶה") == "סָדֶה"
    assert aleph_audio.spoken("עֶשֶׂר") == "עֶסֶר"
    assert aleph_audio.spoken("שָׁלוֹם") == "שָׁלוֹם"
    assert aleph_audio.spoken("חַג שָׂמֵחַ") == "חַג שָׂמֵחַ"


def test_medial_kaf_dagesh_is_voiced_as_qof():
    assert aleph_audio.spoken("סֻכָּה") == "סֻקָּה"
    assert aleph_audio.spoken("כֵּן") == "כֵּן"
    assert aleph_audio.spoken("לְךָ") == "לְךָ"
