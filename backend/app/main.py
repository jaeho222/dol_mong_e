import hashlib
import json
from collections.abc import Iterator

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app import method, repository
from app.agent import service
from app.config import Settings, get_settings
from app.consult.parser import mentioned_conditions
from app.db import SessionLocal, get_session
from app.engine import region
from app.engine.data import load_regions
from app.engine.rehearsal import rehearse
from app.engine.savings import budget_alternatives
from app.schemas import (
    BudgetAlternatives,
    ConditionsIn,
    ConsultEvent,
    ConsultIn,
    Health,
    MentionedConditions,
    Method,
    Ops,
    Region,
    RegionRequest,
    Rehearsal,
    Report,
    SentenceIn,
)

app = FastAPI(title="돌몽이 API", version="2.0.0")


def dataset(session: Session = Depends(get_session)) -> str:
    """계산하기 전에 엔진의 데이터가 DB와 같은지 확인한다."""
    try:
        return repository.ensure_dataset(session)
    except RuntimeError as error:
        raise HTTPException(503, str(error)) from error


def known_region(region_id: str) -> str:
    if region_id not in load_regions().index:
        raise HTTPException(404, "모르는 동네예요. 목록에 있는 14곳 중에서 골라 주세요.")
    return region_id


def client_hash(request: Request, settings: Settings) -> str:
    """IP는 저장하지 않고 해시만 남긴다. API는 웹 서버 뒤에만 두므로 전달 헤더를 믿는다."""
    ip = request.headers.get("x-client-ip") or (request.client.host if request.client else "unknown")
    return hashlib.sha256(f"{settings.client_hash_salt}:{ip}".encode()).hexdigest()


@app.get("/api/health")
def health(version: str = Depends(dataset), settings: Settings = Depends(get_settings)) -> Health:
    return Health(status="ok", agent=settings.agent_enabled, data_version=version[:12])


@app.get("/api/regions", dependencies=[Depends(dataset)])
def regions() -> list[Region]:
    return [Region(**r) for r in region.list_regions()]


@app.post("/api/report", dependencies=[Depends(dataset)])
def report(conditions: ConditionsIn) -> Report:
    """조건에 맞춰 14개 동네의 비용과 점수를 계산하고 순위를 매긴다."""
    return Report.model_validate(region.rank_regions(conditions.to_engine(), top_k=14))


@app.post("/api/budget-alternatives", dependencies=[Depends(dataset)])
def budget_options(conditions: ConditionsIn) -> BudgetAlternatives:
    """예산을 넘어 빠진 동네를 예산 안으로 넣는 방법."""
    out = budget_alternatives(conditions.to_engine())
    return BudgetAlternatives(**{k: v for k, v in out.items() if k != "raise"}, raises=out.get("raise", []))


@app.post("/api/rehearsal", dependencies=[Depends(dataset)])
def rehearsal(body: RegionRequest) -> Rehearsal:
    """평일과 주말 하루를 데이터에 있는 실제 장소로 짜 본다."""
    return Rehearsal.model_validate(rehearse(known_region(body.region_id), body.conditions.to_engine()))


@app.post("/api/conditions/parse", dependencies=[Depends(dataset)])
def parse(body: SentenceIn) -> MentionedConditions:
    """문장에서 조건을 뽑는다. 말하지 않은 조건은 null로 둔다."""
    found = mentioned_conditions(body.text)
    if not 7 <= found.get("days", 30) <= 365:
        raise HTTPException(422, "7일부터 1년까지만 계산할 수 있어요.")
    if not 1 <= found.get("people", 1) <= 6:
        raise HTTPException(422, "여섯 명까지만 계산할 수 있어요.")
    return MentionedConditions(**found)


@app.post(
    "/api/consult",
    dependencies=[Depends(dataset)],
    response_class=StreamingResponse,
    responses={200: {"model": ConsultEvent, "description": "서버 전송 이벤트. data 한 줄이 ConsultEvent 하나다."}},
)
def consult(body: ConsultIn, request: Request, settings: Settings = Depends(get_settings)) -> StreamingResponse:
    region_id = known_region(body.region_id)
    who = client_hash(request, settings)

    def stream() -> Iterator[str]:
        events = service.consult(
            SessionLocal,
            settings,
            who,
            region_id,
            body.conditions.to_engine(),
            body.message,
            body.intent,
            [t.model_dump() for t in body.history],
        )
        for event in events:
            yield f"data: {json.dumps(event, ensure_ascii=False, default=str)}\n\n"

    return StreamingResponse(
        stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    )


@app.get("/api/method", dependencies=[Depends(dataset)])
def get_method(session: Session = Depends(get_session)) -> Method:
    return Method(
        costs=method.cost_items(),
        range_percent=round(method.COST["range_pct"] * 100),
        factors=method.factors(),
        weighting=method.weighting(),
        sources=repository.list_sources(session),
        data_loaded_at=repository.latest_load(session).loaded_at,
        limits=method.LIMITS,
    )


@app.get("/api/ops")
def ops(session: Session = Depends(get_session), settings: Settings = Depends(get_settings)) -> Ops:
    return Ops(**repository.ops_summary(session, settings.daily_budget_usd))
