import json

COND = {"start_date": "2027-01-01", "days": 30, "people": 2, "car": True}


def consult(client, **body):
    res = client.post("/api/consult", json={"region_id": "aewol", "conditions": COND} | body)
    assert res.status_code == 200 and res.headers["content-type"].startswith("text/event-stream")
    return [json.loads(line[6:]) for line in res.text.split("\n") if line.startswith("data: ")]


def test_health_says_whether_the_model_is_connected(client):
    body = client.get("/api/health").json()
    assert body["status"] == "ok" and body["agent"] is False


def test_report_ranks_all_regions(client):
    body = client.post("/api/report", json=COND).json()
    assert len(body["results"]) == 14
    scores = [r["score"] for r in body["results"]]
    assert scores == sorted(scores, reverse=True)


def test_bad_conditions_are_rejected(client):
    for bad in ({"days": 3}, {"people": 9}, {"priorities": ["와이파이"]}, {"start_date": "언젠가"}, {"unknown": 1}):
        assert client.post("/api/report", json=COND | bad).status_code == 422, bad


def test_budget_alternatives_fit_the_budget(client):
    body = client.post("/api/budget-alternatives", json=COND | {"budget_total": 250}).json()
    assert body["items"]
    assert all(f["new_total"] <= 250 for i in body["items"] for f in i["fixes"])


def test_rehearsal(client):
    body = client.post("/api/rehearsal", json={"region_id": "aewol", "conditions": COND}).json()
    assert body["weekday"] and body["weekend"]
    assert client.post("/api/rehearsal", json={"region_id": "seoul"}).status_code == 404


def test_parse_fills_only_what_was_said(client):
    body = client.post("/api/conditions/parse", json={"text": "차 없이 두 달, 강아지랑"}).json()
    assert body["car"] is False and body["days"] == 60 and body["with_pet"] is True and body["people"] is None
    assert client.post("/api/conditions/parse", json={"text": "3일만"}).status_code == 422


def test_greeting_then_quick_button(client):
    hello = consult(client)[-1]
    assert hello["mode"] == "greeting" and hello["quick_replies"]
    events = consult(client, intent="medical")
    assert events[0]["type"] == "step" and "병원" in events[0]["label"]
    assert events[-1]["mode"] == "rule" and events[-1]["sources"]
    assert "\n".join(e["text"] for e in events if e["type"] == "line") == events[-1]["answer"]


def test_change_request_works_without_a_key(client):
    events = consult(client, message="차 없이 두 달이면 어디가 좋아? 리포트도 바꿔줘")
    proposal = next(e["proposal"] for e in events if e["type"] == "proposal")
    assert proposal["conditions"] == {"days": 60, "car": False}
    assert proposal["select_region_id"]


def test_question_outside_the_data_goes_to_the_call_center(client):
    assert "120" in consult(client, message="보증금 분쟁은 어디에 물어봐?")[-1]["answer"]


def test_method_shows_the_constants_in_use(client):
    from app.engine.cost import COST

    body = client.get("/api/method").json()
    food = next(c for c in body["costs"] if c["name"] == "식비")
    assert food["values"][0] == ["첫 사람", f"월 {COST['food_month_first']}만 원"]
    assert len(body["factors"]) == 8 and len(body["sources"]) == 100


def test_ops_counts_consults(client):
    consult(client, intent="save")
    body = client.get("/api/ops").json()
    assert body["consults"] == 1 and body["agent_consults"] == 0
