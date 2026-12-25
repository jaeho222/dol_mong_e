"""키 없이 가짜 Claude로 도구 루프와 상담 흐름을 확인한다."""

import pytest
from fakes import FakeAnthropic, reply, tool
from sqlalchemy import select

from app.agent import loop, service, tools
from app.agent.llm import Claude, cost_usd
from app.config import Settings
from app.consult.icons import pick_icon, strip_emoji
from app.db import SessionLocal
from app.engine.conditions import Conditions
from app.engine.cost import estimate_total_cost
from app.models import ConsultRun, LlmCall

BASE = {"start_date": "2027-01-01", "days": 30, "people": 2, "car": True}
COND = Conditions.from_dict(BASE)
BUS_TOTAL = estimate_total_cost("aewol", BASE | {"car": False})["total"]


def ctx():
    return {"sources": [], "next": None, "report_update": None, "topics": []}


def talk(*script, question="차 없이 지내면 얼마야?", **options):
    fake = FakeAnthropic(*script)
    settings = Settings(anthropic_api_key="test", **options)
    events = list(
        service.consult(
            SessionLocal,
            settings,
            "client",
            "aewol",
            BASE,
            question,
            None,
            [],
            lambda *a, **hooks: Claude(fake, *a[1:3], **hooks),
        )
    )
    return events, fake


def shown(events):
    """화면에 남는 줄. reset과 restart가 오면 지운다."""
    lines = []
    for e in events:
        if e["type"] == "line":
            lines.append(e["text"])
        elif e["type"] in ("reset", "restart"):
            lines.clear()
    return lines


# ── 도구 ──


def test_every_topic_answers():
    for topic in tools.TOPICS:
        assert tools.run_tool("ask_data", {"topic": topic, "region_id": "aewol", "question": "궁금해요"}, COND, ctx())[
            "facts"
        ], topic


def test_tools_accept_names_and_reject_unknown_regions():
    out = tools.run_tool("compare_regions", {"region_ids": ["aewol", "한림"]}, COND, ctx())
    assert [r["region_id"] for r in out["regions"]] == ["aewol", "hallim"]
    with pytest.raises(KeyError):
        tools.run_tool("get_region_detail", {"region_id": "없는동네"}, COND, ctx())


def test_tool_gives_the_difference_so_model_need_not_subtract():
    out = tools.run_tool("estimate_cost", {"region_id": "aewol", "changes": {"car": False}}, COND, ctx())
    assert out["difference_from_now"] == out["total"] - out["now_total"] < 0


@pytest.mark.parametrize("changes", [{"days": "두 달"}, {"people": 40}, {"days": 0}, {"priorities": ["와이파이"]}])
def test_bad_changes_are_rejected(changes):
    with pytest.raises(ValueError):
        tools.run_tool("rank_regions", {"changes": changes}, COND, ctx())


def test_proposal_records_only_real_changes():
    c = ctx()
    tools.run_tool(
        "propose_report_change", {"changes": {"car": False, "days": 30}, "select_region_id": "hallim"}, COND, c
    )
    assert c["report_update"]["conditions"] == {"car": False}
    assert c["report_update"]["select_region_id"] == "hallim"
    c = ctx()
    assert tools.run_tool("propose_report_change", {"changes": {"days": 30}}, COND, c)["ok"] is False
    assert c["report_update"] is None


def test_unknown_activity_points_to_the_call_center():
    facts = tools.run_tool("ask_data", {"topic": "activity", "region_id": "aewol", "question": "서핑"}, COND, ctx())[
        "facts"
    ]
    assert "모르는" in "".join(facts) and "120" in "".join(facts)


# ── 루프 ──


def test_tools_then_streamed_answer():
    events, fake = talk(
        reply(
            "",
            tool("1", "estimate_cost", region_id="aewol", changes={"car": False}),
            tool("2", "ask_data", topic="transit", region_id="aewol", question="차 없이"),
        ),
        reply("", tool("3", "propose_report_change", changes={"car": False}, reason="렌터카에서 버스로")),
        reply(f"버스로 지내면 {BUS_TOTAL}만 원이에요.\n더 아낄 수 있어요."),
    )
    kinds = [e["type"] for e in events]
    assert kinds.index("step") < kinds.index("proposal") < kinds.index("line") < kinds.index("done")
    assert shown(events) == [f"버스로 지내면 {BUS_TOTAL}만 원이우다.", "더 아낄 수 있수다."]
    done = events[-1]
    assert done["mode"] == "agent" and done["fallback"] is None and done["sources"]
    assert done["check"] == {"claims_checked": 1, "claims_rejected": 0, "lines_dropped": 0, "rewrites": 0}
    assert len(fake.requests[1]["messages"][-1]["content"]) == 2  # 도구 결과 두 개가 함께 돌아간다
    finished = [e for e in events if e["type"] == "step" and e["state"] == "done"]
    assert finished[0]["found"][0].startswith("애월읍 합계") and finished[0]["sources"]


def test_ungrounded_number_never_reaches_the_screen():
    events, fake = talk(
        reply("", tool("1", "estimate_cost", region_id="aewol", changes={"car": False})),
        reply("버스가 싸요.\n애월읍은 123만 원이면 돼요."),
        reply(f"애월읍은 {BUS_TOTAL}만 원이에요."),
    )
    assert not any("123만" in e.get("text", "") for e in events)
    assert shown(events) == [f"애월읍은 {BUS_TOTAL}만 원이우다."]
    assert "123만 원" in fake.requests[-1]["messages"][-1]["content"]  # 무엇이 틀렸는지 알려 준다
    assert events[-1]["check"]["rewrites"] == 1 and events[-1]["check"]["claims_rejected"] == 1


