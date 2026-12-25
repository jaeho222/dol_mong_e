"""지역 비교·추천 도구.

점수 = 항목별 점수(0~1)의 가중평균. 항목 = 비용 + 생활환경 8가지(FACTOR_PARTS).
가중치:
  - 사용자가 '가장 중요한 것 3가지'(Conditions.priorities)를 고르면 고른 순서대로 3·2·1, 나머지 0.3
  - 안 고르면 예전처럼 조건에서 추정: 비용 = 생활환경 합과 같은 비중(50:50), 차 없음 → 교통 ×3,
    아이 → 의료 ×3, 겨울 체류 → 날씨 ×2, 조용한 곳 → 조용함 ×2
점수 매기는 법:
  - 생활환경: 14개 권역 안의 순위 기반 0~1 (원도심처럼 한 곳이 튀어도 나머지가 0 근처로 눌리지 않게)
  - 비용: 가장 싼 동네 대비 몇 % 비싼지로 (50% 비싸면 0점). 실제 차이가 작으면 점수 차이도 작다

새 생활환경 항목을 추가하려면 seed/region_metrics.csv와 models.RegionMetric에 열을 넣고 FACTOR_PARTS에 한 줄을 더한다.
"""

from dataclasses import dataclass

import pandas as pd

from app.engine.conditions import Conditions
from app.engine.cost import estimate_total_cost
from app.engine.data import frame, get_region, load_regions
from app.engine.evidence import cost_evidence, living_evidence
from app.engine.indices import region_indices, stay_months

COST_ZERO_AT = 0.5  # 가장 싼 동네보다 50% 비싸면 비용 점수 0


def _rank(s: pd.Series) -> pd.Series:
    """순위 기반 0~1 (제일 낮은 곳 0, 제일 높은 곳 1). 값 하나가 튀어도 나머지가 한쪽에 몰리지 않는다."""
    if len(s) < 2:
        return s * 0 + 0.5
    return (s.rank(method="average") - 1) / (len(s) - 1)


# 재미 지수: 추천 순위에는 넣지 않고 결과에 따로 붙인다 (0~1, 높을수록 그 성격이 강함).
# 계산 근거·교차검증은 docs/DATA.md '재미 지수'. 컬럼이 없는 CSV(sample)면 건너뛴다.
FUN_INDICES = {
    # 거주 인구당 렌터카 체류 지점 수(제주 평균=1). 원값은 인구 규모를 따라가서(r=0.87) 쓰지 않음
    "렌터카습격": ("rentcar_index", lambda df: _rank(df["rentcar_index"])),
    # 지번주소 기준 권역 내 오름 개수
    "오름부자": ("oreum_cnt", lambda df: _rank(df["oreum_cnt"])),
    # 영업 중 음식점 중 20년 이상(2006년 이전 인허가) 비율
    "노포": ("nopo_ratio", lambda df: _rank(df["nopo_ratio"])),
    # 2021~2023 신생 사업체 ÷ 활동 사업체
    "요즘뜨는": ("new_biz_rate", lambda df: _rank(df["new_biz_rate"])),
}


def fun_scores(df: pd.DataFrame) -> pd.DataFrame:
    return pd.DataFrame({k: f(df) for k, (col, f) in FUN_INDICES.items() if col in df.columns}, index=df.index)


def _col(df: pd.DataFrame, c: str, default: float = 0.0) -> pd.Series:
    return df[c].astype(float).fillna(default) if c in df.columns else pd.Series(default, index=df.index)


def _weather_score(df: pd.DataFrame, cond: Conditions) -> pd.Series:
    """머무는 달 기준: 겨울(11~2월)이 끼면 1월 기온·일조, 아니면 그 달 빨래 마르는 날 비율."""
    months = stay_months(cond)
    if set(months) & {11, 12, 1, 2}:
        return 0.5 * _rank(_col(df, "jan_temp")) + 0.5 * _rank(_col(df, "sunshine_jan"))
    w = frame("weather_month")
    share = w[w["month"].isin(months)].groupby("station")["laundry_share"].mean()
    return _rank(df["weather_station"].map(share).fillna(share.mean()))


# 생활환경 항목: (df, cond) → 0~1 Series. 사용자가 고르는 선택지 키와 같다.
# 화면에 보이는 이름 (코드 안 키는 그대로 두고 여기서만 바꾼다). 프론트는 /api/estimate 응답의 labels 를 쓴다.
FACTOR_LABELS = {
    "교통": "교통",
    "생활편의": "편의시설",
    "의료": "의료",
    "조용함": "한적함",
    "자연": "자연 환경",
    "날씨": "날씨",
    "맛집": "맛집",
    "밤길안심": "안전",
    "비용": "비용",
}


