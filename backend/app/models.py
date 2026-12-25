"""표 정의. 데이터 표의 열 이름과 순서는 seed/*.csv와 같다.

position은 CSV의 줄 순서다. 점수가 같을 때의 순위와 상담 답의 목록 순서가 이 값으로 정해진다.
"""

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Float, ForeignKey, Index, Integer, Numeric, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    type_annotation_map = {float: Float(53), dict: JSONB, list: JSONB}


def region_fk() -> Mapped[str]:
    return mapped_column(ForeignKey("region_metrics.region_id"), index=True)


def row_id() -> Mapped[int]:
    return mapped_column(primary_key=True, autoincrement=False)


class DatasetLoad(Base):
    """언제 어떤 데이터를 올렸는지. API는 가장 최근 줄의 version을 보고 새로 읽을지 정한다."""

    __tablename__ = "dataset_loads"
    id: Mapped[int] = mapped_column(primary_key=True)
    version: Mapped[str] = mapped_column(String(64))
    row_counts: Mapped[dict]
    loaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class RegionMetric(Base):
    """비교 단위인 14개 생활권. 열의 뜻과 출처는 docs/DATA.md에 있다."""

    __tablename__ = "region_metrics"
    position: Mapped[int] = mapped_column(unique=True)
    region_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str]
    city: Mapped[str]
    zone: Mapped[str]
    aliases: Mapped[str]
    lat: Mapped[float]
    lon: Mapped[float]
    base_stay_month: Mapped[int] = mapped_column(CheckConstraint("base_stay_month > 0"))
    rent_index: Mapped[float] = mapped_column(CheckConstraint("rent_index > 0"))
    bus_stops: Mapped[int]
    bus_routes: Mapped[int]
    amenity_cnt: Mapped[int]
    hospital_cnt: Mapped[int]
    pediatric_cnt: Mapped[int]
    er_drive_min: Mapped[int]
    jan_temp: Mapped[float]
    sunshine_jan: Mapped[int]
    crowd_index: Mapped[float] = mapped_column(CheckConstraint("crowd_index between 0 and 1"))
    wifi_ap: Mapped[int]
    cowork_cnt: Mapped[int]
    inland_heating_risk: Mapped[int]
    odor_flag: Mapped[int]
    snow_road_flag: Mapped[int]
    is_dummy: Mapped[int]
    rentcar_stays: Mapped[int]
    rentcar_index: Mapped[float]
    oreum_cnt: Mapped[int]
    nopo_ratio: Mapped[float] = mapped_column(CheckConstraint("nopo_ratio between 0 and 1"))
    restaurant_cnt: Mapped[int]
    new_biz_rate: Mapped[float]
    pig_farms: Mapped[int]
    rent_samples: Mapped[int]
    weather_station: Mapped[str]
    noise_wecpnl: Mapped[float | None]
    noise_stations: Mapped[str | None]
    gyul_brix: Mapped[float | None]
    gyul_samples: Mapped[float | None]
    vet_cnt: Mapped[int]
    flood_zones: Mapped[int]
    flood_names: Mapped[str | None]
    snow_roads: Mapped[str | None]
    food_places: Mapped[int]
    food_rating: Mapped[float]
    food_top: Mapped[int]
    cctv_cams: Mapped[int]
    cctv_idx: Mapped[float]
    police_station: Mapped[str]
    police_call_idx: Mapped[float]
    camping_cnt: Mapped[int]
    beach_cnt: Mapped[int]
    beaches: Mapped[str | None]


class RegionPlace(Base):
    """동네별 카페, 식당, 오름, 도서관, 시장, 캠핑장."""

    __tablename__ = "region_places"
    position: Mapped[int] = row_id()
    region_id: Mapped[str] = region_fk()
    kind: Mapped[str]
    name: Mapped[str]
    rating: Mapped[float | None]
    reviews: Mapped[float | None]
    extra: Mapped[str | None]
    url: Mapped[str | None]


class ConsultPlace(Base):
    """상담에서 이름으로 알려 주는 병원, 응급실, 약국, 박물관, 놀이터, 레저 업체."""

    __tablename__ = "consult_places"
    position: Mapped[int] = row_id()
    region_id: Mapped[str] = region_fk()
    kind: Mapped[str]
    name: Mapped[str]
    sub: Mapped[str | None]
    addr: Mapped[str | None]
    extra: Mapped[str | None]


