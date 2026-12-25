"""상담 에이전트가 쓰는 도구.

모든 숫자, 장소, 출처는 여기서만 나온다. 모델은 어떤 도구를 어떤 순서로 부를지 고르고 결과를 말로 옮긴다.
리포트를 바꾸는 도구는 '제안'만 남긴다. 실제로 바꾸는 것은 사용자가 화면에서 누를 때다.
"""

import json
import re
from dataclasses import replace
from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.consult import rules as rule
from app.engine.conditions import Conditions
from app.engine.cost import estimate_total_cost
from app.engine.data import find_region_ids, load_regions
from app.engine.region import get_region_detail, label, rank_regions
from app.engine.rehearsal import rehearse

# ── 도구가 받는 '조건 바꾸기' (지금 리포트 조건에 덮어쓴다) ─────────────────
FACTORS = ["비용", "교통", "생활편의", "의료", "조용함", "자연", "날씨", "맛집", "밤길안심"]
CHANGES_SCHEMA = {
    "type": "object",
    "description": "지금 리포트 조건에서 바꿀 것만. 안 바꾸는 값은 넣지 않는다. 비우면 지금 조건 그대로.",
    "properties": {
        "start_date": {"type": "string", "description": "입도 날짜 YYYY-MM-DD (달만 말하면 그 달 1일)"},
        "days": {
            "type": "integer",
            "description": "체류 일수. 2주=14, 한 달=30, 두 달=60, 석 달=90, 반년=180, 1년=365",
        },
        "people": {"type": "integer", "minimum": 1, "maximum": 6},
        "car": {"type": "boolean", "description": "렌터카 true / 버스·도보 false"},
        "budget_total": {
            "type": ["integer", "null"],
            "description": "체류 전체 총예산(만 원). 예산 제한을 없애려면 null",
        },
        "with_kids": {"type": "boolean"},
        "remote_work": {"type": "boolean"},
        "with_pet": {"type": "boolean"},
        "prefer_quiet": {"type": "boolean"},
        "priorities": {
            "type": "array",
            "maxItems": 3,
            "items": {"type": "string", "enum": FACTORS},
            "description": "가장 중요한 것 최대 3개, 중요한 순서대로",
        },
    },
}
REGION_ID = {"type": "string", "description": "region_id (리포트 요약의 동네 목록에 있음)"}

TOPICS = {  # ask_data 주제 → 규칙 상담의 데이터 조회 함수 (consult.HANDLERS)
    "save": "예산 줄이는 방법 (question 에 '30만' 처럼 목표 금액이 있으면 그만큼 줄이는 조합)",
    "car_cost": "렌터카를 더하거나 빼면 비용이 얼마나 바뀌는지",
    "priority_cost": "치안·교통·자연 등 한 가지를 가장 중요하게 놓으면 순위·비용이 어떻게 바뀌는지 (question 에 그 항목 단어 포함)",
    "why": "이 동네 추천 점수 근거, 가중치, 계산 방법",
    "cons": "이 동네 단점·주의할 점",
    "compare": "추천 상위 3곳 장단점",
    "one_on_one": "두 동네 1대1 비교 (question 에 다른 동네 이름, 없으면 예산이 비슷한 동네)",
    "transit": "차 없이 살 만한지, 버스 정류장, 걸어서 장보기",
    "amenity": "빨래방·세탁소·헬스장·요가·수영장·약국·마트·편의점·사우나·스터디카페·동물병원·빵집 개수와 순위 (question 에 시설 이름)",
    "medical": "병·의원, 소아과, 응급실, 심야약국, 보건소",
    "lodging": "숙소비, 단기 숙소 1박 시세, 예약 많은 숙소, 농어촌 민박",
    "food": "평점 높은 식당·카페, 노포 비율",
    "gyul": "귤 당도 좋은 동네, 지금 나오는 품종, 근처 시장",
    "hotplace": "사람들이 많이 찾는 관광지",
    "beginner": "제주 처음일 때 가볼 곳 (관광지·오름·해변·식당·시장)",
    "kids": "아이랑 갈 곳 (아이 동반 관광상품, 박물관, 놀이터, 도서관, 소아 진료)",
    "activity": "요트·잠수함·유람선·낚시·카약·돌고래·레일바이크·카트·캠핑·오름·박물관·해수욕·축제 할 수 있는 곳 (question 에 활동 이름)",
    "season": "출발 달별 비용, 빨래 잘 마르는 달, 바람 센 달, 축제 있는 달",
    "safety": "치안·밤길 안전 점수와 근거",
    "contact": "데이터로 답할 수 없는 것(계약·전입·세금·지원금·버스 시간표 등) → 공식 문의처",
}

