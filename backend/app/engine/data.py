"""계산 엔진이 보는 데이터. 엔진은 DB를 모르고, 여기 올라온 표(DataFrame)만 읽는다.

표의 원본은 PostgreSQL이고 app/repository.py가 읽어 install()로 올린다.
평가 스크립트처럼 DB 없이 돌릴 때는 seed/*.csv를 그대로 읽는다(from_csv).
"""

from dataclasses import dataclass
from pathlib import Path

import pandas as pd

SEED_DIR = Path(__file__).resolve().parents[2] / "seed"

# 엔진이 쓰는 표. 이름은 seed/*.csv와 같다.
TABLES = (
    "region_metrics",
    "region_places",
    "consult_places",
    "consult_counts",
    "attractions",
    "lodging",
    "lodging_summary",
    "festival",
    "gyul_month",
    "weather_month",
)


@dataclass(frozen=True)
class Dataset:
    version: str
    frames: dict[str, pd.DataFrame]

    @classmethod
    def from_csv(cls, folder: Path = SEED_DIR) -> "Dataset":
        return cls("csv", {name: pd.read_csv(folder / f"{name}.csv") for name in TABLES})


_current: Dataset | None = None
_regions: pd.DataFrame | None = None


def install(dataset: Dataset) -> None:
    """새 데이터로 바꾼다. 표를 고쳐 쓰지 않고 통째로 갈아 끼운다."""
    global _current, _regions
    df = dataset.frames["region_metrics"]
    df = df.assign(aliases=df["aliases"].fillna(""))
    _regions = df.set_index("region_id", drop=False)
    _current = dataset


def version() -> str | None:
    return _current.version if _current else None


def frame(name: str) -> pd.DataFrame:
    if _current is None:
        raise RuntimeError("데이터가 아직 올라오지 않았어요. python -m app.seed를 먼저 실행하세요.")
    return _current.frames[name]


def load_regions() -> pd.DataFrame:
    if _regions is None:
        raise RuntimeError("데이터가 아직 올라오지 않았어요. python -m app.seed를 먼저 실행하세요.")
    return _regions


def get_region(region_id: str) -> dict:
    df = load_regions()
    if region_id not in df.index:
        raise KeyError(f"알 수 없는 지역: {region_id}")
    return df.loc[region_id].to_dict()


def find_region_ids(text: str) -> list[str]:
    """자유 텍스트에서 지역명/별칭을 찾아 region_id 목록으로 반환."""
    found = []
    for rid, row in load_regions().iterrows():
        names = [row["name"]] + [a for a in str(row["aliases"]).split("|") if a]
        if any(n and n in text for n in names):
            found.append(rid)
    return found
