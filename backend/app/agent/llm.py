"""Claude 호출은 모두 여기를 지난다. 재시도, 하루 예산, 토큰·비용·지연 기록을 한 곳에서 처리한다."""

import time
from collections.abc import Callable, Generator
from dataclasses import dataclass

# 모델별 100만 토큰당 (입력, 출력) 달러. 모르는 모델은 상한이 뚫리지 않도록 비싼 값으로 계산한다.
PRICES = {"claude-haiku-5-5": (0.10, 0.50)}
FALLBACK_PRICE = (10.00, 50.00)
LONG_PROMPT_TOKENS = 100_000  # Haiku 5.5는 캐시를 포함한 입력이 이보다 길면 모든 단가가 5배다
CACHE_WRITE, CACHE_READ = 1.25, 0.10


class BudgetExceeded(RuntimeError):
    """오늘 쓸 수 있는 LLM 예산을 다 썼다."""


def cost_usd(model: str, fresh: int, cache_write: int, cache_read: int, output: int) -> float:
    price_in, price_out = PRICES.get(model, FALLBACK_PRICE)
    if model == "claude-haiku-5-5" and fresh + cache_write + cache_read > LONG_PROMPT_TOKENS:
        price_in, price_out = price_in * 5, price_out * 5
    tokens_in = fresh + cache_write * CACHE_WRITE + cache_read * CACHE_READ
    return (tokens_in * price_in + output * price_out) / 1_000_000


@dataclass
class Claude:
    client: object
    model: str
    max_tokens: int
    before: Callable[[], None] = lambda: None  # 호출 직전. 예산을 넘었으면 BudgetExceeded를 던진다
    after: Callable[[dict], None] = lambda record: None  # 호출 직후 기록

    @classmethod
    def connect(cls, api_key: str, model: str, max_tokens: int, timeout: float, **hooks) -> "Claude":
        from anthropic import Anthropic

        # 연결 오류, 429, 5xx는 SDK가 간격을 늘려 가며 두 번 더 시도한다.
        return cls(Anthropic(api_key=api_key, timeout=timeout, max_retries=2), model, max_tokens, **hooks)

    def stream(self, stage: str, **request) -> Generator[str]:
        """글 조각을 차례로 내보내고, 다 받으면 완성된 메시지를 돌려준다."""
        self.before()
        record = {"stage": stage, "model": self.model, "error": None}
        started = time.monotonic()
        message = None
        try:
            with self.client.messages.stream(model=self.model, max_tokens=self.max_tokens, **request) as stream:
                yield from stream.text_stream
                message = stream.get_final_message()
            if message.stop_reason == "max_tokens":
                record["error"] = "Truncated"
            return message
        except GeneratorExit:
            record["error"] = "ClientDisconnected"
            raise
        except Exception as error:
            record["error"] = type(error).__name__
            raise
        finally:
            usage = getattr(message, "usage", None)
            fresh, write, read, output = (
                getattr(usage, name, None) or 0
                for name in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens")
            )
            self.after(
                record
                | {
                    "input_tokens": fresh,
                    "cache_write_tokens": write,
                    "cache_read_tokens": read,
                    "output_tokens": output,
                    "cost_usd": cost_usd(self.model, fresh, write, read, output),
                    "latency_ms": round((time.monotonic() - started) * 1000),
                }
            )