# ── 도구 정의 ────────────────────────────────────────────────
TOOLS = [
    {
        "name": "ask_data",
        "description": "동네 하나의 생활 정보를 우리 공공데이터에서 찾아 사실 문장으로 돌려준다. topic 별 내용:\n"
        + "\n".join(f"- {k}: {v}" for k, v in TOPICS.items()),
        "input_schema": {
            "type": "object",
            "properties": {
                "topic": {"type": "string", "enum": list(TOPICS)},
                "region_id": REGION_ID,
                "question": {
                    "type": "string",
                    "description": "사용자 질문 원문이나 핵심 단어 (시설·활동·목표 금액·다른 동네 이름 등이 들어 있어야 정확해진다)",
                },
            },
            "required": ["topic", "region_id", "question"],
        },
    },
    {
        "name": "rank_regions",
        "description": "조건(지금 리포트 조건 + changes)으로 제주 14개 동네의 비용·점수 순위를 다시 매긴다. "
        "'차 없이면 어디가 1위야?', '예산 200이면?' 같은 질문에 쓴다. 상위 동네와 예산 초과로 빠진 동네를 돌려준다.",
        "input_schema": {
            "type": "object",
            "properties": {"changes": CHANGES_SCHEMA, "top_k": {"type": "integer", "description": "기본 5"}},
        },
    },
    {
        "name": "compare_regions",
        "description": "동네 2~4곳을 같은 조건으로 나란히 비교한다 (총비용·항목별 비용·생활 점수·주의 사항·배지).",
        "input_schema": {
            "type": "object",
            "properties": {
                "region_ids": {"type": "array", "items": {"type": "string"}, "minItems": 2, "maxItems": 4},
                "changes": CHANGES_SCHEMA,
            },
            "required": ["region_ids"],
        },
    },
    {
        "name": "estimate_cost",
        "description": "동네 하나의 체류 비용을 항목별(숙소·렌터카/버스·식비·공과금)로 계산한다. changes 로 조건을 바꿔 볼 수 있다.",
        "input_schema": {
            "type": "object",
            "properties": {"region_id": REGION_ID, "changes": CHANGES_SCHEMA},
            "required": ["region_id"],
        },
    },
    {
        "name": "get_region_detail",
        "description": "동네 하나의 원본 지표(버스 정류장 수, 병원·소아과 수, 응급실 거리, 1월 기온, 혼잡도, 임대지수 등)를 돌려준다.",
        "input_schema": {"type": "object", "properties": {"region_id": REGION_ID}, "required": ["region_id"]},
    },
    {
        "name": "rehearse",
        "description": "그 동네에서 평일·주말 하루를 데이터 속 실제 장소로 짜 본 일과표 ('하루 어떻게 보내?', '주말에 뭐 해?').",
        "input_schema": {"type": "object", "properties": {"region_id": REGION_ID}, "required": ["region_id"]},
    },
    {
        "name": "propose_report_change",
        "description": "리포트 수정을 사용자에게 제안한다 (바로 바뀌지 않음). 화면에 바뀔 내용과 [적용하기] 버튼이 뜨고, 누르면 조건 입력값이 changes 로 바뀌어 "
        "순위가 다시 계산되며 select_region_id 동네가 열린다. 사용자 동의를 받기 전에 먼저 호출하는 도구다(카드가 동의를 묻는다). "
        "다른 도구로 계산한 뒤, 같은 답 안에서 호출한다.",
        "input_schema": {
            "type": "object",
            "properties": {
                "changes": CHANGES_SCHEMA,
                "select_region_id": {"type": "string", "description": "리포트에서 열어 줄 동네 (선택)"},
                "reason": {
                    "type": "string",
                    "description": "제안 카드에 보여 줄 한 줄 이유 (예: '차 없이 지낸다고 하셔서 버스·도보로')",
                },
            },
        },
    },
]
TOOLS[-1]["cache_control"] = {"type": "ephemeral"}  # 시스템 프롬프트 + 도구 정의는 매번 같으니 캐시

