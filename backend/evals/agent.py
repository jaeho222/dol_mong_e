"""상담 에이전트 평가.

모델 없이(CI):   python -m evals.agent [--update]
실제 모델로:     ANTHROPIC_API_KEY=... python -m evals.agent --live [--only id,id]

모델 없이 재는 것은 셋이다. 규칙 상담이 질문을 맞게 분류하고 맞는 사실을 말하는지, 맞는 도구를 불렀을 때
그 결과에 답에 필요한 사실이 다 들어 있는지, 숫자 검사가 틀린 숫자를 잡고 맞는 숫자를 통과시키는지.
정답 사실은 저장해 두지 않고 seed 데이터와 비용 계산식에서 그때그때 구한다.
"""

import argparse
import json
import os
import random
import re
import sys
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, replace
from datetime import date
from pathlib import Path

from app import clock
from app.agent import grounding, loop, service, tools
from app.agent.grounding import FactBook, Number
from app.agent.llm import Claude
from app.consult import rules
from app.consult.parser import mentioned_conditions
from app.engine import data
from app.engine.conditions import Conditions
from app.engine.cost import estimate_total_cost
from app.engine.data import find_region_ids, frame, get_region, load_regions
from app.engine.region import rank_regions
from evals.report import compare

CASES = Path(__file__).with_name("cases.json")
RESULTS = Path(__file__).with_name("results")
BASE = {"start_date": "2027-01-01", "days": 30, "people": 2, "car": True}
EVAL_DAY = date(2026, 12, 25)  # '다음 달', '내년'이 평가를 돌린 날에 따라 달라지지 않게 고정한다
INTERNAL_NAME = re.compile(r"\b(" + "|".join(sorted(tools.INTERNAL)) + r")\b|docs/|`")

HIGHER = {
    "rule_routing",
    "rule_routing_reworded",
    "rule_fact_recall",
    "tool_fact_recall",
    "caught_wrong_value",
    "caught_wrong_unit",
    "caught_wrong_region",
}
LOWER = {"rule_forbidden", "false_alarm"}


# ── 정답 사실: 데이터에서 계산한다 ──────────────────────────
@dataclass(frozen=True)
class Truth:
    value: float | None = None
    unit: str | None = None
    text: str | None = None

    def in_answer(self, answer: str) -> bool:
        if self.text is not None:
            return self.text in answer
        return any(n.unit == self.unit and grounding._close(n, self.value) for n in grounding.numbers(answer))

    def in_book(self, book: FactBook, raw: str) -> bool:
        if self.text is not None:
            return self.text in raw
        return any(f.unit in (self.unit, None) and abs(f.value - self.value) <= 0.5 for f in book.facts)


def _cost(rid: str, cond: Conditions, changes: dict) -> int:
    return estimate_total_cost(rid, replace(cond, **changes))["total"]


def truth(spec: list, cond: Conditions) -> Truth:
    kind, *args = spec
    unit_names = {"곳": "count", "대": "count", "분": "minute"}
    if kind == "text":
        return Truth(text=args[0])
    if kind == "metric":
        return Truth(float(get_region(args[0])[args[1]]), unit_names[args[2]])
    if kind == "cost":
        return Truth(_cost(args[0], cond, args[1]), "money")
    if kind == "cost_gap":
        return Truth(abs(_cost(args[0], cond, args[1]) - _cost(args[0], cond, args[2])), "money")
    if kind in ("best", "score"):
        changes = args[-1]
        rows = rank_regions(replace(cond, **changes), top_k=14)["results"]
        if kind == "best":
            return Truth(text=rows[0]["name"])
        return Truth(next(r["score"] for r in rows if r["region_id"] == args[0]), "score")
    if kind == "count":
        c = frame("consult_counts")
        rows = c[(c.region_id == args[0]) & (c.kind == args[1])]
        return Truth(float(rows.n.iloc[0]) if len(rows) else 0.0, "count")
    if kind == "per_night":
        s = frame("lodging_summary").set_index("region_id")
        return Truth(round(s.loc[args[0], "median_per_night"] / 1000) * 0.1, "money")
    if kind == "place":
        p = frame("region_places")
        return Truth(text=p[(p.region_id == args[0]) & (p.kind == args[1])].name.iloc[args[2]])
    if kind == "consult_place":
        p = frame("consult_places")
        return Truth(text=p[(p.region_id == args[0]) & (p.kind == args[1])].name.iloc[0])
    if kind == "attraction":
        a = frame("attractions")
        a = a[a.region_id == args[0]]
        popularity = a.reviews.fillna(0) + a.tickets.fillna(0)
        return Truth(text=a.loc[popularity.idxmax(), "name"])
    if kind == "attraction_like":
        a = frame("attractions")
        return Truth(text=a[a.name.str.contains(args[0])].name.iloc[0])
    if kind == "sweetest":
        df = load_regions()
        return Truth(text=df[df.gyul_samples >= 3].sort_values("gyul_brix").name.iloc[-1])
    if kind == "cheapest_month":
        totals = {m: _cost(args[0], cond, {"start_date": f"2027-{m:02d}-01"}) for m in range(1, 13)}
        return Truth(min(totals, key=totals.get), "month")
    if kind == "driest_month":
        w = frame("weather_month")
        w = w[w.station == get_region(args[0])["weather_station"]]
        return Truth(float(w.loc[w.laundry_share.idxmax(), "month"]), "month")
    raise ValueError(f"모르는 사실 종류: {kind}")


