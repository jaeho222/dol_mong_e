"""지표를 기준선과 비교하고, 나빠졌으면 실패로 끝낸다."""

import json
import sys
from pathlib import Path

BASELINE = Path(__file__).with_name("baseline.json")
TOLERANCE = 0.005


def compare(section: str, current: dict[str, float], higher: set[str], lower: set[str], update: bool) -> None:
    saved = json.loads(BASELINE.read_text("utf-8")) if BASELINE.exists() else {}
    if update:
        saved[section] = current
        BASELINE.write_text(json.dumps(saved, ensure_ascii=False, indent=2) + "\n", "utf-8")
    baseline = saved[section]
    for key, value in current.items():
        print(f"{key:28} {value:<8} 기준선 {baseline[key]}")
    if bad := regressions(current, baseline, higher, lower):
        sys.exit(f"품질 하락: {', '.join(bad)}")


def regressions(current: dict, baseline: dict, higher: set[str], lower: set[str]) -> list[str]:
    bad = [k for k in higher if current[k] < baseline[k] - TOLERANCE]
    bad += [k for k in lower if current[k] > baseline[k] + TOLERANCE]
    return sorted(bad)