def label(k: str) -> str:
    return FACTOR_LABELS.get(k, k)


@dataclass(frozen=True)
class Part:
    """항목 점수를 이루는 지표 하나. 화면의 '데이터와 계산식'도 이 표를 그대로 보여 준다."""

    column: str
    weight: float
    label: str
    source: str  # 제주데이터허브 데이터 번호
    higher_is_better: bool = True
    missing: float = 0.0
    limit: float | None = None  # 있으면 순위 대신 '이 값보다 낮으면 1점, 아니면 0점'

    def score(self, df: pd.DataFrame) -> pd.Series:
        values = _col(df, self.column, self.missing)
        if self.limit is not None:
            return (values < self.limit).astype(float)
        return _rank(values if self.higher_is_better else -values)


FACTOR_PARTS: dict[str, list[Part]] = {
    "교통": [Part("bus_stops", 0.6, "정류장 수", "612"), Part("bus_routes", 0.4, "기·종점 노선 수", "611")],
    "생활편의": [Part("amenity_cnt", 1.0, "슈퍼마켓, 편의점, 카페, 세탁소 수", "793")],
    "의료": [
        Part("hospital_cnt", 0.4, "병·의원 수", "859"),
        Part("pediatric_cnt", 0.3, "소아 진료 병·의원 수", "859"),
        Part("er_drive_min", 0.3, "응급실까지 차로 걸리는 시간", "1046", higher_is_better=False, missing=60),
    ],
    # 관광객 비율만 보면 원도심처럼 '관광객은 적지만 번화한' 곳이 조용하게 나와서 도심 정도(상가 수)를 넣었다
    "조용함": [
        Part("crowd_index", 0.25, "관광객 비율", "583", higher_is_better=False),
        Part("rentcar_index", 0.2, "렌터카가 머문 정도", "1208", higher_is_better=False, missing=1),
        Part("amenity_cnt", 0.4, "상가 수(도심 정도)", "793", higher_is_better=False),
        Part("noise_wecpnl", 0.15, "비행기 소음이 75 미만인지", "783", higher_is_better=False, limit=75),
    ],
    "자연": [
        Part("oreum_cnt", 0.5, "오름 수", "811"),
        Part("camping_cnt", 0.25, "캠핑장 수", "810"),
        Part("beach_cnt", 0.25, "해변 수", "784"),
    ],
    # 겨울이 낀 체류일 때의 재료. 다른 계절은 _weather_score가 습도로 계산한다
    "날씨": [
        Part("jan_temp", 0.5, "1월 평균기온", "877"),
        Part("sunshine_jan", 0.5, "1월 일조시간", "877"),
    ],
    "맛집": [
        Part("food_top", 0.6, "평점 4.5 이상 식당 수", "906"),
        Part("nopo_ratio", 0.4, "20년 넘은 식당 비율", "780"),
    ],
    # 112 신고는 경찰서 관할이 3개뿐이라 약하게 넣는다
    "밤길안심": [
        Part("cctv_idx", 0.7, "인구 대비 공공 CCTV", "846"),
        Part("police_call_idx", 0.3, "1인당 112 신고", "491", higher_is_better=False, missing=1),
    ],
}


def factor_score(key: str, df: pd.DataFrame, cond: Conditions) -> pd.Series:
    if key == "날씨":
        return _weather_score(df, cond)
    return sum(part.weight * part.score(df) for part in FACTOR_PARTS[key])


# 화면·Agent 가 쓰는 선택지 (비용 포함). 원격근무는 와이파이·공유오피스가 아직 수동값이라 뺐다.
PRIORITY_KEYS = ["비용", *FACTOR_PARTS]
PRIORITY_WEIGHTS = (3.0, 2.0, 1.0)
UNCHOSEN_WEIGHT = 0.3


def _weights(cond: Conditions) -> dict:
    """항목별 가중치 (비용 포함)."""
    chosen = [p for p in (cond.priorities or []) if p in PRIORITY_KEYS][:3]
    if chosen:
        w = {k: UNCHOSEN_WEIGHT for k in PRIORITY_KEYS}
        for k, v in zip(chosen, PRIORITY_WEIGHTS, strict=False):
            w[k] = v
        return w
    w = {k: 1.0 for k in FACTOR_PARTS}
    if cond.car is False:
        w["교통"] = 3.0
    if cond.with_kids:
        w["의료"] = 3.0
    start = cond.resolved_start()
    if start.month in (11, 12, 1, 2) or (start.month == 10 and cond.days > 45):
        w["날씨"] = 2.0
    if cond.prefer_quiet:
        w["조용함"] = 2.0
    w["비용"] = sum(w.values())  # 비용 : 생활환경 = 50 : 50
    return w