# ── 도구 호출 비교 ─────────────────────────────────────────
def signature(name: str, args: dict) -> str:
    """'ask_data:medical@aewol'처럼 비교할 수 있는 이름으로 바꾼다."""
    out = name + (f":{args['topic']}" if "topic" in args else "")
    ids = (
        find_region_ids(args.get("region_id", ""))
        if args.get("region_id") not in load_regions().index
        else [args["region_id"]]
    )
    return out + (f"@{ids[0]}" if ids else "")


def called(expected: str | list, signatures: list[str]) -> bool:
    options = [expected] if isinstance(expected, str) else expected
    return any(s == o or s.startswith(o + "@") for s in signatures for o in options)


def oracle_calls(case: dict) -> Iterator[tuple[str, dict]]:
    """기대하는 도구를 맞는 인자로 부른다면."""
    changes = {k: v for k, v in mentioned_conditions(case["question"]).items() if k != "priorities"}
    for expected in case["tools"]:
        first = expected if isinstance(expected, str) else expected[0]
        name, _, rid = first.partition("@")
        name, _, topic = name.partition(":")
        rid = rid or case["region"]
        if topic:
            yield name, {"topic": topic, "region_id": rid, "question": case["question"]}
        elif name == "compare_regions":
            others = find_region_ids(case["question"]) or [r for r in load_regions().index if r != rid][:1]
            yield name, {"region_ids": [rid, *others]}
        elif name == "rank_regions":
            yield name, {"changes": changes}
        elif name == "propose_report_change":
            yield "rank_regions", {"changes": case["proposal"]}
            yield name, {"changes": case["proposal"]}
        else:
            yield name, {"region_id": rid}


# ── 숫자 검사기 시험 ───────────────────────────────────────
def true_sentences(result: dict) -> list[str]:
    """도구 결과를 모델이 말할 법한 문장으로 옮긴다. 값은 모두 맞다."""
    if "facts" in result:
        return [line for line in result["facts"] if grounding.numbers(line)]
    out = []
    for r in result.get("results", []) + result.get("regions", []):
        out += [
            f"{r['name']}은 약 {r['total']:,}만 원이고 {r['score']}점이에요.",
            f"{r['name']} 식비는 {r['breakdown']['식비']}만 원이에요.",
        ]
        out.append(f"{r['name']}은 {r.get('rank') or r['rank_of_14']}위예요.")
    if "breakdown" in result:
        name = result["region_name"]
        out.append(f"{name}에서 지내면 모두 {result['total']:,}만 원쯤 들어요.")
        out += [f"{name}에서 {k}에 {v:,}만 원이 들어요." for k, v in result["breakdown"].items()]
    if "bus_stops" in result:
        out.append(f"{result['name']}에는 정류장이 {result['bus_stops']}곳, 병원이 {result['hospital_cnt']}곳 있어요.")
        out.append(f"{result['name']}에서 응급실까지 차로 {result['er_drive_min']}분 걸려요.")
    return out


def _swap(line: str, number: Number, new: str) -> str:
    return line.replace(number.text, new, 1)


def wrong_value(line: str, n: Number, rng: random.Random) -> str:
    """값을 5~40% 바꾼다. 화면에 적힌 자릿수에서 반드시 달라지게 한다."""
    raw = re.match(r"[\d,]+(?:\.\d+)?", n.text).group(0)
    value = float(raw.replace(",", ""))
    step = 10**-n.decimals
    changed = value * (1 + rng.choice([-1, 1]) * rng.uniform(0.05, 0.4))
    if abs(changed - value) < step:
        changed = value + step * rng.choice([1, 2])
    return _swap(line, n, n.text.replace(raw, f"{changed:,.{n.decimals}f}", 1))


def wrong_unit(line: str, n: Number, rng: random.Random) -> str | None:
    other = {"count": "분", "minute": "곳", "money": "곳", "score": "위", "percent": "점"}.get(n.unit)
    raw = re.match(r"[\d,]+(?:\.\d+)?", n.text).group(0)
    return _swap(line, n, raw + other) if other else None


