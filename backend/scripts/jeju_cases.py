"""화면(TypeScript)의 제주어 변환이 서버와 같은지 볼 문장과 정답을 만든다.

실행: python scripts/jeju_cases.py > ../frontend/tests/jeju-cases.json
"""

import json

from app.consult.jeju import RULES, jeju

SENTENCES = """주요 관광지예요. 많아요
좋겠네요! 필요해요?
19만 원 저렴해요(301만 원 vs 320만 원). 제주시(원도심) 주요(대표) 곳
애월읍은 조건에 맞는 동네 14곳 중 <b>1위</b>예요.
가장 좋은 점은 교통이에요. 정류장이 많아요.
안녕하세요! 돌몽이가 귤을 갖고 오고 있어요.
볼게요. 드릴게요. 드릴까요? 보세요. 주세요. 하세요. 앉으세요.
가까워요. 돼요. 달라요. 괜찮아요. 몰라요. 커요.
있습니다. 합니다. 갑니다. 있습니까? 갑니까?
링크는 [서양국수](https://example.com/요) 그대로예요.
제주시(원도심)예요 그리고 바다가 보여요~""".split("\n")

if __name__ == "__main__":
    words = json.loads(RULES.read_text("utf-8"))["words"]
    print(json.dumps({"words": words, "cases": [[s, jeju(s)] for s in SENTENCES]}, ensure_ascii=False, indent=1))
