"""한국 날짜. 컨테이너 시계가 UTC여도 '다음 달'과 '올해'가 한국 기준이 되게 한다."""

from datetime import UTC, date, datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))


def today() -> date:
    return datetime.now(UTC).astimezone(KST).date()
