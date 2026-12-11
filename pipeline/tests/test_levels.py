from ivrit_pipeline.config import BASE_LEVELS, params_for


def test_beginner_levels_are_short_and_simple():
    assert 1.0 in BASE_LEVELS and 1.5 in BASE_LEVELS
    assert params_for(1.0)["words"][1] <= 40
    assert params_for(1.0)["words"][1] < params_for(1.5)["words"][1] < params_for(2.0)["words"][1]
    assert "present tense only" in params_for(1.0)["sentence"]
