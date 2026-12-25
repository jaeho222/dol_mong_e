"""공모전 버전(커밋 7ce43a7)이 냈던 결과와 지금 결과를 글자까지 비교한다.

golden/contest.json.gz는 옮기기 전 코드로 만든 값이다. 고치지 않는다.
"""

import gzip
import json
from pathlib import Path

from app.consult.parser import parse_conditions
from app.consult.rules import run_consult
from app.engine.region import rank_regions
from app.engine.rehearsal import rehearse
from app.engine.savings import budget_alternatives, suggest_savings

GOLDEN = Path(__file__).parent / "golden" / "contest.json.gz"

RUN = {
    "rank": lambda c: rank_regions(c, top_k=14),
    "rehearse": lambda c, rid: rehearse(rid, c),
    "savings": lambda c, rid, target: suggest_savings(rid, c, target),
    "alternatives": lambda c: budget_alternatives(c),
    "consult": lambda c, rid, question, intent: run_consult(question, rid, c, intent),
    "parse": lambda text: parse_conditions(text).to_dict() | {"start_date": parse_conditions(text).start_date},
}


def plain(value):
    """numpy 숫자를 파이썬 숫자로 바꿔 JSON에 담긴 값과 같은 꼴로 만든다."""
    default = lambda v: v.item() if hasattr(v, "item") else str(v)  # noqa: E731
    return json.loads(json.dumps(value, ensure_ascii=False, default=default))


# 일부러 고친 문장. 노포 비율이 높다는 근거에 '평이 좋은 가게가 많아요'라고 적혀 있던 잘못을 바로잡았다.
CORRECTED = {"평이 좋은 가게가 많아요": "오래된 식당이 많아요"}


def load(path: Path = GOLDEN) -> dict:
    text = gzip.decompress(path.read_bytes()).decode()
    for wrong, right in CORRECTED.items():
        text = text.replace(wrong, right)
    return json.loads(text)


def differences(kind: str, cases: list) -> list:
    """달라진 경우만 (입력, 예전, 지금)으로 돌려준다."""
    out = []
    for *args, before in cases:
        now = plain(RUN[kind](*args))
        if now != before:
            out.append((args, before, now))
    return out