def _badges(row: dict, scores: dict, cond: Conditions, w: dict) -> tuple[list[str], list[str]]:
    good, warn = [], []
    winter = bool(set(stay_months(cond)) & {11, 12, 1, 2})
    if scores["교통"] >= 0.6:
        good.append("차 없어도 괜찮아요")
    elif cond.car is False and scores["교통"] < 0.3:
        warn.append("버스가 드물어요")
    if winter and scores["날씨"] >= 0.7:
        good.append("겨울이 따뜻해요")
    if row["pediatric_cnt"] > 0 and cond.with_kids:
        good.append("소아과 있어요")
    if row["er_drive_min"] >= 40:
        warn.append(f"응급실까지 {int(row['er_drive_min'])}분")
    if scores["조용함"] >= 0.7:
        good.append("조용한 동네예요")
    if row["cowork_cnt"] >= 2 and cond.remote_work:
        good.append("공유오피스 있어요")
    if row["odor_flag"]:
        warn.append("축산 악취 민원 지역")
    if winter and row["snow_road_flag"]:
        warn.append("폭설 땐 산간도로 통제")
    return good, warn


def rank_regions(conditions: dict | Conditions, top_k: int = 5) -> dict:
    cond = conditions if isinstance(conditions, Conditions) else Conditions.from_dict(conditions)
    df = load_regions()
    all_regions = df
    # 점수 정규화는 '제주 전체' 기준으로 해야 일부 지역만 비교해도 의미가 유지된다
    scores = pd.DataFrame({k: factor_score(k, df, cond) for k in FACTOR_PARTS})
    fun = fun_scores(df)
    if cond.regions:
        df = df[df["region_id"].isin(cond.regions)]
        scores = scores.loc[df.index]
        fun = fun.loc[df.index]
    w = _weights(cond)

    costs = {rid: estimate_total_cost(rid, cond) for rid in df.index}
    total_series = pd.Series({rid: c["total"] for rid, c in costs.items()})
    # 가장 싼 동네 대비 % 차이로 (전체 14곳 기준이 아니라 비교 대상 안에서)
    cost_score = (1 - (total_series / total_series.min() - 1) / COST_ZERO_AT).clip(0, 1)
    all_scores = scores.assign(비용=cost_score)
    final = sum(all_scores[k] * w[k] for k in w) / sum(w.values())

    items, over_budget = [], []
    for rid in final.sort_values(ascending=False).index:
        row = df.loc[rid].to_dict()
        sc = scores.loc[rid].round(2).to_dict()
        good, warn = _badges(row, sc, cond, w)
        item = {
            "region_id": rid,
            "name": row["name"],
            "zone": row["zone"],
            "lat": row["lat"],
            "lon": row["lon"],
            "score": round(float(final[rid]) * 100),
            "living_scores": sc,
            "cost_score": round(float(cost_score[rid]), 2),
            "fun_scores": fun.loc[rid].round(2).to_dict() if not fun.empty else {},
            # 눈에 띄는 동네 지수만 (임계값 못 넘으면 빠짐) — app/engine/indices.py
            "indices": region_indices(row, all_regions, cond),
            # 화면의 '?'·'산정방식 보기'에 쓰는 근거 문장 (app/engine/evidence.py)
            "evidence": {
                "living": living_evidence(row, scores.loc[rid].to_dict(), all_regions),
                "cost": cost_evidence(costs[rid], row),
                "weights": {k: round(v, 2) for k, v in w.items()},
            },
            "cost": costs[rid],
            "badges": good,
            "warnings": warn,
        }
        if cond.budget_total and costs[rid]["total"] > cond.budget_total:
            over_budget.append(item)
        else:
            items.append(item)

    return {
        "conditions": cond.to_dict(),
        "weights": w,
        "labels": FACTOR_LABELS,
        "results": items[:top_k],
        "over_budget": sorted(
            (
                {
                    "region_id": i["region_id"],
                    "name": i["name"],
                    "total": i["cost"]["total"],
                    "score": i["score"],
                    "over": i["cost"]["total"] - cond.budget_total,
                }
                for i in over_budget
            ),
            key=lambda x: x["total"],
        ),
        "unit": "만원",
    }


def get_region_detail(region_id: str) -> dict:
    row = get_region(region_id)
    return {k: (v.item() if hasattr(v, "item") else v) for k, v in row.items()}


def list_regions() -> list[dict]:
    df = load_regions()
    return df[["region_id", "name", "city", "zone", "lat", "lon"]].to_dict(orient="records")