def wrong_region(line: str, book: FactBook) -> str | None:
    """동네 이름만 다른 곳으로 바꾼다. 우연히 그 동네 값이기도 하면 틀린 문장이 아니므로 뺀다."""
    named = [r for r in load_regions().name if r in line]
    if len(named) != 1:
        return None
    here = [n for n in grounding.numbers(line) if n.unit == "money"]
    for rid, name in load_regions().name.items():
        if name == named[0]:
            continue
        theirs = [f.value for f in book.facts if f.unit == "money" and f.region == rid]
        if theirs and here and not any(grounding._close(n, v) for n in here for v in theirs):
            return line.replace(named[0], name)
    return None


def checker_scores(books: list[tuple[FactBook, list[str]]]) -> dict:
    rng = random.Random(20261225)
    tally = {k: [0, 0] for k in ("false_alarm", "caught_wrong_value", "caught_wrong_unit", "caught_wrong_region")}

    def add(key: str, hit: bool) -> None:
        tally[key][0] += hit
        tally[key][1] += 1

    for book, lines in books:
        for line in lines:
            add("false_alarm", not book.check(line).ok)
            for n in grounding.numbers(line):
                if n.unit is None or n.unit == "clock":
                    continue
                add("caught_wrong_value", not book.check(wrong_value(line, n, rng)).ok)
                if bad := wrong_unit(line, n, rng):
                    add("caught_wrong_unit", not book.check(bad).ok)
            if bad := wrong_region(line, book):
                add("caught_wrong_region", not book.check(bad).ok)
    return {k: round(hit / total, 4) if total else 0.0 for k, (hit, total) in tally.items()} | {
        "checker_samples": sum(total for _, total in tally.values())
    }


# ── 모델 없이 재기 ─────────────────────────────────────────
def load_cases(name: str = "cases") -> list:
    return json.loads(CASES.read_text("utf-8"))[name]


def conditions(case: dict) -> Conditions:
    return Conditions.from_dict(BASE | case.get("conditions", {}))


def forbidden(case: dict, answer: str) -> list[str]:
    found = [p for p in case.get("must_not", []) if re.search(p, answer)]
    return found + [m.group(0) for m in INTERNAL_NAME.finditer(answer)]


def measure_offline(cases: Iterable[dict], reworded: list, verbose: bool = False) -> dict:
    routing, rule_facts, tool_facts, bad_words, books = [], [], [], 0, []
    if verbose:
        for question, want in reworded:
            if (got := rules._intent(question)) != want:
                print(f"  말바꿈 {question}: {got} (기대 {want})")
    for case in cases:
        cond, rid = conditions(case), case["region"]
        truths = [(spec, truth(spec, cond)) for spec in case["facts"]]
        if "intent" in case:
            routing.append(rules._intent(case["question"]) == case["intent"])
            if verbose and not routing[-1]:
                print(f"  분류 {case['id']}: {rules._intent(case['question'])} (기대 {case['intent']})")

        events = list(service.rule_answer(case["question"], None, rid, cond, cond.to_dict()))
        answer = plain_dialect(case["question"], rid, cond) if events[-1]["mode"] == "rule" else ""
        for spec, t in truths:
            rule_facts.append(t.in_answer(answer))
            if verbose and not rule_facts[-1]:
                print(f"  규칙 답에 없음 {case['id']}: {spec} {t}")
        if words := forbidden(case, events[-1]["answer"]):
            bad_words += 1
            print(f"  금지 표현 {case['id']}: {words}")

        book, raw = FactBook(), ""
        book.add_text(case["question"])
        lines: list[str] = []
        ctx = {"sources": [], "next": None, "report_update": None, "topics": []}
        for name, args in oracle_calls(case):
            out = tools.run_tool(name, args, cond, ctx)
            book.add(out)
            raw += json.dumps(out, ensure_ascii=False, default=str)
            lines += true_sentences(out)
        books.append((book, lines))
        for spec, t in truths:
            tool_facts.append(t.in_book(book, raw) or t.text == "120" and "120" in raw)
            if verbose and not tool_facts[-1]:
                print(f"  도구 결과에 없음 {case['id']}: {spec} {t}")

    def rate(xs: list[bool]) -> float:
        return round(sum(xs) / len(xs), 4)

    return {
        "cases": len(books),
        "rule_routing": rate(routing),
        "rule_routing_reworded": rate(
            [rules._intent(q) in (want, {"activity": "activity_nodata"}.get(want)) for q, want in reworded]
        ),
        "rule_fact_recall": rate(rule_facts),
        "tool_fact_recall": rate(tool_facts),
        "rule_forbidden": bad_words,
    } | checker_scores(books)


