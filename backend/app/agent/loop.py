"""도구 호출 루프. 답은 한 줄씩 근거를 확인하고, 통과한 줄만 밖으로 내보낸다.

    질문 → 모델이 도구를 고름 → 도구 실행, 결과를 FactBook에 기록 → … → 모델이 답을 씀
    → 줄마다 숫자·전화번호·링크 대조 → 통과하면 바로 화면으로

근거 없는 줄이 나오면 이유를 알려 주고 한 번 다시 쓰게 한다. 또 틀리면 그 줄만 뺀다.
"""

import json
from collections.abc import Generator
from dataclasses import dataclass, field

from app.agent import tools
from app.agent.grounding import FactBook
from app.agent.llm import Claude
from app.agent.prompts import SYSTEM
from app.consult import rules
from app.consult.icons import pick_icon, qr_icons, strip_emoji
from app.consult.jeju import jeju
from app.engine.conditions import Conditions

NO_TOOLS = {"tool_choice": {"type": "none"}}


class NoAnswer(RuntimeError):
    """끝까지 돌았지만 보여 줄 수 있는 답이 없다."""


@dataclass
class Check:
    """근거 검사 결과. 화면과 consult_runs에 남긴다."""

    claims_checked: int = 0
    claims_rejected: int = 0
    lines_dropped: int = 0
    rewrites: int = 0


@dataclass
class Draft:
    """모델이 지금 쓰고 있는 답. 줄이 완성될 때마다 검사한다."""

    book: FactBook
    check: Check
    drop_bad_lines: bool
    shown: list[str] = field(default_factory=list)
    problems: list[str] = field(default_factory=list)
    text: str = ""
    _pending: str = ""

    def feed(self, piece: str) -> Generator[dict]:
        self.text += piece
        self._pending += piece
        *lines, self._pending = self._pending.split("\n")
        for line in lines:
            yield from self._judge(line)

    def finish(self) -> Generator[dict]:
        line, self._pending = self._pending, ""
        yield from self._judge(line)

    def _judge(self, raw: str) -> Generator[dict]:
        line = strip_emoji(tools.clean_answer(raw))
        if not line:
            return
        verdict = self.book.check(line)
        self.check.claims_checked += verdict.checked
        if not verdict.ok:
            self.check.claims_rejected += len(verdict.problems)
            self.problems += verdict.problems
            if self.drop_bad_lines:
                self.check.lines_dropped += 1
            return
        # 다시 쓰게 할 답은 뒷줄이 맞더라도 더 보여 주지 않는다.
        if self.problems and not self.drop_bad_lines:
            return
        self.shown.append(line)
        yield {"type": "line", "text": jeju(line)}


def clean_history(history: list[dict]) -> list[dict]:
    """대화 기록 → 모델 입력. user로 시작하고 역할이 번갈아 나오게, 최근 8개만."""
    out: list[dict] = []
    for turn in history[-8:]:
        role, text = turn.get("role"), str(turn.get("content") or "")[:1500]
        if role not in ("user", "assistant") or not text:
            continue
        if out and out[-1]["role"] == role:
            out[-1]["content"] += "\n" + text
        else:
            out.append({"role": role, "content": text})
    while out and out[0]["role"] != "user":
        out.pop(0)
    if out and out[-1]["role"] == "user":
        out.pop()
    return out


def summarize(result: dict) -> list[str]:
    """화면의 '확인한 과정'에 보여 줄 도구 결과 몇 줄. 도구가 돌려준 값만 쓴다."""
    if "facts" in result:
        return [strip_emoji(line).strip() for line in result["facts"] if line.strip()][:6]
    if "error" in result:
        return []
    rows = result.get("results") or result.get("regions")
    if rows:
        lines = [f"{r['name']} {r['score']}점, {r['total']:,}만 원" for r in rows[:5]]
        over = [f"{o['name']} {o['total']:,}만 원" for o in result.get("over_budget", [])]
        return lines + ([f"예산을 넘은 곳: {', '.join(over)}"] if over else [])
    if "breakdown" in result:
        parts = ", ".join(f"{k} {v:,}만 원" for k, v in result["breakdown"].items())
        return [f"{result['region_name']} 합계 {result['total']:,}만 원", parts]
    if "weekday" in result:
        return [f"{x['time']} {x['title']}: {x['place']}" for x in result["weekday"][:5]]
    if "bus_stops" in result:
        return [
            f"정류장 {result['bus_stops']}곳, 병·의원 {result['hospital_cnt']}곳, 응급실까지 {result['er_drive_min']}분"
        ]
    return []


