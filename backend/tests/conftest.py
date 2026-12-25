import os

os.environ["DATABASE_URL"] = os.getenv(
    "TEST_DATABASE_URL", "postgresql+psycopg://dolmong:dolmong@localhost:5432/dolmong_test"
)
os.environ["ANTHROPIC_API_KEY"] = ""

from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import clock, repository
from app.config import Settings, get_settings
from app.db import SessionLocal, engine
from app.engine import data
from app.main import app
from app.models import Base
from app.seed import seed

data.install(data.Dataset.from_csv())  # 정답을 계산하는 상수용. 테스트는 아래 schema가 올린 DB 데이터를 쓴다


@pytest.fixture(scope="session", autouse=True)
def schema():
    # 테스트가 실수로 개발 DB를 비우지 않게 막는다.
    assert engine.url.database.endswith("_test"), "테스트 DB 이름은 _test로 끝나야 합니다"
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as s:
        seed(s)
        repository.ensure_dataset(s)


@pytest.fixture(autouse=True)
def clean(schema):
    yield
    with engine.begin() as c:
        c.execute(text("TRUNCATE consult_runs, llm_calls RESTART IDENTITY CASCADE"))


@pytest.fixture(autouse=True)
def fixed_day(monkeypatch):
    """비교용 정답을 만든 날로 고정한다."""
    monkeypatch.setattr(clock, "today", lambda: date(2026, 12, 25))


@pytest.fixture
def session():
    with SessionLocal() as s:
        yield s


@pytest.fixture
def settings():
    return Settings(anthropic_api_key="", questions_per_minute=2, daily_budget_usd=1.0)


@pytest.fixture
def client(settings):
    app.dependency_overrides[get_settings] = lambda: settings
    yield TestClient(app)
    app.dependency_overrides.clear()