class ConsultCount(Base):
    __tablename__ = "consult_counts"
    position: Mapped[int] = row_id()
    region_id: Mapped[str] = region_fk()
    kind: Mapped[str]
    n: Mapped[int] = mapped_column(CheckConstraint("n >= 0"))


class Attraction(Base):
    __tablename__ = "attractions"
    position: Mapped[int] = row_id()
    region_id: Mapped[str] = region_fk()
    name: Mapped[str]
    type: Mapped[str | None]
    tickets: Mapped[float | None]
    child_share: Mapped[float | None]
    score: Mapped[float | None]
    reviews: Mapped[float | None]


class Lodging(Base):
    __tablename__ = "lodging"
    position: Mapped[int] = row_id()
    region_id: Mapped[str] = region_fk()
    name: Mapped[str]
    type: Mapped[str]
    bookings: Mapped[int]
    per_night: Mapped[int]


class LodgingSummary(Base):
    __tablename__ = "lodging_summary"
    position: Mapped[int] = row_id()
    region_id: Mapped[str] = region_fk()
    lodgings: Mapped[int]
    median_per_night: Mapped[int]


class Festival(Base):
    """날짜는 해마다 바뀌므로 월-일만 둔다."""

    __tablename__ = "festival"
    position: Mapped[int] = row_id()
    name: Mapped[str]
    start_md: Mapped[str] = mapped_column(String(5))
    end_md: Mapped[str] = mapped_column(String(5))
    days: Mapped[int]
    region_id: Mapped[str] = region_fk()


class GyulMonth(Base):
    __tablename__ = "gyul_month"
    position: Mapped[int] = row_id()
    variety: Mapped[str]
    month: Mapped[int] = mapped_column(CheckConstraint("month between 1 and 12"))
    share: Mapped[float] = mapped_column(CheckConstraint("share between 0 and 1"))
    total_qty: Mapped[int]


class WeatherMonth(Base):
    __tablename__ = "weather_month"
    position: Mapped[int] = row_id()
    station: Mapped[str]
    month: Mapped[int] = mapped_column(CheckConstraint("month between 1 and 12"))
    days: Mapped[int]
    laundry_share: Mapped[float] = mapped_column(CheckConstraint("laundry_share between 0 and 1"))
    windy_share: Mapped[float] = mapped_column(CheckConstraint("windy_share between 0 and 1"))
    humid_avg: Mapped[float]
    wind_max_avg: Mapped[float]


class DataSource(Base):
    """화면의 '데이터와 계산식'에 보여 주는 원천 데이터 목록."""

    __tablename__ = "data_sources"
    position: Mapped[int] = row_id()
    hub_no: Mapped[int | None]
    name: Mapped[str]
    kind: Mapped[str]
    period: Mapped[str | None]
    rows: Mapped[int | None]
    used_for: Mapped[str | None]


class ConsultRun(Base):
    """상담 한 번. 질문과 답의 글은 저장하지 않고, 믿을 만하게 답했는지 볼 숫자만 남긴다."""

    __tablename__ = "consult_runs"
    __table_args__ = (Index("ix_consult_runs_client_time", "client_hash", "created_at"),)
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    client_hash: Mapped[str] = mapped_column(String(64))
    region_id: Mapped[str] = mapped_column(String(32))
    mode: Mapped[str] = mapped_column(String(16))
    fallback: Mapped[str | None] = mapped_column(String(32))
    tools: Mapped[list] = mapped_column(default=list)
    claims_checked: Mapped[int] = mapped_column(default=0)
    claims_rejected: Mapped[int] = mapped_column(default=0)
    lines_dropped: Mapped[int] = mapped_column(default=0)
    rewrites: Mapped[int] = mapped_column(default=0)
    latency_ms: Mapped[int | None]


class LlmCall(Base):
    __tablename__ = "llm_calls"
    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("consult_runs.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    stage: Mapped[str] = mapped_column(String(32))
    model: Mapped[str] = mapped_column(String(64))
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cache_write_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cache_read_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cost_usd: Mapped[float] = mapped_column(Numeric(12, 6, asdecimal=False), default=0)
    latency_ms: Mapped[int]
    error: Mapped[str | None] = mapped_column(String(64))
