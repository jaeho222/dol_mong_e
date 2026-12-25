import shutil

import pandas as pd
import pytest
from sqlalchemy import func, select

from app import repository
from app.engine import data
from app.engine.data import SEED_DIR
from app.models import DatasetLoad, RegionMetric
from app.seed import BadData, seed


@pytest.fixture
def folder(tmp_path):
    shutil.copytree(SEED_DIR, tmp_path / "seed")
    return tmp_path / "seed"


@pytest.fixture
def restore(session):
    yield
    session.rollback()
    seed(session, force=True)
    repository.ensure_dataset(session)


def test_loading_twice_changes_nothing(session):
    loads = session.scalar(select(func.count(DatasetLoad.id)))
    assert seed(session) is None
    assert session.scalar(select(func.count(DatasetLoad.id))) == loads


def test_frames_from_db_equal_csv(session):
    """DB를 거쳐도 값, 자료형, 줄 순서가 CSV와 같다."""
    for name, model in repository.DATA_MODELS.items():
        pd.testing.assert_frame_equal(repository.read_frame(session, model), pd.read_csv(SEED_DIR / f"{name}.csv"))


def test_changed_data_reaches_engine_without_restart(session, folder, restore):
    path = folder / "region_metrics.csv"
    df = pd.read_csv(path)
    df.loc[df.region_id == "aewol", "bus_stops"] = 999
    df.to_csv(path, index=False)
    assert seed(session, folder)["region_metrics"] == 14
    repository.ensure_dataset(session)
    assert data.get_region("aewol")["bus_stops"] == 999


def test_bad_data_keeps_the_old(session, folder, restore):
    path = folder / "region_places.csv"
    df = pd.read_csv(path)
    df.loc[0, "region_id"] = "atlantis"
    df.to_csv(path, index=False)
    with pytest.raises(BadData, match="atlantis"):
        seed(session, folder)
    session.rollback()
    assert session.scalar(select(func.count()).select_from(RegionMetric)) == 14


def test_missing_column_is_rejected(session, folder, restore):
    path = folder / "festival.csv"
    pd.read_csv(path).drop(columns="end_md").to_csv(path, index=False)
    with pytest.raises(BadData, match="end_md"):
        seed(session, folder)
