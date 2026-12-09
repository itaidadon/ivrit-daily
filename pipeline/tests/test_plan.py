from ivrit_pipeline.llm import Pick, Selection
from ivrit_pipeline.run import evergreen_topic, plan_slots


def pick(cat, heavy=False):
    return Pick(category=cat, headline_en="x", item_ids=[0], heavy=heavy)


def test_plan_limits_heavy_news_and_fills_evergreen():
    sel = Selection(picks=[pick("news", True), pick("news", True), pick("news"), pick("news"), pick("culture")])
    plan = plan_slots(sel)
    news = [p for p in plan if p[0] == "news"]
    assert sum(1 for p in news if p[3].heavy) == 1
    assert [p[2] for p in news] == ["ready", "ready", "ready"]
    cuisine = [p for p in plan if p[0] == "cuisine"]
    assert cuisine == [("cuisine", 0, "ready", None)]  # no cuisine pick -> evergreen
    assert evergreen_topic("cuisine", "2026-12-09") == evergreen_topic("cuisine", "2026-12-09")
