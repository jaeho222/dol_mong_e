from datetime import date

from app.agent.llm import Claude
from app.engine.conditions import Conditions
from evals.agent import called, load_cases, measure_offline, truth
from evals.report import regressions


def test_every_case_is_well_formed():
    cases = load_cases()
    assert len({c["id"] for c in cases}) == len(cases)
    cond = Conditions.from_dict({"start_date": date(2027, 1, 1).isoformat(), "people": 2, "car": True})
    for case in cases:
        for spec in case["facts"]:
            t = truth(spec, cond)
            assert t.text or t.value is not None, case["id"]


def test_matching_tool_calls():
    assert called(["ask_data:medical", "get_region_detail"], ["get_region_detail@aewol"])
    assert not called("ask_data:medical@seongsan", ["ask_data:medical@aewol"])


def test_offline_measures_are_deterministic():
    some = load_cases()[:4]
    assert measure_offline(some, [["근처 병원 있어?", "medical"]]) == measure_offline(
        some, [["근처 병원 있어?", "medical"]]
    )


def test_live_scoring_with_a_fake_model():
    """실제 모델 평가가 쓰는 채점 코드가 도는지 본다. 점수 자체는 의미가 없다."""
    from fakes import FakeAnthropic, reply, tool

    from evals.agent import run_live, summarize_live

    case = next(c for c in load_cases() if c["id"] == "medical-aewol")
    call = tool("1", "ask_data", topic="medical", region_id="aewol", question="병원")
    fake = FakeAnthropic(reply("", call), reply("병·의원이 24곳이고 응급실까지 35분이에요."))
    row = run_live(case, Claude(fake, "claude-haiku-5-5", 100))
    assert row["tools_ok"] and row["facts_found"] == row["facts_total"] == 2 and not row["forbidden"]
    assert summarize_live([row], [{"cost_usd": 0.1}])["tool_accuracy"] == 1


def test_regression_is_detected():
    assert regressions({"a": 0.9, "b": 0.2}, {"a": 1.0, "b": 0.1}, {"a"}, {"b"}) == ["a", "b"]
    assert regressions({"a": 1.0}, {"a": 1.0}, {"a"}, set()) == []
