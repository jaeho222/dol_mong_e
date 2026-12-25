"""추천 순위가 조건을 따르는지, 그리고 추정치의 오차에 얼마나 흔들리는지 잰다. 모델을 부르지 않는다.

실행: python -m evals.ranking [--update]

순위에는 정답이 없다. 그래서 '맞았는지'가 아니라 성질 셋을 본다.
- priority_lift: 중요한 것을 하나 고르면 1~3위의 그 항목 점수가 고르기 전보다 얼마나 오르는가 (0~1점)
- condition_spread: 조건을 바꿨을 때 1위로 나오는 동네가 몇 곳이나 되는가. 늘 같은 곳만 추천하면 1이다
- top1_stable / top3_stable: 동네마다 숙소비가 따로 ±15% 빗나가도 1위가 그대로인 비율, 1~3위가 겹치는 비율.
  렌터카, 버스, 식비 단가는 모든 동네가 같이 쓰므로 틀려도 같이 움직인다. 동네마다 따로 틀리는 것은 숙소비다
- top1_stable_worst: 총비용 전체가 동네마다 따로 ±15% 빗나간다고 본 가장 나쁜 경우
"""

import argparse
import random
from datetime import date

from app import clock
from app.engine import data
from app.engine.region import COST_ZERO_AT, PRIORITY_KEYS, rank_regions
from evals.report import compare

HIGHER = {"priority_lift", "condition_spread", "top1_stable", "top3_stable", "top1_stable_worst"}
TRIALS = 200


def scenarios() -> list[dict]:
    out = []
    for month in (1, 4, 7, 10):
        for days, people in ((14, 1), (30, 2), (90, 2), (365, 1)):
            for extra in (
                {"car": True},
                {"car": False},
                {"car": True, "with_kids": True},
                {"car": True, "prefer_quiet": True},
            ):
                out.append({"start_date": f"2027-{month:02d}-01", "days": days, "people": people} | extra)
    return out


def factor_value(row: dict, key: str) -> float:
    return row["cost_score"] if key == "비용" else row["living_scores"][key]


def top3_mean(cond: dict, key: str) -> float:
    return sum(factor_value(r, key) for r in rank_regions(cond, top_k=3)["results"]) / 3


def shaken_order(rows: list[dict], weights: dict, rng: random.Random, error: float, whole: bool = False) -> list[str]:
    """동네마다 비용을 따로 흔들어 다시 매긴 순위. 엔진과 같은 식을 쓴다."""
    totals = {}
    for r in rows:
        cost = r["cost"]
        wobbly = cost["total"] if whole else cost["breakdown"]["숙소"]
        totals[r["region_id"]] = cost["total"] + wobbly * rng.uniform(-error, error)
    low, scale = min(totals.values()), sum(weights.values())

    def score(r: dict) -> float:
        cost = min(1.0, max(0.0, 1 - (totals[r["region_id"]] / low - 1) / COST_ZERO_AT))
        return (cost * weights["비용"] + sum(v * weights[k] for k, v in r["living_scores"].items())) / scale

    return [r["region_id"] for r in sorted(rows, key=score, reverse=True)]


def measure() -> dict:
    rng = random.Random(20261225)
    cases = scenarios()
    ranked = [rank_regions(c, top_k=14) for c in cases]
    base = cases[4]
    lifts = [top3_mean(base | {"priorities": [k]}, k) - top3_mean(base, k) for k in PRIORITY_KEYS]
    winners = {r["results"][0]["region_id"] for r in ranked}
    winners |= {rank_regions(base | {"priorities": [k]}, top_k=1)["results"][0]["region_id"] for k in PRIORITY_KEYS}
    same_first = overlap = worst = total = 0
    for r in ranked:
        rows, weights = r["results"], r["weights"]
        before = shaken_order(rows, weights, rng, 0)
        for _ in range(TRIALS):
            after = shaken_order(rows, weights, rng, 0.15)
            same_first += after[0] == before[0]
            overlap += len(set(after[:3]) & set(before[:3])) / 3
            worst += shaken_order(rows, weights, rng, 0.15, whole=True)[0] == before[0]
            total += 1
    return {
        "scenarios": len(cases),
        "priority_lift": round(sum(lifts) / len(lifts), 4),
        "condition_spread": len(winners),
        "top1_stable": round(same_first / total, 4),
        "top3_stable": round(overlap / total, 4),
        "top1_stable_worst": round(worst / total, 4),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--update", action="store_true", help="지금 값을 새 기준선으로 저장")
    args = parser.parse_args()
    clock.today = lambda: date(2026, 12, 25)
    data.install(data.Dataset.from_csv())
    compare("ranking", measure(), HIGHER, set(), args.update)


if __name__ == "__main__":
    main()
