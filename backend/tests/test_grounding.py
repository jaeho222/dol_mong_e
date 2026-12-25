import pytest

from app.agent import tools
from app.agent.grounding import FactBook, numbers
from app.engine.conditions import Conditions
from app.engine.cost import estimate_total_cost

COND = Conditions.from_dict({"start_date": "2027-01-01", "days": 30, "people": 2, "car": True})


def ctx():
    return {"sources": [], "next": None, "report_update": None, "topics": []}


@pytest.fixture
def book():
    b = FactBook()
    b.add(tools.run_tool("compare_regions", {"region_ids": ["aewol", "hallim"]}, COND, ctx()))
    b.add(tools.run_tool("ask_data", {"topic": "medical", "region_id": "aewol", "question": "병원"}, COND, ctx()))
    return b


AEWOL = estimate_total_cost("aewol", COND)["total"]
HALLIM = estimate_total_cost("hallim", COND)["total"]


def units(text):
    return [(round(n.value, 2), n.unit) for n in numbers(text)]


def test_reads_numbers_with_units():
    assert units("1,200만 원, 53%, 35분, 7.3℃") == [
        (1200, "money"),
        (53, "percent"),
        (35, "minute"),
        (7.3, "temperature"),
    ]
    assert units("7·8월 100만 원") == [(7, "month"), (8, "month"), (100, "money")]
    assert units("석 달은 90일, 3개월") == [(90, "day"), (90, "day")]
    assert units("1. 1박 72,000원") == [(1, None), (7.2, "money")]


def test_names_with_digits_are_not_claims():
    assert units("5·16도로와 1100도로, 국번 없이 120, 119") == []


def test_true_lines_pass(book):
    assert book.check(f"애월읍은 {AEWOL}만 원이에요.").ok
    assert book.check(f"애월읍은 약 {round(AEWOL * 1.02)}만 원이에요.").ok
    assert book.check("병원은 24곳이고 응급실까지 35분이에요.").ok


@pytest.mark.parametrize(
    "line",
    [
        f"애월읍은 {AEWOL + 40}만 원이에요.",
        f"애월읍은 {HALLIM}만 원이에요.",  # 한림의 금액
        "버스로 24분 걸려요.",  # 병원 24곳
        "064-999-1234로 전화해 보세요.",
        "[좋은병원](https://example.com/a)에 가 보세요.",
    ],
)
def test_ungrounded_lines_are_caught(book, line):
    assert not book.check(line).ok


def test_known_limits(book):
    """못 잡는 것도 테스트로 적어 둔다. 고치면 이 테스트를 바꾼다."""
    assert book.check("병원이 두 곳뿐이에요.").ok  # 한글로 쓴 수
    assert book.check("바다가 가까워서 수영하기 좋아요.").ok  # 숫자 없는 주장