def plain_dialect(question: str, rid: str, cond: Conditions) -> str:
    """규칙 상담의 답. 사실 대조는 제주어로 바꾼 뒤의 화면 글로 한다."""
    return list(service.rule_answer(question, None, rid, cond, cond.to_dict()))[-1]["answer"]


# ── 실제 모델로 재기 ───────────────────────────────────────
def run_live(case: dict, claude: Claude) -> dict:
    cond, check, trace, calls = conditions(case), loop.Check(), [], []
    original = tools.run_tool

    def spy(name: str, args: dict, *rest):
        calls.append(signature(name, args))
        return original(name, args, *rest)

    tools.run_tool = spy
    answer, proposal, error = "", None, None
    try:
        for event in loop.run(claude, case["question"], case["region"], cond, [], 6, check, trace):
            if event["type"] == "done":
                answer = event["answer"]
            if event["type"] == "proposal":
                proposal = event["proposal"]["conditions"]
    except Exception as e:
        error = type(e).__name__
    finally:
        tools.run_tool = original
    truths = [truth(s, cond) for s in case["facts"]]
    return {
        "id": case["id"],
        "calls": calls,
        "tools_ok": all(called(t, calls) for t in case["tools"]),
        "facts_found": sum(t.in_answer(answer) for t in truths),
        "facts_total": len(truths),
        "proposal_ok": "proposal" not in case or (proposal or None) == case["proposal"],
        "forbidden": forbidden(case, answer),
        "check": vars(check),
        "answer": answer,
        "error": error,
    }


def summarize_live(rows: list[dict], records: list[dict]) -> dict:
    facts = sum(r["facts_total"] for r in rows)
    claims = sum(r["check"]["claims_checked"] for r in rows)
    return {
        "cases": len(rows),
        "tool_accuracy": round(sum(r["tools_ok"] for r in rows) / len(rows), 4),
        "fact_recall": round(sum(r["facts_found"] for r in rows) / facts, 4) if facts else None,
        "proposal_accuracy": round(sum(r["proposal_ok"] for r in rows) / len(rows), 4),
        "forbidden": sum(bool(r["forbidden"]) for r in rows),
        "errors": sum(bool(r["error"]) for r in rows),
        "ungrounded_rate": round(sum(r["check"]["claims_rejected"] for r in rows) / claims, 4) if claims else None,
        "rewrites": sum(r["check"]["rewrites"] for r in rows),
        "cost_usd": round(sum(r["cost_usd"] for r in records), 4),
        "calls": len(records),
    }


def live(only: set[str]) -> None:
    key = os.getenv("ANTHROPIC_API_KEY", "").strip()
    if not key:
        sys.exit("ANTHROPIC_API_KEY가 없어요. 실제 모델 평가는 키가 있어야 돌릴 수 있어요.")
    model, limit, records = (
        os.getenv("CLAUDE_MODEL", "claude-haiku-5-5"),
        float(os.getenv("EVAL_BUDGET_USD", "0.5")),
        [],
    )

    def before() -> None:
        if sum(r["cost_usd"] for r in records) >= limit:
            sys.exit(f"평가 예산 {limit}달러를 다 썼어요. EVAL_BUDGET_USD로 늘릴 수 있어요.")

    claude = Claude.connect(key, model, 1500, 40, before=before, after=records.append)
    rows = []
    for case in load_cases():
        if only and case["id"] not in only:
            continue
        rows.append(run_live(case, claude))
        r = rows[-1]
        print(
            f"{r['id']:24} 도구 {'O' if r['tools_ok'] else 'X'} 사실 {r['facts_found']}/{r['facts_total']} {r['forbidden'] or ''}"
        )
    summary = {"model": model, "date": date.today().isoformat(), **summarize_live(rows, records)}
    RESULTS.mkdir(exist_ok=True)
    out = RESULTS / f"live-{model}-{summary['date']}.json"
    out.write_text(json.dumps({"summary": summary, "cases": rows}, ensure_ascii=False, indent=2) + "\n", "utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2), f"\n저장: {out}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--update", action="store_true", help="지금 값을 새 기준선으로 저장")
    parser.add_argument("--live", action="store_true", help="실제 모델로 평가(비용이 든다)")
    parser.add_argument("--only", default="", help="--live에서 돌릴 id를 쉼표로")
    parser.add_argument("-v", "--verbose", action="store_true", help="틀린 경우를 하나씩 보여준다")
    args = parser.parse_args()
    clock.today = lambda: EVAL_DAY
    data.install(data.Dataset.from_csv())
    if args.live:
        live({x for x in args.only.split(",") if x})
    else:
        compare(
            "agent", measure_offline(load_cases(), load_cases("paraphrases"), args.verbose), HIGHER, LOWER, args.update
        )


if __name__ == "__main__":
    main()
