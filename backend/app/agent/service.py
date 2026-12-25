"""상담 요청 하나를 처리한다: 규칙으로 답할지, 모델에게 맡길지 정하고 이벤트를 내보낸다.

모델이 답하지 못하는 모든 경우(키 없음, 사용량 제한, 예산 소진, API 오류)에 규칙 답으로 이어진다.
"""

import logging
import re
import time
from collections.abc import Callable, Generator, Iterator
from dataclasses import asdict

from sqlalchemy.orm import Session, sessionmaker

from app import repository
from app.agent import loop, tools
from app.agent.llm import BudgetExceeded, Claude
from app.config import Settings
from app.consult import rules
from app.consult.icons import pick_icon, qr_icons, strip_emoji
from app.consult.jeju import jeju
from app.consult.parser import mentioned_conditions
from app.engine.conditions import Conditions

log = logging.getLogger("dolmong.consult")
WANTS_CHANGE = re.compile(r"(리포트|조건).{0,12}(바꿔|바꾸|고쳐|수정|적용)|어디가\s*(제일\s*)?(좋|나)")


def greeting(region_id: str, conditions: dict, agent: bool) -> dict:
    hello = rules.greeting(region_id, conditions)
    answer = hello["answer"]
    if agent:
        intro = jeju(
            "저는 이 리포트와 연결된 AI Agent예요. 물어보시면 공공데이터를 찾고 다시 계산해서 답하고, "
            "조건이 달라지면 리포트 수정을 제안해요.\n"
            '예) "차 없이 두 달이면 어디가 좋아?" · "애월이랑 한림 비교해줘" · "아이랑 갈 건데 소아과 가까운 데는?"'
        )
        answer = answer.split("\n")[0] + "\n" + intro
    return {
        "type": "done",
        "mode": "greeting",
        "answer": strip_emoji(answer),
        "sources": [],
        "icon": None,
        "quick_replies": qr_icons(hello["quick_replies"]),
        "region_id": region_id,
    }


def _steps(label: str, found: list[str], sources: list[str]) -> Generator[dict]:
    step = {"id": "rule", "tool": "rule", "label": label}
    yield {"type": "step", **step, "state": "done", "found": found, "sources": sources}


def rule_change(question: str, region_id: str, cond: Conditions) -> Generator[dict] | None:
    """모델 없이도 "차 없이 두 달이면 어디가 좋아? 리포트도 바꿔줘"에 답한다. 문장에 나온 조건만 쓴다."""
    if not WANTS_CHANGE.search(question):
        return None
    changes = {k: v for k, v in mentioned_conditions(question).items() if cond.to_dict().get(k) != v}
    ctx = {"sources": [], "next": None, "report_update": None, "topics": []}
    if not changes:
        return None
    try:
        ranked = tools.run_tool("rank_regions", {"changes": changes, "top_k": 3}, cond, ctx)
        best = ranked["results"][0]["region_id"] if ranked["results"] else None
        tools.run_tool(
            "propose_report_change",
            {"changes": changes, "select_region_id": best, "reason": "말씀하신 조건으로 다시 계산했어요"},
            cond,
            ctx,
        )
    except ValueError:  # 다룰 수 없는 기간이나 인원이면 평소 규칙으로 답한다
        return None

    def events() -> Generator[dict]:
        sources = [tools.clean_source(s) for s in ctx["sources"]]
        found = loop.summarize(ranked)
        yield from _steps(tools.step_label("rank_regions", {"changes": changes}), found, sources)
        yield {"type": "proposal", "proposal": ctx["report_update"]}
        if best:
            lines = ["말씀하신 조건으로 다시 계산해 봤어요."]
            lines += [
                f"{i}. **{r['name']}** {r['score']}점, {r['total']:,}만 원" for i, r in enumerate(ranked["results"], 1)
            ]
            lines.append("아래 [적용하기]를 누르면 리포트를 이 조건으로 바꿀 수 있어요.")
        else:
            lines = ["그 조건으로는 예산 안에 드는 동네가 없어요.", "그래도 리포트를 바꾸려면 아래에서 적용해 주세요."]
        answer = jeju("\n".join(lines))
        for line in answer.split("\n"):
            yield {"type": "line", "text": line}
        yield {
            "type": "done",
            "mode": "rule",
            "answer": answer,
            "sources": sources,
            "icon": None,
            "quick_replies": qr_icons(rules._qr(["compare", "save"])),
            "region_id": region_id,
        }

    return events()