def test_second_mistake_drops_only_that_line():
    events, _ = talk(reply("애월읍은 123만 원이에요."), reply("애월읍은 124만 원이에요.\n버스가 더 싸요."))
    assert shown(events) == ["버스가 더 쌈수다."] or len(shown(events)) == 1
    assert events[-1]["check"]["lines_dropped"] == 1


def test_nothing_left_falls_back_to_rules():
    events, _ = talk(reply("123만 원이에요."), reply("124만 원이에요."), question="근처 병원 있어?")
    assert events[-1]["mode"] == "rule" and events[-1]["fallback"] == "no_answer"
    assert any("병·의원 24곳" in line for line in shown(events))


def test_tool_error_goes_back_to_the_model():
    events, fake = talk(reply("", tool("1", "get_region_detail", region_id="없는동네")), reply("다시 볼게요."))
    assert [e["state"] for e in events if e["type"] == "step"] == ["running", "failed"]
    assert fake.requests[1]["messages"][-1]["content"][0]["is_error"] is True


def test_truncated_answer_is_rewritten_without_tools():
    events, fake = talk(reply("버스가 싸요.\n그런데 대신", stop="max_tokens"), reply("버스가 싸요."))
    assert len(shown(events)) == 1
    assert fake.requests[-1]["tool_choice"] == {"type": "none"}


def test_empty_answer_is_rewritten():
    events, _ = talk(reply("", tool("1", "get_region_detail", region_id="aewol")), reply(""), reply("버스가 싸요."))
    assert len(shown(events)) == 1


def test_asking_to_apply_requires_a_card():
    ask = "리포트를 수정해 드릴까요?"
    events, _ = talk(reply(ask), reply("", tool("1", "propose_report_change", changes={"car": False})), reply(ask))
    assert [e["type"] for e in events if e["type"] == "proposal"] == ["proposal"]
    assert len(shown(events)) == 1


def test_old_numbers_in_history_are_not_evidence():
    turns = [{"role": "user", "content": "얼마야?"}, {"role": "assistant", "content": "777만 원이에요."}]
    fake = FakeAnthropic(reply("777만 원이에요."), reply("다시 볼게요."))
    check = loop.Check()
    list(loop.run(Claude(fake, "m", 100), "맞아?", "aewol", COND, turns, 6, check, []))
    assert check.claims_rejected == 1


def test_history_starts_with_user_and_alternates():
    turns = [
        {"role": r, "content": c} for r, c in (("assistant", "안녕"), ("user", "a"), ("assistant", "b"), ("user", "c"))
    ]
    assert [m["role"] for m in loop.clean_history(turns)] == ["user", "assistant"]


def test_internal_names_never_shown():
    assert (
        tools.clean_answer("`transit`(버스·도보) 정보도 볼까요? 애월읍(aewol)이 좋아요")
        == "버스·도보 정보도 볼까요? 애월읍이 좋아요"
    )
    assert tools.clean_source("비용 계산식·추천 점수 (docs/COST_MODEL.md, docs/DATA.md)") == "비용 계산식·추천 점수"


# ── 비용과 제한 ──


def test_every_call_is_recorded_with_cost():
    talk(reply("", tool("1", "get_region_detail", region_id="aewol")), reply("버스가 싸요."))
    with SessionLocal() as s:
        calls = s.scalars(select(LlmCall).order_by(LlmCall.id)).all()
        run = s.scalars(select(ConsultRun)).one()
    assert [c.stage for c in calls] == ["plan", "answer"]
    assert calls[0].cost_usd == pytest.approx(cost_usd("claude-haiku-5-5", 1000, 0, 5000, 100), abs=1e-6)
    assert run.tools == ["get_region_detail"] and run.latency_ms is not None


def test_long_prompt_and_unknown_model_cost_more():
    assert cost_usd("claude-haiku-5-5", 10_000, 0, 100_000, 0) == pytest.approx(5 * (0.001 + 0.001))
    assert cost_usd("someday-model", 1000, 0, 0, 0) == pytest.approx(0.01)


def test_budget_and_rate_limit_fall_back_to_rules():
    events, fake = talk(reply("안 불려야 해요."), daily_budget_usd=0)
    assert events[-1]["fallback"] == "budget" and not fake.requests
    events, fake = talk(reply("안 불려야 해요."), questions_per_minute=1)
    assert events[-1]["fallback"] == "rate_limited" and not fake.requests


def test_api_error_restarts_with_rules():
    events, _ = talk(
        reply("", tool("1", "get_region_detail", region_id="aewol")),
        RuntimeError("overloaded"),
        question="근처 병원 있어?",
    )
    assert "restart" in [e["type"] for e in events]
    assert events[-1]["mode"] == "rule" and events[-1]["fallback"] == "agent_error"
    with SessionLocal() as s:
        assert [c.error for c in s.scalars(select(LlmCall).order_by(LlmCall.id))] == [None, "RuntimeError"]


# ── 말투와 아이콘 ──


def test_icons_and_emoji():
    assert strip_emoji("🍜 식당\n- [서양국수](u) ★4.8 → 좋아요 ☎️ 120") == "식당\n- [서양국수](u) ★4.8 → 좋아요 120"
    assert pick_icon("근처 병원 있어?", "병원 24곳", ["medical"]) == "medical"
    assert pick_icon("애월이랑 한림 비교해줘", "한림이 점수가 높아요", []) is None
    assert pick_icon("아이랑 소아과", "", ["medical", "kids"]) is None
