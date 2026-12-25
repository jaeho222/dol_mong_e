# 돌몽이

제주 14개 생활권을 비용과 생활환경으로 비교하고 돌몽이가 상담하는 서비스. FastAPI + PostgreSQL + Next.js.

- 전체 실행: `docker compose up --build` → http://localhost:3000
- 백엔드 검사(`backend/`): `ruff check . && ruff format --check . && pytest -q && python -m evals.agent && python -m evals.ranking`. 테스트에는 `dolmong_test` DB가 필요하다.
- 프론트 검사(`frontend/`): `npm run lint && npm run typecheck && npm test && npm run build`. 화면 테스트는 앱을 띄운 뒤 `npm run e2e`.

## 규칙
- API 스키마를 바꾸면 `PYTHONPATH=. python scripts/export_openapi.py > ../frontend/openapi.json` 뒤에 `npm run gen:api`.
- 표를 바꾸면 `alembic revision --autogenerate`로 마이그레이션을 만든다. 데이터 표의 열 이름은 `seed/*.csv`와 같아야 한다.
- LLM 호출은 `agent/llm.py`의 `Claude.stream`만 쓴다. 비용 기록과 상한이 여기에 걸려 있다.
- 모델이 쓴 글은 `agent/grounding.py`를 지난 줄만 내보낸다. 도구에 새 숫자 필드를 넣으면 `KEY_UNITS`에 단위를 적는다.
- `engine/`은 DB와 LLM을 모른다. `engine/data.py`에 올라온 표만 읽는다.
- 계산식이나 문구를 바꿔 `tests/test_parity.py`가 실패하면, 일부러 바꾼 것만 `tests/parity.py`의 `CORRECTED`에 이유와 함께 적는다. `golden/`은 고치지 않는다.
- `evals/baseline.json`은 품질이 좋아졌을 때만 갱신한다. 실제 모델 결과(`evals/results/`)를 손으로 만들지 않는다.
- 제주어 규칙은 `consult/jeju.py`와 `frontend/lib/jeju.ts`를 함께 고치고 `scripts/jeju_cases.py`로 정답을 다시 만든다. 돌몽이가 하는 말에만 쓴다.
- 화면은 공모전 디자인(색, 글꼴, 캐릭터, 흐름, 말투)을 지킨다. 새로 디자인하지 않는다. 짙은 단추는 '동네 찾기'와 대화 상자의 확인에만 쓴다. AI 그림(`public/scene`)은 계절 풍경과 하루 시간대에만 쓰고, 동네 사진을 대신하거나 장소 이름 옆에 붙이지 않는다. 고칠 때는 docs/visibility.md의 기준을 따르고, 달라진 CSS는 `globals.css` 맨 아래 '2.0에서 더한 것'에 이유와 함께 적는다.