def rule_answer(
    question: str, intent: str | None, region_id: str, cond: Conditions, conditions: dict
) -> Generator[dict]:
    if not intent and (changed := rule_change(question, region_id, cond)):
        yield from changed
        return
    out = rules.run_consult(question, region_id, conditions, intent)
    answer = strip_emoji(out["answer"])
    sources = list(dict.fromkeys(tools.clean_source(s) for s in out["sources"]))
    if out["intent"] in tools.TOPICS and out["intent"] != "contact":
        label = tools.step_label("ask_data", {"topic": out["intent"], "region_id": out["region_id"]})
        yield from _steps(label, [], sources)
    for line in answer.split("\n"):
        yield {"type": "line", "text": line}
    yield {
        "type": "done",
        "mode": "rule",
        "answer": answer,
        "sources": sources,
        "icon": pick_icon(question, answer, [out["intent"]]),
        # 못 알아들은 질문이면 무엇을 물어볼 수 있는지 넓게 보여 준다
        "quick_replies": qr_icons(rules.QUICK[:8] if out["intent"] == "unknown" else out["quick_replies"]),
        "region_id": out["region_id"],
    }


def consult(
    sessions: sessionmaker[Session],
    settings: Settings,
    client_hash: str,
    region_id: str,
    conditions: dict,
    question: str,
    intent: str | None,
    history: list[dict],
    connect: Callable[..., Claude] = Claude.connect,
) -> Iterator[dict]:
    question = question.strip()
    if not question and not intent:
        yield greeting(region_id, conditions, settings.agent_enabled)
        return

    cond = Conditions.from_dict(conditions)
    started = time.monotonic()
    check, trace, fallback = loop.Check(), [], None
    with sessions() as session:
        use_agent = bool(question) and not intent and settings.agent_enabled
        if use_agent and repository.recent_questions(session, client_hash) >= settings.questions_per_minute:
            use_agent, fallback = False, "rate_limited"
        run_id = repository.start_run(session, client_hash, region_id, "agent" if use_agent else "rule", fallback)

        def before() -> None:
            if repository.spent_today(session) >= settings.daily_budget_usd:
                raise BudgetExceeded

        try:
            if use_agent:
                claude = connect(
                    settings.anthropic_api_key,
                    settings.claude_model,
                    settings.agent_max_tokens,
                    settings.agent_timeout_seconds,
                    before=before,
                    after=lambda record: repository.record_call(session, run_id, record),
                )
                try:
                    for event in loop.run(
                        claude, question, region_id, cond, history, settings.agent_max_turns, check, trace
                    ):
                        yield event | ({"check": asdict(check), "fallback": None} if event["type"] == "done" else {})
                    return
                except BudgetExceeded:
                    fallback = "budget"
                except loop.NoAnswer:
                    fallback = "no_answer"
                except Exception as error:
                    log.warning("모델 상담 실패, 규칙으로 답함: %s", type(error).__name__)
                    fallback = "agent_error"
                yield {"type": "restart"}  # 화면은 지금까지 받은 줄, 과정, 제안을 지우고 규칙 답을 새로 받는다
            for event in rule_answer(question, intent, region_id, cond, conditions):
                if event["type"] == "step" and event["state"] == "done":
                    trace.append(event)
                yield event | ({"check": None, "fallback": fallback} if event["type"] == "done" else {})
        finally:
            session.rollback()
            repository.finish_run(
                session,
                run_id,
                fallback=fallback,
                tools=[t["tool"] for t in trace],
                latency_ms=round((time.monotonic() - started) * 1000),
                **asdict(check),
            )
