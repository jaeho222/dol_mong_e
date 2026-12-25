"""답에 나온 숫자, 전화번호, 링크가 도구 결과에 실제로 있는지 코드로 검사한다.

모델에게 "숫자를 지어내지 말라"고 부탁하는 것만으로는 부족해서, 화면에 내보내기 전에 한 줄씩 대조한다.
- 단위까지 맞아야 한다. 병원이 24곳일 때 "버스로 24분"은 근거가 없는 숫자다.
- 한 동네만 말하는 줄에 다른 동네의 숫자가 나오면 잡는다.
- 하지 못하는 것: "두 곳"처럼 한글로 쓴 수, 크고 작음의 방향, 숫자 없는 문장의 사실 여부.
"""

import re
from collections.abc import Iterable
from dataclasses import dataclass, field

from app.engine.data import find_region_ids, load_regions

# 숫자 뒤에 붙는 말 → (종류, 곱할 값). 긴 말부터 맞춰 본다.
UNITS: list[tuple[str, str, float]] = [
    (r"만\s*원", "money", 1),
    (r"천\s*원", "money", 0.1),
    (r"원", "money", 0.0001),
    (r"만(?![가-힣])", "money", 1),
    (r"%p?|퍼센트", "percent", 1),
    (r"km|킬로미터|킬로", "km", 1),
    (r"개월|달(?!러)", "day", 30),
    (r"주(?:일)?(?=\s|[.,!?)]|$|간|만|동안|살|면|이|로|정도)", "day", 7),
    (r"분(?!기|야|식)", "minute", 1),
    (r"시간", "hour", 1),
    (r"시(?!장|내|즌|설|세|기|작)", "clock", 1),
    (r"℃|°C|도(?=[^가-힣]|씨|$|예|이|로|까|쯤|정)", "temperature", 1),
    (r"월", "month", 1),
    (r"일", "day", 1),
    (r"년", "year", 1),
    (r"위", "rank", 1),
    (r"점", "score", 1),
    (r"배", "ratio", 1),
    (r"명|인(?=\s|[^가-힣]|$)", "people", 1),
    (r"곳|개|건|대|군데|농가|채|종", "count", 1),
    (r"Brix|브릭스", "brix", 1),
]
_UNIT = re.compile(r"\s*(?:" + "|".join(f"(?P<u{i}>{p})" for i, (p, _, _) in enumerate(UNITS)) + ")")
_NUMBER = re.compile(r"(?<![\d.])\d[\d,]*(?:\.\d+)?")
_CLOCK = re.compile(r"(?<!\d)(\d{1,2}):(\d{2})(?!\d)")
_DATE = re.compile(r"(20\d{2})-(\d{2})(?:-(\d{2}))?")
_PHONE = re.compile(r"(?<!\d)0\d{1,2}-\d{3,4}-\d{4}(?!\d)")
_LINK = re.compile(r"\[([^\]]+)\]\((https?://[^)\s]+)\)")
_URL = re.compile(r"https?://[^\s)]+")
_JOINED = re.compile(r"\s*[·~,/-]\s*(?=\d)")  # "7·8월", "150~200만 원"은 앞 숫자도 뒤 숫자의 단위를 따른다
_LIST_MARK = re.compile(r"^\s*\d+[.)]\s")
_ROUGHLY = re.compile(r"(약|대략|거의)\s*$")
_ROUGHLY_AFTER = re.compile(r"^\s*(정도|쯤|안팎|남짓|가량|내외)")
# 숫자가 이름의 일부인 말. 값이 아니므로 검사하지 않는다.
_NAMES = re.compile(r"5[·.]?16도로|1100도로|1\s*대\s*1|120\s*만덕콜센터|국번 없이 120|119|112(?=\s*(신고|\(|,|\)|$))")

