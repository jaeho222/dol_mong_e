"""API가 주고받는 모양. 프론트 타입은 여기서 나온 openapi.json으로 만든다."""

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Factor = Literal["비용", "교통", "생활편의", "의료", "조용함", "자연", "날씨", "맛집", "밤길안심"]


class ConditionsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    start_date: date | None = None
    days: int = Field(30, ge=7, le=365)
    people: int = Field(1, ge=1, le=6)
    car: bool | None = None
    budget_total: int | None = Field(None, gt=0, le=100_000)
    with_kids: bool = False
    remote_work: bool = False
    with_pet: bool = False
    prefer_quiet: bool = False
    priorities: list[Factor] = Field([], max_length=3)

    def to_engine(self) -> dict:
        return self.model_dump(mode="json")


class ConditionsOut(BaseModel):
    start_date: date
    days: int
    people: int
    car: bool | None
    budget_total: int | None
    with_kids: bool
    remote_work: bool
    with_pet: bool
    prefer_quiet: bool
    priorities: list[Factor]


class Evidence(BaseModel):
    how: str
    data: str
    reason: str | None = None


class EvidenceSet(BaseModel):
    living: dict[str, Evidence]
    cost: dict[str, Evidence]
    weights: dict[str, float]


class CostAlternative(BaseModel):
    tier: str
    lodging: int


class Cost(BaseModel):
    tier: str
    total: int
    range: tuple[int, int]
    per_month: int
    breakdown: dict[str, int]
    alternatives: list[CostAlternative]
    assumptions: list[str]


class RegionIndex(BaseModel):
    value: str
    text: str
    tone: Literal["good", "warn", "info"]
    source: str


class RegionResult(BaseModel):
    region_id: str
    name: str
    zone: str
    lat: float
    lon: float
    score: int
    cost_score: float
    living_scores: dict[str, float]
    indices: dict[str, RegionIndex]
    evidence: EvidenceSet
    cost: Cost
    badges: list[str]
    warnings: list[str]


class OverBudget(BaseModel):
    region_id: str
    name: str
    total: int
    score: int
    over: int


class Report(BaseModel):
    conditions: ConditionsOut
    labels: dict[str, str]
    results: list[RegionResult]
    over_budget: list[OverBudget]


class Fix(BaseModel):
    label: str
    saved: int
    new_total: int
    how: str


class BudgetItem(OverBudget):
    fixes: list[Fix]


class BudgetRaise(BaseModel):
    plus: int
    count: int


class BudgetAlternatives(BaseModel):
    budget: int | None
    items: list[BudgetItem]
    in_budget: int = 0
    raises: list[BudgetRaise] = []


class RegionRequest(BaseModel):
    region_id: str
    conditions: ConditionsIn = ConditionsIn()


class DayStep(BaseModel):
    time: str
    title: str
    place: str
    why: str
    url: str | None


class Rehearsal(BaseModel):
    region_id: str
    region_name: str
    month: int
    weekday: list[DayStep]
    weekend: list[DayStep]
    notes: list[str]
    sources: list[str]


class SentenceIn(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]


class MentionedConditions(BaseModel):
    """문장에 나온 조건만 채워진다. 나머지는 null."""

    start_date: date | None = None
    days: int | None = None
    people: int | None = None
    car: bool | None = None
    budget_total: int | None = None
    with_kids: bool | None = None
    remote_work: bool | None = None
    with_pet: bool | None = None
    prefer_quiet: bool | None = None
    priorities: list[Factor] | None = None


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


Intent = Literal[
    "save",
    "car_cost",
    "priority_cost",
    "why",
    "cons",
    "compare",
    "one_on_one",
    "transit",
    "amenity",
    "medical",
    "lodging",
    "food",
    "gyul",
    "hotplace",
    "beginner",
    "kids",
    "activity",
    "season",
    "safety",
    "contact",
]


class ConsultIn(RegionRequest):
    message: str = Field("", max_length=800)
    intent: Intent | None = None
    history: list[Turn] = Field([], max_length=20)


class QuickReply(BaseModel):
    id: str
    label: str
    icon: str | None


class Proposal(BaseModel):
    conditions: MentionedConditions
    select_region_id: str | None
    reason: str


class CheckOut(BaseModel):
    claims_checked: int
    claims_rejected: int
    lines_dropped: int
    rewrites: int


class ConsultStep(BaseModel):
    type: Literal["step"]
    id: str
    tool: str
    label: str
    state: Literal["running", "done", "failed"]
    found: list[str]
    sources: list[str]


class ConsultLine(BaseModel):
    type: Literal["line"]
    text: str


class ConsultReset(BaseModel):
    """reset은 지금까지 쓴 글만, restart는 과정과 제안까지 지우고 다시 받는다."""

    type: Literal["reset", "restart"]


class ConsultProposal(BaseModel):
    type: Literal["proposal"]
    proposal: Proposal


class ConsultDone(BaseModel):
    type: Literal["done"]
    mode: Literal["agent", "rule", "greeting"]
    answer: str
    sources: list[str]
    icon: str | None
    quick_replies: list[QuickReply]
    region_id: str
    fallback: Literal["rate_limited", "budget", "no_answer", "agent_error"] | None = None
    check: CheckOut | None = None


class ConsultError(BaseModel):
    type: Literal["error"]
    detail: str


ConsultEvent = Annotated[
    ConsultStep | ConsultLine | ConsultReset | ConsultProposal | ConsultDone | ConsultError,
    Field(discriminator="type"),
]


class Region(BaseModel):
    region_id: str
    name: str
    city: str
    zone: str
    lat: float
    lon: float


class Health(BaseModel):
    status: Literal["ok"]
    agent: bool
    data_version: str


class CostItem(BaseModel):
    name: str
    formula: str
    values: list[tuple[str, str]]
    basis: str
    state: Literal["가정", "표본", "실거래"]


class FactorPart(BaseModel):
    label: str
    weight: float
    source: str


class FactorOut(BaseModel):
    key: str
    label: str
    parts: list[FactorPart]
    note: str | None


class SourceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    hub_no: int | None
    name: str
    kind: str
    period: str | None
    rows: int | None
    used_for: str | None


class Method(BaseModel):
    costs: list[CostItem]
    range_percent: int
    factors: list[FactorOut]
    weighting: list[str]
    sources: list[SourceOut]
    data_loaded_at: datetime
    limits: list[str]


class FallbackCount(BaseModel):
    reason: str
    count: int


class StageCost(BaseModel):
    stage: str
    calls: int
    input_tokens: int
    output_tokens: int
    cost_usd: float
    median_latency_ms: float
    errors: int


class Ops(BaseModel):
    consults: int
    agent_consults: int
    fallbacks: int
    claims_checked: int
    claims_rejected: int
    lines_dropped: int
    rewrites: int
    fallback_reasons: list[FallbackCount]
    stages: list[StageCost]
    spent_today_usd: float
    daily_budget_usd: float
    data_version: str | None
    data_loaded_at: datetime | None
