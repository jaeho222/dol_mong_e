"""CSV를 DB로 옮기고 코드를 다시 나눈 뒤에도 공모전 버전과 결과가 글자까지 같은지 확인한다."""

import pytest
from parity import RUN, differences, load

GOLDEN = load()


@pytest.mark.parametrize("kind", RUN)
def test_same_as_contest_version(kind):
    assert differences(kind, GOLDEN[kind]) == []


def test_golden_covers_varied_conditions():
    conds = [args[0] for args in GOLDEN["rank"]]
    assert {c["car"] for c in conds} == {True, False, None}
    assert any(c["budget_total"] for c in conds) and any(c["priorities"] for c in conds)
    assert any(c["days"] >= 90 for c in conds)
    assert {args[3] for args in GOLDEN["consult"]} >= {"save", "medical", "season", "compare", None}