# JSON 키 → 단위. 여기 없는 키의 숫자는 단위 없이 값만 대조한다.
KEY_UNITS = {
    "money": {"total", "range", "per_month", "lodging", "over", "saved", "new_total", "budget_total", "budget"}
    | {"base_stay_month", "difference_from_now", "now_total", "total_minus_first"},
    "score": {"score"},
    "day": {"days"},
    "people": {"people"},
    "rank": {"rank_of_14", "rank"},
    "minute": {"er_drive_min"},
    "temperature": {"jan_temp"},
    "hour": {"sunshine_jan"},
    "month": {"month"},
    "brix": {"gyul_brix"},
    "ratio": {"rent_index", "rentcar_index", "cctv_idx", "police_call_idx"},
    "percent": {"crowd_index", "nopo_ratio", "new_biz_rate"},
}
_UNIT_OF_KEY = {key: unit for unit, keys in KEY_UNITS.items() for key in keys}
_COUNT_KEY = re.compile(r"(_cnt|_stops|_routes|_places|_samples|_zones|_cams|_farms|_stays|_ap|_top)$")
_MONEY_GROUPS = {"breakdown"}
_SCORE_GROUPS = {"living_scores"}
_RATIO_GROUPS = {"weights"}
ROUGH_TOLERANCE = 0.03


@dataclass(frozen=True)
class Number:
    value: float
    unit: str | None
    text: str
    decimals: int = 0
    scale: float = 1.0
    rough: bool = False


@dataclass(frozen=True)
class Fact:
    value: float
    unit: str | None  # None이면 단위를 모르는 값
    region: str | None = None


@dataclass
class Verdict:
    checked: int = 0
    problems: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.problems


def numbers(text: str) -> list[Number]:
    """글에서 숫자와 단위를 뽑는다."""
    out = []

    def take_date(m: re.Match) -> str:
        parts = zip(("year", "month", "day"), m.groups(), strict=True)
        out.extend(Number(float(v), unit, m.group(0)) for unit, v in parts if v)
        return " "

    def take_clock(m: re.Match) -> str:
        out.append(Number(int(m.group(1)) + int(m.group(2)) / 60, "clock", m.group(0), decimals=2))
        return " "

    text = _URL.sub(" ", _PHONE.sub(" ", _LIST_MARK.sub("", text)))
    text = _NAMES.sub(" ", text)
    text = _CLOCK.sub(take_clock, _DATE.sub(take_date, text)).replace("*", "")

    def unit_after(end: int) -> tuple[str | None, float, int]:
        if found := _UNIT.match(text, end):
            _, unit, scale = UNITS[int(found.lastgroup[1:])]
            return unit, scale, found.end()
        if (joined := _JOINED.match(text, end)) and (following := _NUMBER.match(text, joined.end())):
            unit, scale, _ = unit_after(following.end())
            return unit, scale, end
        return None, 1.0, end

    for m in _NUMBER.finditer(text):
        raw = m.group(0).rstrip(",").replace(",", "")
        unit, scale, end = unit_after(m.end())
        rough = bool(_ROUGHLY.search(text[: m.start()]) or _ROUGHLY_AFTER.match(text[end:]))
        decimals = len(raw.split(".")[1]) if "." in raw else 0
        out.append(Number(float(raw) * scale, unit, text[m.start() : end].strip(), decimals, scale, rough))
    return out


def _close(number: Number, fact: float) -> bool:
    """답에 적은 자릿수까지 반올림하면 같은 값인지. '약'을 붙였으면 3%까지 봐준다."""
    if abs(number.value - fact) <= 0.5 * 10**-number.decimals * number.scale + 1e-9:
        return True
    return number.rough and fact != 0 and abs(number.value - fact) / abs(fact) <= ROUGH_TOLERANCE