TOOL_LABEL = {
    "ask_data": "데이터 찾기",
    "rank_regions": "순위 다시 매기기",
    "compare_regions": "동네 비교",
    "estimate_cost": "비용 계산",
    "get_region_detail": "동네 지표 보기",
    "rehearse": "하루 일과 짜기",
    "propose_report_change": "리포트 수정 제안",
}
TOPIC_LABEL = {
    "save": "예산 절감",
    "car_cost": "렌터카 비용",
    "priority_cost": "우선순위별 비용",
    "why": "추천 근거",
    "cons": "단점",
    "compare": "상위 3곳 장단점",
    "one_on_one": "1대1 비교",
    "transit": "교통",
    "amenity": "생활 시설",
    "medical": "병원·응급실",
    "lodging": "숙소",
    "food": "맛집·카페",
    "gyul": "귤",
    "hotplace": "인기 관광지",
    "beginner": "처음 가볼 곳",
    "kids": "아이랑 갈 곳",
    "activity": "활동",
    "season": "시기",
    "safety": "치안",
    "contact": "문의처",
}
COND_NAME = {
    "start_date": "출발",
    "days": "기간",
    "people": "인원",
    "car": "이동",
    "budget_total": "예산",
    "with_kids": "아이",
    "remote_work": "원격근무",
    "with_pet": "반려동물",
    "prefer_quiet": "조용한 곳",
    "priorities": "중요한 것",
}


class Changes(BaseModel):
    """CHANGES_SCHEMA를 코드로 검사하는 짝."""

    model_config = ConfigDict(extra="ignore")
    start_date: date | None = None
    days: int | None = Field(None, ge=7, le=365)
    people: int | None = Field(None, ge=1, le=6)
    car: bool | None = None
    budget_total: int | None = Field(None, gt=0)
    with_kids: bool | None = None
    remote_work: bool | None = None
    with_pet: bool | None = None
    prefer_quiet: bool | None = None
    priorities: list[Literal[tuple(FACTORS)]] | None = Field(None, max_length=3)


# ── 도구 실행 ────────────────────────────────────────────────
def _apply(cond: Conditions, changes: dict | None) -> Conditions:
    """모델이 준 값은 그대로 믿지 않고 형식을 검사한다. 틀리면 오류가 모델에게 돌아가 다시 부르게 된다."""
    asked = Changes.model_validate(changes or {})
    ok = asked.model_dump(mode="json", include=asked.model_fields_set)
    ok = {k: v for k, v in ok.items() if v is not None or k == "budget_total"}
    return replace(cond, **ok) if ok else cond


def resolve_region(region_id: str) -> str:
    """Claude 가 이름('애월')을 넣어도 region_id 로 바꾼다."""
    if region_id in load_regions().index:
        return region_id
    ids = find_region_ids(region_id or "")
    if not ids:
        raise KeyError(f"모르는 동네: {region_id}. 리포트 요약의 region_id 중에서 고르세요.")
    return ids[0]


def _slim(r: dict) -> dict:
    """rank_regions 결과 한 동네 → Claude 에 보낼 만큼만 (전체는 동네당 4KB 라 토큰 낭비)."""
    ls = r["living_scores"]
    return {
        "region_id": r["region_id"],
        "name": r["name"],
        "score": r["score"],
        "total": r["cost"]["total"],
        "range": r["cost"]["range"],
        "breakdown": r["cost"]["breakdown"],
        "tier": r["cost"]["tier"],
        "best": [label(k) for k in sorted(ls, key=ls.get, reverse=True)[:2]],
        "worst": [label(k) for k in sorted(ls, key=ls.get)[:2]],
        "badges": r["badges"],
        "warnings": r["warnings"],
    }


def cond_brief(c: dict) -> dict:
    return {k: c.get(k) for k in COND_NAME if c.get(k) not in (None, False, [], "")} | {"car": c.get("car")}


