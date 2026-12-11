from ivrit_pipeline.config import BASE_LEVELS, params_for


def test_beginner_levels_are_short_and_simple():
    assert 1.0 in BASE_LEVELS and 1.5 in BASE_LEVELS
    assert params_for(1.0)["words"][1] <= 40
    assert params_for(1.0)["words"][1] < params_for(1.5)["words"][1] < params_for(2.0)["words"][1]
    assert "present tense only" in params_for(1.0)["sentence"]


def test_long_texts_are_glossed_in_chunks(monkeypatch):
    from ivrit_pipeline import llm

    calls = []

    def fake_parse(model, system, user, schema, effort="medium"):
        idx = [int(line.split("\t")[0]) for line in user.splitlines() if "\t" in line]
        calls.append(idx)
        return schema(tokens=[llm.TokenGloss.model_construct(i=i) for i in idx])

    monkeypatch.setattr(llm, "_parse", fake_parse)
    g = llm.gloss([f"w{i}" for i in range(200)])
    assert [t.i for t in g.tokens] == list(range(200))
    assert len(calls) == 3 and max(len(c) for c in calls) <= llm.GLOSS_CHUNK