def run(
    claude: Claude,
    question: str,
    region_id: str,
    cond: Conditions,
    history: list[dict],
    max_turns: int,
    check: Check,
    trace: list[dict],
) -> Generator[dict]:
    """상담 한 번을 이벤트로 내보낸다. check와 trace는 중간에 끊겨도 기록할 수 있게 밖에서 받는다."""
    report = tools.report_context(region_id, cond)
    system = [
        {"type": "text", "text": SYSTEM, "cache_control": {"type": "ephemeral"}},
        {"type": "text", "text": report},
    ]
    past = clean_history(history)
    messages = [*past, {"role": "user", "content": question}]

    book = FactBook()
    book.add_text(report)
    # 사용자가 말한 숫자는 되받아 말할 수 있다. 예전 답의 숫자는 조건이 바뀌었을 수 있어 인정하지 않는다.
    for turn in [*past, {"role": "user", "content": question}]:
        if turn["role"] == "user":
            book.add_text(turn["content"])
    for contact in rules.CONTACTS.values():
        book.add_text(f"{contact['name']} {contact['tel']} {contact.get('hours', '')}")

    ctx = {"sources": [], "next": None, "report_update": None, "topics": []}
    asked_for_card = asked_again = final_only = False

    for turn in range(max_turns + 3):  # 고쳐 쓰기 세 번(잘림, 카드 누락, 근거 없음)은 따로 센다
        if turn >= max_turns:
            final_only = True
        draft = Draft(book, check, drop_bad_lines=check.rewrites > 0)
        stream = claude.stream(
            "answer" if trace else "plan",
            system=system,
            tools=tools.TOOLS,
            messages=messages,
            **(NO_TOOLS if final_only else {}),
        )
        while True:
            try:
                yield from draft.feed(next(stream))
            except StopIteration as done:
                message = done.value
                break

        calls = [b for b in message.content if b.type == "tool_use"]
        if message.stop_reason == "tool_use" and calls:
            if draft.shown:
                yield {"type": "reset"}
            messages.append({"role": "assistant", "content": message.content})
            results = []
            for call in calls:
                args = dict(call.input or {})
                step = {"id": call.id, "tool": call.name, "label": tools.step_label(call.name, args)}
                yield {"type": "step", **step, "state": "running", "found": [], "sources": []}
                seen = len(ctx["sources"])
                try:
                    out, failed = tools.run_tool(call.name, args, cond, ctx), False
                    book.add(out)
                except Exception as error:  # 도구 오류는 모델에게 돌려줘 스스로 고치게 한다
                    out, failed = {"error": str(error)}, True
                step |= {
                    "state": "failed" if failed else "done",
                    "found": summarize(out),
                    "sources": list(dict.fromkeys(tools.clean_source(s) for s in ctx["sources"][seen:])),
                }
                trace.append(step)
                yield {"type": "step", **step}
                if call.name == "propose_report_change" and ctx["report_update"]:
                    yield {"type": "proposal", "proposal": ctx["report_update"]}
                results.append(
                    {
                        "type": "tool_result",
                        "tool_use_id": call.id,
                        "is_error": failed,
                        "content": json.dumps(out, ensure_ascii=False, default=str),
                    }
                )
            messages.append({"role": "user", "content": results})
            continue

        truncated = message.stop_reason == "max_tokens"
        if not truncated:
            yield from draft.finish()

        retry = None
        if (truncated or not draft.text.strip()) and not asked_again:
            asked_again = final_only = True
            retry = (
                "(시스템) 답이 끊겼거나 비어 있다. 도구를 더 부르지 말고, 지금까지 받은 도구 결과로 "
                "답 전체를 처음부터 짧게 다시 써라. 목록은 4줄 이내로."
            )
        elif draft.problems and check.rewrites == 0:
            check.rewrites += 1
            retry = (
                "(시스템) 도구 결과와 맞지 않는 값이 있어 답을 내보내지 않았다: " + "; ".join(draft.problems[:6]) + ". "
                "필요하면 도구로 다시 확인하고, 확인되지 않는 값은 빼고 답 전체를 다시 써라. 이 지적은 답에 언급하지 않는다."
            )
        elif tools.ASK_APPLY.search(draft.text) and ctx["report_update"] is None and not asked_for_card:
            asked_for_card = True
            retry = (
                "(시스템) 리포트 수정을 물었는데 propose_report_change 를 호출하지 않아 화면에 [적용하기] 카드가 없다. "
                "지금 호출하고, 답은 처음과 같은 내용으로 다시 써라."
            )
        if retry:
            if draft.shown:
                yield {"type": "reset"}
            if draft.text.strip():
                messages.append({"role": "assistant", "content": draft.text.strip()})
            messages.append({"role": "user", "content": retry})
            continue
        break

    if not draft.shown:
        raise NoAnswer
    answer = "\n".join(draft.shown)
    yield {
        "type": "done",
        "mode": "agent",
        "answer": jeju(answer),
        "sources": list(dict.fromkeys(tools.clean_source(s) for s in ctx["sources"]))[:5],
        "icon": pick_icon(question, answer, ctx["topics"]),
        "quick_replies": qr_icons(rules._qr(ctx["next"] or [])[:3]),
        "region_id": region_id,
    }