def run_tool(name: str, args: dict, cond: Conditions, ctx: dict) -> dict:
    """도구 하나 실행. ctx 에 출처·리포트 변경을 모은다."""
    if name == "ask_data":
        topic = args["topic"]
        if topic not in rule.HANDLERS or rule.HANDLERS[topic] is None:
            raise KeyError(f"모르는 topic: {topic}")
        rid = resolve_region(args["region_id"])
        text = args.get("question", "")
        if topic == "activity" and not any(k in text for k in rule.ACTIVITY):
            if not re.search(rule.NO_DATA_ACTIVITY, text):
                text += " 요트"
        if topic == "amenity" and not any(re.search(p, text) for p, _ in rule.AMENITY_WORDS):
            text += " 마트 편의점 빨래방 헬스 약국"
        handler = rule.HANDLERS[topic]
        if topic == "activity" and not any(k in text for k in rule.ACTIVITY):  # 서핑·승마 등 데이터에 없는 활동
            handler = rule.HANDLERS["activity_nodata"]
        lines, sources, nxt = handler(rid, cond, text)
        ctx["sources"] += sources
        ctx["next"] = nxt
        ctx.setdefault("topics", []).append(topic)
        return {"region": get_region_detail(rid)["name"], "facts": lines, "sources": sources}

    if name == "rank_regions":
        c = _apply(cond, args.get("changes"))
        out = rank_regions(c, top_k=int(args.get("top_k") or 5))
        ctx["sources"].append("비용 계산식·추천 점수 (docs/COST_MODEL.md, docs/DATA.md)")
        return {
            "conditions": cond_brief(out["conditions"]),
            "weights": {label(k): round(v, 2) for k, v in out["weights"].items()},
            "results": [{"rank": i, **_slim(r)} for i, r in enumerate(out["results"], 1)],
            "over_budget": out["over_budget"][:4],
        }

    if name == "compare_regions":
        c = _apply(cond, args.get("changes"))
        ids = [resolve_region(x) for x in args["region_ids"]][:4]
        allr = rank_regions(replace(c, budget_total=None), top_k=14)["results"]
        rows = {r["region_id"]: r for r in allr}
        ctx["sources"].append("비용 계산식·추천 점수 (docs/COST_MODEL.md, docs/DATA.md)")
        return {
            "conditions": cond_brief(c.to_dict()),
            "regions": [
                _slim(rows[i])
                | {
                    "total_minus_first": rows[i]["cost"]["total"] - rows[ids[0]]["cost"]["total"],
                    "rank_of_14": [r["region_id"] for r in allr].index(i) + 1,
                    "living_scores": {label(k): v for k, v in rows[i]["living_scores"].items()},
                }
                for i in ids
                if i in rows
            ],
        }

    if name == "estimate_cost":
        c = _apply(cond, args.get("changes"))
        rid = resolve_region(args["region_id"])
        out = estimate_total_cost(rid, c)
        ctx["sources"].append("비용 계산식 docs/COST_MODEL.md")
        keep = (
            "region_id",
            "region_name",
            "tier",
            "total",
            "range",
            "per_month",
            "breakdown",
            "alternatives",
            "assumptions",
        )
        now = estimate_total_cost(rid, cond)["total"]
        return {k: out[k] for k in keep} | {"now_total": now, "difference_from_now": out["total"] - now}

    if name == "get_region_detail":
        d = get_region_detail(resolve_region(args["region_id"]))
        ctx["sources"].append("제주데이터허브 동네 지표 (docs/DATA.md)")
        return {k: v for k, v in d.items() if v is not None and str(v) != "nan"}

    if name == "rehearse":
        out = rehearse(resolve_region(args["region_id"]), cond)
        ctx["sources"] += out.get("sources", [])[:3]

        def pick(rows):
            return [{k: x[k] for k in ("time", "title", "place", "why")} for x in rows]

        return {
            "region": out["region_name"],
            "month": out["month"],
            "weekday": pick(out["weekday"]),
            "weekend": pick(out["weekend"]),
            "notes": out["notes"],
        }

    if name == "propose_report_change":
        c = _apply(cond, args.get("changes"))
        changed = {k: v for k, v in c.to_dict().items() if k in COND_NAME and v != cond.to_dict().get(k)}
        sel = resolve_region(args["select_region_id"]) if args.get("select_region_id") else None
        ctx["report_update"] = {
            "conditions": changed,
            "select_region_id": sel,
            "reason": args.get("reason") or ", ".join(COND_NAME[k] for k in changed),
        }
        if not changed and not sel:
            ctx["report_update"] = None
            return {"ok": False, "note": "지금 리포트와 같아서 제안하지 않았다."}
        return {
            "ok": True,
            "changed": changed,
            "select_region_id": sel,
            "note": "제안 카드가 화면에 뜬다. 사용자가 [적용하기]를 눌러야 바뀐다. 답 끝에 적용할지 물어본다.",
        }

    raise KeyError(f"모르는 도구: {name}")


