"""'데이터와 계산식' 화면의 내용. 숫자는 계산에 쓰는 상수(COST, FACTOR_PARTS)에서 바로 읽는다.

값을 바꾸면 화면 설명도 같이 바뀐다. 설명을 따로 적어 두었다가 어긋나는 일을 막는다.
"""

from app.engine.cost import COST
from app.engine.region import COST_ZERO_AT, FACTOR_PARTS, PRIORITY_WEIGHTS, UNCHOSEN_WEIGHT, label


def _months(values: dict[int, float], unit: str) -> list[tuple[str, str]]:
    """같은 값인 달을 묶는다: ('7, 8월', '1.3배')"""
    groups: dict[float, list[int]] = {}
    for month, value in values.items():
        groups.setdefault(value, []).append(month)
    return [(", ".join(map(str, m)) + "월", f"{v:g}{unit}") for v, m in groups.items()]


def _lengths() -> list[tuple[str, str]]:
    out, start = [], 1
    for limit, mult in COST["length_mult"]:
        out.append((f"{start}일 이상" if limit > 730 else f"{limit}일까지", f"{mult:g}배"))
        start = limit + 1
    return out


def cost_items() -> list[dict]:
    c = COST
    return [
        {
            "name": "단기 숙소",
            "formula": "권역 월 기준가 × 동네 임대지수 × 인원 배율 ÷ 30을 머무는 날마다 더하고, 달과 기간 배율을 곱한 뒤 청소비를 더해요",
            "values": _months(c["season_mult"], "배")
            + _lengths()
            + [(f"{n}명", f"{m:g}배") for n, m in c["size_mult"].items()]
            + [("청소비", f"{c['cleaning_fee']}만 원")],
            "basis": "권역 기준가는 jeju.com 2026 한달살이 가이드의 가격대 중간값이에요. 배율도 같은 가이드와 숙소 예약 사이트의 할인 사례를 보고 정했어요.",
            "state": "가정",
        },
        {
            "name": "동네 임대지수",
            "formula": "환산월세(월세 + 보증금 × 5.5% ÷ 12)를 면적으로 나눈 값의 중앙값을 제주 전체와 비교해요",
            "values": [("자료", "전월세 실거래 17,717건")],
            "basis": "국토교통부 전월세 실거래가, 2025년 11월부터 2026년 10월까지예요.",
            "state": "실거래",
        },
        {
            "name": "연세(1년 계약)",
            "formula": "90일 이상이면 연세도 계산해서 단기 숙소보다 싸면 연세로 보여 줘요",
            "values": [
                ("1년 기준값", f"{c['yearly_rent_base']}만 원"),
                ("보증금(총액에 안 넣음)", f"{c['yearly_deposit_base']}만 원"),
                ("가구와 이사", f"{c['yearly_setup_cost']}만 원"),
            ],
            "basis": "당근부동산 제주시 원룸 연세 평균이에요. 2026년 11월에 한 번 본 값이에요.",
            "state": "표본",
        },
        {
            "name": "렌터카",
            "formula": "머무는 날마다 그 달의 월 단가 ÷ 30을 더해요",
            "values": _months(c["car_month"], "만 원"),
            "basis": "jeju.com 2026 가이드의 월 40만~60만 원과 성수기 요금 기사를 보고 정했어요.",
            "state": "가정",
        },
        {
            "name": "버스",
            "formula": "한 사람 월 비용 × 인원 × 개월 수",
            "values": [("한 사람", f"월 {c['bus_month_per_person']}만 원")],
            "basis": "기본요금으로 하루 두세 번 탄다고 봤어요.",
            "state": "가정",
        },
        {
            "name": "식비",
            "formula": "첫 사람 비용 + 추가 인원 비용, 거의 집에서 해 먹는 기준이에요",
            "values": [
                ("첫 사람", f"월 {c['food_month_first']}만 원"),
                ("한 명 추가", f"월 {c['food_month_extra']}만 원"),
            ],
            "basis": "jeju.com 2026 가이드의 취사 위주 월 50만~70만 원이에요.",
            "state": "가정",
        },
        {
            "name": "공과금과 난방",
            "formula": "월 공과금에 12월부터 2월까지 난방비를 더해요",
            "values": [
                ("단기 숙소", f"월 {c['utility_month']}만 원"),
                ("연세", f"월 {c['utility_month_yearly']}만 원"),
                ("겨울 난방", f"월 {c['winter_heating']}만 원"),
                ("중산간이면 추가", f"월 {c['winter_heating_inland']}만 원"),
            ],
            "basis": "기름보일러 사례를 참고했어요. 제주 난방비 자료는 아직 없어요.",
            "state": "가정",
        },
    ]


def factors() -> list[dict]:
    notes = {"날씨": "겨울(11월~2월)이 끼지 않으면 대신 머무는 달에 습도가 65% 미만인 날의 비율을 써요."}
    return [
        {
            "key": key,
            "label": label(key),
            "parts": [{"label": p.label, "weight": p.weight, "source": p.source} for p in parts],
            "note": notes.get(key),
        }
        for key, parts in FACTOR_PARTS.items()
    ]


def weighting() -> list[str]:
    first, second, third = (f"{w:g}" for w in PRIORITY_WEIGHTS)
    return [
        "항목마다 14개 동네를 순위로 세워 0~1점을 주고, 가중치로 평균을 내요.",
        f"비용은 가장 싼 동네보다 몇 % 비싼지로 매겨요. {COST_ZERO_AT:.0%} 비싸면 0점이에요.",
        f"중요한 것을 고르면 고른 순서대로 {first}, {second}, {third}배, 나머지는 {UNCHOSEN_WEIGHT:g}배로 봐요.",
        "고르지 않으면 비용과 생활환경을 반반으로 보고, 차가 없으면 교통, 아이가 있으면 의료를 3배로 봐요.",
    ]


LIMITS = [
    "예약할 수 있는 숙소의 견적이 아니에요. 동네끼리 비교하려고 만든 추정치예요.",
    "1~2주처럼 짧은 일정은 숙소마다 값 차이가 커서 더 많이 빗나갈 수 있어요.",
    "식당과 관광지 평점은 2021년 구글 리뷰라서 지금은 문을 닫은 곳이 있을 수 있어요.",
    "공공와이파이와 공유오피스 수는 손으로 넣은 추정값이라 점수에 쓰지 않아요.",
    "안전 점수는 CCTV와 신고 수로 만든 비교값이에요. 안전을 보장하지 않아요.",
]