class FactBook:
    """이번 질문에서 모델이 본 사실. 도구 결과가 나올 때마다 쌓는다."""

    def __init__(self) -> None:
        self.facts: set[Fact] = set()
        self.phones: set[str] = set()
        self.links: set[tuple[str, str]] = set()
        # 어느 답에서나 쓸 수 있는 숫자: 생활권 수와 점수 만점
        self.facts |= {Fact(len(load_regions()), "count"), Fact(100, "score"), Fact(1, "score"), Fact(5, "score")}

    def _add(self, value: float, unit: str | None, region: str | None) -> None:
        self.facts.add(Fact(float(value), unit, region))

    def add_text(self, text: str, region: str | None = None) -> None:
        for line in text.split("\n"):
            named = find_region_ids(line)
            owner = named[0] if len(named) == 1 else None if named else region
            self.phones |= set(_PHONE.findall(line))
            self.links |= set(_LINK.findall(line))
            for n in numbers(_LINK.sub(" ", line)):
                self._add(n.value, n.unit, owner)

    def add(self, value, key: str = "", region: str | None = None, unit: str | None = None) -> None:
        """도구 결과(JSON)를 훑어 숫자마다 단위와 동네를 붙여 담는다."""
        if isinstance(value, dict):
            named = value.get("region_id") or value.get("region") or value.get("region_name") or value.get("name")
            found = [named] if named in load_regions().index else find_region_ids(str(named or ""))
            region = found[0] if len(found) == 1 else region
            group = (
                "money"
                if key in _MONEY_GROUPS
                else "score"
                if key in _SCORE_GROUPS
                else "ratio"
                if key in _RATIO_GROUPS
                else None
            )
            for k, v in value.items():
                self.add(v, k, region, group)
        elif isinstance(value, list | tuple):
            self._add(len(value), "count", region)
            for i, v in enumerate(value, 1):
                if isinstance(v, dict) and key in {"results", "regions"}:
                    self.add(v, key, region)
                    if key == "results" and v.get("region_id"):
                        self._add(i, "rank", v["region_id"])
                else:
                    self.add(v, key, region, unit)
        elif isinstance(value, str):
            self.add_text(value, region)
        elif isinstance(value, int | float) and not isinstance(value, bool) and value == value:
            unit = unit or _UNIT_OF_KEY.get(key) or ("count" if _COUNT_KEY.search(key) else None)
            self._add(value * 100 if unit == "percent" else value, unit, region)
            if unit == "percent":
                self._add(value, None, region)

    @staticmethod
    def _comparable(number: Number, fact: Fact) -> bool:
        """단위가 같아야 한다. 한쪽 단위를 모르면 값만 보되, 1이나 3처럼 흔한 수는 우연히 맞기 쉬워 인정하지 않는다."""
        if fact.unit == number.unit or number.unit is None:
            return True
        return fact.unit is None and (fact.value >= 10 or fact.value != int(fact.value))

    def _supports(self, number: Number, regions: list[str]) -> str | None:
        """근거가 있으면 None, 없으면 이유."""
        same = [f for f in self.facts if _close(number, f.value) and self._comparable(number, f)]
        if not same:
            return f"{number.text}: 도구 결과에 없는 숫자"
        if len(regions) == 1 and all(f.region not in (None, regions[0]) for f in same):
            return f"{number.text}: 다른 동네의 숫자"
        return None

    def check(self, line: str) -> Verdict:
        verdict = Verdict()
        body = line
        for label, url in _LINK.findall(line):
            verdict.checked += 1
            if (label, url) not in self.links:
                verdict.problems.append(f"{label}: 도구 결과에 없는 링크")
            body = body.replace(f"[{label}]({url})", " ")
        for url in _URL.findall(body):
            verdict.checked += 1
            verdict.problems.append(f"{url}: 도구 결과에 없는 링크")
        for phone in _PHONE.findall(body):
            verdict.checked += 1
            if phone not in self.phones:
                verdict.problems.append(f"{phone}: 도구 결과에 없는 전화번호")
        regions = find_region_ids(body)
        for number in numbers(body):
            verdict.checked += 1
            if problem := self._supports(number, regions):
                verdict.problems.append(problem)
        return verdict


def check_lines(lines: Iterable[str], book: FactBook) -> Verdict:
    total = Verdict()
    for line in lines:
        one = book.check(line)
        total.checked += one.checked
        total.problems += one.problems
    return total