def step_label(name: str, args: dict) -> str:
    base = TOOL_LABEL.get(name, name)
    names = load_regions()["name"].to_dict()

    def nm(r):
        return names.get(r) or (names.get(find_region_ids(r)[0]) if find_region_ids(r or "") else r)

    if name == "ask_data":
        return f"{base}: {nm(args.get('region_id'))} {TOPIC_LABEL.get(args.get('topic'), args.get('topic'))}"
    if name in ("estimate_cost", "get_region_detail", "rehearse"):
        return f"{base}: {nm(args.get('region_id'))}"
    if name == "compare_regions":
        return f"{base}: " + " vs ".join(nm(r) for r in args.get("region_ids", []))
    ch = args.get("changes") or {}
    if ch:
        return f"{base} ({', '.join(COND_NAME.get(k, k) for k in ch)} 바꿔서)"
    return base


INTERNAL = set(TOPICS) | {t["name"] for t in TOOLS}


def clean_answer(text: str) -> str:
    """내부 이름이 화면에 새지 않게: `transit`(버스·도보) → 버스·도보, 애월읍(aewol) → 애월읍, 남은 백틱 제거."""
    ids = INTERNAL | set(load_regions().index)
    text = re.sub(
        r"`?\b([a-z][a-z0-9_]*)\b`?\s*\(([^)]+)\)", lambda m: m.group(2) if m.group(1) in ids else m.group(0), text
    )
    text = re.sub(r"\s*\(\s*`?([a-z][a-z0-9_]*)`?\s*\)", lambda m: "" if m.group(1) in ids else m.group(0), text)
    text = re.sub(r"`([^`]*)`", lambda m: "" if m.group(1) in ids else m.group(1), text)
    return re.sub(r"[ \t]{2,}", " ", text).strip()


def clean_source(src: str) -> str:
    """참고 데이터 표기에서 파일 경로(docs/...md)와 문서 안 위치 표시를 뺀다."""
    src = re.sub(r"\(?\s*docs/[\w./]+(\s*,\s*docs/[\w./]+)*\s*\)?", "", src)
    src = re.sub(r"\s*→\s*'[^']*'\s*$", "", src)  # "지표 → '추천 점수'" → "지표"
    return src.strip(" ·,→").strip("'").strip() or "돌몽이 비용 계산식"


ASK_APPLY = re.compile(r"리포트[^.?!\n]{0,20}(수정|바꿔|바꾸|적용)[^.?!\n]{0,15}(드릴까요|할까요|드려도)")


# ── 리포트 요약 (Claude 가 '이 동네', '2위' 를 알아듣게) ──────────────────────
def report_context(region_id: str, cond: Conditions) -> str:
    ranked = rank_regions(cond, top_k=14)
    res = ranked["results"]
    here = next((r for r in res if r["region_id"] == region_id), None)
    if here is None:  # 예산 밖 동네를 보고 있으면 예산 없이
        here = next(
            (
                r
                for r in rank_regions(replace(cond, budget_total=None), top_k=14)["results"]
                if r["region_id"] == region_id
            ),
            None,
        )
    lines = [
        "[지금 사용자가 보는 리포트]",
        "조건: " + json.dumps(cond_brief(cond.to_dict()), ensure_ascii=False),
        "추천 순위 (순위. 이름(region_id) 점수, 총비용):",
    ]
    lines += [
        f"{i}. {r['name']}({r['region_id']}) {r['score']}점, {r['cost']['total']}만 원" for i, r in enumerate(res, 1)
    ]
    if ranked["over_budget"]:
        lines.append(
            "예산 초과로 빠짐: "
            + ", ".join(f"{o['name']}({o['region_id']}) {o['total']}만 원" for o in ranked["over_budget"])
        )
    if here:
        lines += [
            f"지금 열어 본 동네: {here['name']}({here['region_id']})",
            "  "
            + json.dumps(
                _slim(here) | {"indices": {k: v.get("text") for k, v in here["indices"].items()}}, ensure_ascii=False
            ),
        ]
    others = sorted(
        set(load_regions().index) - {r["region_id"] for r in res} - {o["region_id"] for o in ranked["over_budget"]}
    )
    if others:
        lines.append("그 밖의 동네 id: " + ", ".join(others))
    return "\n".join(lines)
