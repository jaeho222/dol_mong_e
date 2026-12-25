"""seed/*.csv를 PostgreSQL에 적재한다. 몇 번을 돌려도 결과가 같다.

내용이 그대로면 아무것도 하지 않고, 달라졌으면 한 트랜잭션 안에서 통째로 바꾼다.
중간에 실패하면 예전 데이터가 그대로 남는다. 실행: python -m app.seed
"""

import hashlib
import sys
from pathlib import Path

import pandas as pd
from sqlalchemy import Integer, delete, insert
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.engine.data import SEED_DIR
from app.models import DatasetLoad, DataSource
from app.repository import DATA_MODELS, latest_load

REGION_COUNT = 14
MODELS = DATA_MODELS | {"data_sources": DataSource}


class BadData(ValueError):
    """적재하면 안 되는 데이터."""


def fingerprint(folder: Path) -> str:
    digest = hashlib.sha256()
    for name in sorted(MODELS):
        digest.update(name.encode() + b"\0" + (folder / f"{name}.csv").read_bytes())
    return digest.hexdigest()


def read_rows(folder: Path, name: str, model) -> list[dict]:
    df = pd.read_csv(folder / f"{name}.csv")
    columns = [c for c in model.__table__.columns if c.name != "position"]
    if missing := {c.name for c in columns} ^ set(df.columns):
        raise BadData(f"{name}.csv의 열이 표와 달라요: {sorted(missing)}")
    if empty := [c.name for c in columns if not c.nullable and df[c.name].isna().any()]:
        raise BadData(f"{name}.csv에 비어 있으면 안 되는 값이 비었어요: {empty}")
    whole = {c.name for c in columns if isinstance(c.type, Integer)}
    rows = []
    for position, record in enumerate(df.to_dict("records")):
        clean = {k: None if pd.isna(v) else int(v) if k in whole else v for k, v in record.items()}
        rows.append({"position": position, **clean})
    return rows


def seed(session: Session, folder: Path = SEED_DIR, force: bool = False) -> dict[str, int] | None:
    """바뀐 것이 없으면 None, 적재했으면 표별 줄 수를 돌려준다."""
    version = fingerprint(folder)
    last = latest_load(session)
    if not force and last and last.version == version:
        return None

    tables = {name: read_rows(folder, name, model) for name, model in MODELS.items()}
    regions = {r["region_id"] for r in tables["region_metrics"]}
    if len(regions) != REGION_COUNT:
        raise BadData(f"생활권이 {REGION_COUNT}곳이어야 하는데 {len(regions)}곳이에요")
    for name, rows in tables.items():
        if unknown := {r["region_id"] for r in rows if "region_id" in r} - regions:
            raise BadData(f"{name}.csv에 모르는 생활권이 있어요: {sorted(unknown)}")

    for model in reversed(MODELS.values()):
        session.execute(delete(model))
    for name, model in MODELS.items():
        session.execute(insert(model), tables[name])
    counts = {name: len(rows) for name, rows in tables.items()}
    session.add(DatasetLoad(version=version, row_counts=counts))
    session.commit()
    return counts


def main() -> None:
    with SessionLocal() as session:
        try:
            counts = seed(session)
        except BadData as error:
            sys.exit(f"적재하지 않았어요. {error}")
    print("이미 최신 데이터예요." if counts is None else f"적재했어요: {counts}")


if __name__ == "__main__":
    main()
