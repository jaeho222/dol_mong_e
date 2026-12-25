"""문장에서 조건을 뽑는 규칙. 검색창에 말로 적은 조건을 채울 때 쓴다. 모델을 부르지 않는다."""

import re
from datetime import date

from app import clock
from app.engine.conditions import Conditions
from app.engine.data import find_region_ids

KOR_NUM = {
    "한": 1,
    "두": 2,
    "석": 3,
    "넉": 4,
    "세": 3,
    "네": 4,
    "다섯": 5,
    "여섯": 6,
    "일곱": 7,
    "여덟": 8,
    "아홉": 9,
    "열": 10,
}


def _num(tok: str) -> int:
    return int(tok) if tok.isdigit() else KOR_NUM.get(tok, 1)


def _parse_days(t: str) -> int | None:
    if re.search(r"반\s*년", t):
        return 180
    if re.search(r"(1|일|한)\s*년", t):
        return 365
    m = re.search(r"(\d+|한|두|세|네|다섯|여섯|석|넉)\s*(개월|달)", t)
    if m:
        return _num(m.group(1)) * 30
    m = re.search(r"(\d+|한|두|세|네)\s*주", t)
    if m:
        return _num(m.group(1)) * 7
    m = re.search(r"(\d+)\s*(박|일)(?!\s*월)", t)
    if m:
        return int(m.group(1))
    if "한달" in t:
        return 30
    return None


def _parse_start(t: str) -> str | None:
    today = clock.today()
    m = re.search(r"(\d{1,2})\s*월", t)
    month = int(m.group(1)) if m and 1 <= int(m.group(1)) <= 12 else None
    if month is None:
        for kw, mo in (("여름", 7), ("겨울", 12), ("봄", 4), ("가을", 10)):
            if kw in t:
                month = mo
                break
    if month is None:
        return None
    year = today.year + 1 if ("내년" in t or month <= today.month) else today.year
    return date(year, month, 1).isoformat()


def _parse_people(t: str) -> int | None:
    m = re.search(r"(\d+)\s*(명|인)", t)
    if m:
        return int(m.group(1))
    for kw, n in (("혼자", 1), ("둘이", 2), ("부부", 2), ("커플", 2), ("셋이", 3), ("넷이", 4)):
        if kw in t:
            return n
    return None


def _parse_car(t: str) -> bool | None:
    if re.search(r"차\s*(없|x|X|안|빼)|뚜벅|버스로|대중교통", t):
        return False
    if re.search(r"렌트|렌터카|차\s*(있|가지고|끌고)|자차", t):
        return True
    return None


def _parse_budget(t: str, days: int) -> int | None:
    months = max(days / 30, 1)
    m = re.search(r"월\s*(\d+)\s*(만|백)?", t)
    if m:
        v = int(m.group(1)) * (100 if m.group(2) == "백" else 1)
        return round(v * months)
    m = re.search(r"(총|전체|예산)\s*(\d+)\s*(만|백)?", t)
    if m:
        return int(m.group(2)) * (100 if m.group(3) == "백" else 1)
    m = re.search(r"(\d+)\s*만\s*원?\s*(이내|이하|까지|안쪽)", t)
    if m:
        return int(m.group(1))
    return None


def mentioned_conditions(text: str) -> dict:
    """문장에 실제로 나온 조건만. 말하지 않은 조건을 추측해서 채우지 않는다."""
    t = text.strip()
    days = _parse_days(t)
    found = {
        "start_date": _parse_start(t),
        "days": days,
        "people": _parse_people(t),
        "car": _parse_car(t),
        "budget_total": _parse_budget(t, days or 30),
        "with_kids": bool(re.search(r"아이|애기|아기|초등|유아|키즈|자녀", t)) or None,
        "remote_work": bool(re.search(r"원격|재택|워케이션|리모트|노트북|일하면서", t)) or None,
        "with_pet": bool(re.search(r"강아지|반려|고양이|댕댕", t)) or None,
        "prefer_quiet": bool(re.search(r"조용|한적|힐링|쉬고", t)) or None,
        "priorities": _wanted_first(t) or None,
    }
    return {k: v for k, v in found.items() if v is not None}


def _wanted_first(t: str) -> list[str]:
    """중요하다고 말한 것만. '예산 300만 원'이나 '버스로 다녀요'를 우선순위로 오해하지 않는다."""
    if not re.search(r"중요|우선|챙기|좋은|좋겠|가까|많은|싸|저렴|가성비", t):
        return []
    cheap = re.search(r"싸|저렴|가성비|아끼", t)
    return [k for k in _parse_priorities(t) if k != "비용" or cheap]


def parse_conditions(text: str) -> Conditions:
    """문장 하나로 조건을 전부 만든다. 말하지 않은 것은 기본값으로 둔다."""
    t = text.strip()
    found = mentioned_conditions(t)
    people = 3 if re.search(r"아이|애들|가족", t) else 1
    regions = find_region_ids(t) if re.search(r"비교|중에|vs|랑|이랑", t) else []
    return Conditions(**{"people": people} | found | {"priorities": _parse_priorities(t)}, regions=regions)


_PRIORITY_WORDS = [
    ("비용", r"싸|저렴|가성비|돈|예산|아끼"),
    ("교통", r"버스|대중교통|교통"),
    ("생활편의", r"마트|편의점|편의시설|장보기"),
    ("의료", r"병원|소아과|응급"),
    ("조용함", r"조용|한적|북적|관광객 적"),
    ("자연", r"오름|자연|바다|해변|캠핑|숲"),
    ("날씨", r"날씨|따뜻|햇볕|빨래"),
    ("맛집", r"맛집|식당|노포|먹"),
    ("밤길안심", r"치안|안전|밤길|CCTV|씨씨티비"),
]


def _parse_priorities(t: str) -> list[str]:
    """문장에 처음 나온 순서대로 최대 3개."""
    hits = []
    for key, pat in _PRIORITY_WORDS:
        m = re.search(pat, t)
        if m:
            hits.append((m.start(), key))
    return [k for _, k in sorted(hits)][:3]
