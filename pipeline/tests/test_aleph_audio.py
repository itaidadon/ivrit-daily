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
