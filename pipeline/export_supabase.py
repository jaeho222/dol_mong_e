"""Supabase(refined.region_metrics, refined.care_points_mat)에서 앱용 CSV를 내보낸다.

사용: python pipeline/export_supabase.py
필요: .env 의 SUPABASE_DB_URL (Supabase 대시보드 → Connect → Session pooler 연결 문자열), `pip install psycopg[binary]`

앱은 Supabase에 붙지 않는다. 이 스크립트가 만든 CSV를 backend/seed에 두고 python -m app.seed로 PostgreSQL에 적재한다.
"""
import csv
import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "backend" / "seed"

QUERIES = {
    "region_metrics.csv": """
        select * from refined.region_metrics
        order by array_position(array['jeju_new','jeju_old','aewol','hallim','hangyeong','jocheon','gujwa',
                                      'seongsan','pyoseon','namwon','seogwipo_dong','jungmun','andeok','daejeong'], region_id)""",
    "care_points.csv": "select id, kind, name, lat, lon, region_id, detail, source_id, base_date from refined.care_points_mat order by id",
    "weather_month.csv": "select station, month, days, laundry_share, windy_share, humid_avg, wind_max_avg from refined.weather_month order by station, month",
    "gyul_month.csv": "select variety, month, share, total_qty from refined.gyul_month order by variety, month",
    # 내보낸 뒤 중복·비축제 행사는 손으로 정리 (26_more_indices.sql 끝 주석)
    # 오일장 개장일(extra)과 대정·고성 시장 매핑은 985 주소가 동네로 안 잡혀 csv에서 손으로 보탰다
    "region_places.csv": "select region_id, kind, name, rating, reviews, null as extra, url from refined.region_places_url where region_id is not null order by region_id, kind",
    "festival.csv": "select name, start_md, end_md, days, region_id from refined.festival where region_id is not null order by region_id, start_md",
}


def main():
    load_dotenv(ROOT / ".env")
    url = os.environ.get("SUPABASE_DB_URL")
    if not url:
        raise SystemExit("SUPABASE_DB_URL 이 .env 에 없습니다")
    import psycopg

    OUT.mkdir(parents=True, exist_ok=True)
    with psycopg.connect(url) as conn:
        for name, sql in QUERIES.items():
            with conn.cursor() as cur:
                cur.execute(sql)
                cols = [d.name for d in cur.description]
                rows = cur.fetchall()
            with open(OUT / name, "w", newline="", encoding="utf-8") as f:
                w = csv.writer(f)
                w.writerow(cols)
                w.writerows(rows)
            print(f"→ {OUT / name} ({len(rows)} rows)")


if __name__ == "__main__":
    main()
