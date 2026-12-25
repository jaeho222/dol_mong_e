import pytest

from app.consult.parser import mentioned_conditions, parse_conditions
from app.engine.cost import estimate_total_cost
from app.engine.region import FACTOR_PARTS, rank_regions


def test_estimate_has_breakdown_and_range():
    r = estimate_total_cost("aewol", {"days": 30, "people": 2, "car": True})
    assert r["total"] == sum(r["breakdown"].values())
    assert r["range"][0] < r["total"] < r["range"][1]


def test_long_stay_compares_yearly_rent():
    r = estimate_total_cost("jeju_old", {"days": 365})
    assert r["tier"] == "연세"
    assert r["alternatives"]


def test_no_car_uses_bus():
    assert "버스" in estimate_total_cost("jeju_new", {"days": 30, "car": False})["breakdown"]


def test_budget_filter():
    r = rank_regions({"days": 30, "budget_total": 1})
    assert r["results"] == [] and r["over_budget"]


def test_region_subset():
    r = rank_regions({"days": 30, "regions": ["aewol", "seongsan"]})
    assert {x["region_id"] for x in r["results"]} == {"aewol", "seongsan"}


def test_factor_weights_add_up():
    for key, parts in FACTOR_PARTS.items():
        assert sum(p.weight for p in parts) == pytest.approx(1), key


def test_parser_examples():
    c = parse_conditions("1월부터 3개월, 둘이서, 차 없이, 원격근무, 월 200 이내")
    assert (c.days, c.people, c.car, c.remote_work, c.budget_total) == (90, 2, False, True, 600)
    assert c.resolved_start().month == 1
    c = parse_conditions("여름에 아이랑 2주 렌터카")
    assert (c.days, c.car, c.with_kids) == (14, True, True)
    assert parse_conditions("내년 3월부터 1년 살아보고 싶어").days == 365


def test_unmentioned_conditions_are_left_out():
    assert mentioned_conditions("차 없이 두 달") == {"car": False, "days": 60}
    assert mentioned_conditions("안녕") == {}


def test_example_sentence_on_the_screen():
    found = mentioned_conditions("1월부터 석 달, 둘이서, 차 없이, 예산 900만 원")
    assert found == {"start_date": "2027-01-01", "days": 90, "people": 2, "car": False, "budget_total": 900}
    assert mentioned_conditions("싸고 조용한 데, 오름 가까우면 좋겠어")["priorities"] == ["비용", "조용함", "자연"]
