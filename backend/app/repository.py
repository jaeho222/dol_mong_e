"""DB를 읽고 쓰는 일은 모두 여기서 한다."""

import threading
import uuid
from datetime import datetime, timedelta

import pandas as pd
from sqlalchemy import Integer, String, func, select
from sqlalchemy.orm import Session

from app import models
from app.clock import KST
from app.engine import data
from app.models import ConsultRun, DatasetLoad, DataSource, LlmCall

DATA_MODELS = {
    "region_metrics": models.RegionMetric,
    "region_places": models.RegionPlace,
    "consult_places": models.ConsultPlace,
    "consult_counts": models.ConsultCount,
    "attractions": models.Attraction,
    "lodging": models.Lodging,
    "lodging_summary": models.LodgingSummary,
    "festival": models.Festival,
    "gyul_month": models.GyulMonth,
    "weather_month": models.WeatherMonth,
}
_loading = threading.Lock()


def read_frame(session: Session, model: type[models.Base]) -> pd.DataFrame:
    """표 하나를 CSV를 읽었을 때와 같은 열과 자료형의 DataFrame으로 만든다."""
    columns = [c for c in model.__table__.columns if c.name != "position"]
    rows = session.execute(select(*columns).order_by(model.position)).all()
    df = pd.DataFrame(rows, columns=[c.name for c in columns])
    kinds = {
        c.name: "int64" if isinstance(c.type, Integer) else "float64" for c in columns if not isinstance(c.type, String)
    }
    return df.astype(kinds)


def latest_load(session: Session) -> DatasetLoad | None:
    return session.scalar(select(DatasetLoad).order_by(DatasetLoad.id.desc()).limit(1))


def ensure_dataset(session: Session) -> str:
    """DB의 데이터가 바뀌었으면 엔진에 새로 올린다. 다시 적재해도 API를 껐다 켤 필요가 없다."""
    load = latest_load(session)
    if load is None:
        raise RuntimeError("적재된 데이터가 없어요. python -m app.seed를 실행하세요.")
    if data.version() != load.version:
        with _loading:
            if data.version() != load.version:
                data.install(
                    data.Dataset(load.version, {name: read_frame(session, m) for name, m in DATA_MODELS.items()})
                )
    return load.version


def list_sources(session: Session) -> list[DataSource]:
    return list(session.scalars(select(DataSource).order_by(DataSource.position)))


def _today() -> datetime:
    """한국 시각으로 오늘 0시."""
    return datetime.now(KST).replace(hour=0, minute=0, second=0, microsecond=0)


def spent_today(session: Session) -> float:
    return float(
        session.scalar(select(func.coalesce(func.sum(LlmCall.cost_usd), 0)).where(LlmCall.created_at >= _today()))
    )


def recent_questions(session: Session, client_hash: str) -> int:
    """최근 1분 동안 이 사용자가 모델에게 보낸 질문 수."""
    return session.scalar(
        select(func.count()).where(
            ConsultRun.client_hash == client_hash,
            ConsultRun.mode == "agent",
            ConsultRun.created_at > func.now() - timedelta(minutes=1),
        )
    )


def start_run(session: Session, client_hash: str, region_id: str, mode: str, fallback: str | None) -> uuid.UUID:
    run = ConsultRun(client_hash=client_hash, region_id=region_id, mode=mode, fallback=fallback, tools=[])
    session.add(run)
    session.commit()
    return run.id


def finish_run(session: Session, run_id: uuid.UUID, **values) -> None:
    run = session.get(ConsultRun, run_id)
    for key, value in values.items():
        setattr(run, key, value)
    session.commit()


def record_call(session: Session, run_id: uuid.UUID | None, record: dict) -> None:
    session.add(LlmCall(run_id=run_id, **record))
    session.commit()


def ops_summary(session: Session, budget_usd: float) -> dict:
    """최근 7일의 상담 신뢰도와 비용."""
    week = func.now() - timedelta(days=7)
    runs = session.execute(
        select(
            func.count(),
            func.count().filter(ConsultRun.mode == "agent"),
            func.count().filter(ConsultRun.fallback.is_not(None)),
            func.coalesce(func.sum(ConsultRun.claims_checked), 0),
            func.coalesce(func.sum(ConsultRun.claims_rejected), 0),
            func.coalesce(func.sum(ConsultRun.lines_dropped), 0),
            func.coalesce(func.sum(ConsultRun.rewrites), 0),
        ).where(ConsultRun.created_at > week)
    ).one()
    fallbacks = session.execute(
        select(ConsultRun.fallback, func.count())
        .where(ConsultRun.created_at > week, ConsultRun.fallback.is_not(None))
        .group_by(ConsultRun.fallback)
    ).all()
    stages = session.execute(
        select(
            LlmCall.stage,
            func.count(),
            func.sum(LlmCall.input_tokens + LlmCall.cache_write_tokens + LlmCall.cache_read_tokens),
            func.sum(LlmCall.output_tokens),
            func.sum(LlmCall.cost_usd),
            func.percentile_cont(0.5).within_group(LlmCall.latency_ms),
            func.count().filter(LlmCall.error.is_not(None)),
        )
        .where(LlmCall.created_at > week)
        .group_by(LlmCall.stage)
        .order_by(LlmCall.stage)
    ).all()
    load = latest_load(session)
    return {
        "consults": runs[0],
        "agent_consults": runs[1],
        "fallbacks": runs[2],
        "claims_checked": runs[3],
        "claims_rejected": runs[4],
        "lines_dropped": runs[5],
        "rewrites": runs[6],
        "fallback_reasons": [{"reason": r, "count": n} for r, n in fallbacks],
        "stages": [
            dict(
                zip(
                    ("stage", "calls", "input_tokens", "output_tokens", "cost_usd", "median_latency_ms", "errors"),
                    row,
                    strict=True,
                )
            )
            for row in stages
        ],
        "spent_today_usd": spent_today(session),
        "daily_budget_usd": budget_usd,
        "data_version": load.version[:12] if load else None,
        "data_loaded_at": load.loaded_at if load else None,
    }
