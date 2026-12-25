"""정해 둔 응답을 차례로 흘려보내는 가짜 Claude. 실제 SDK의 messages.stream과 같은 모양이다."""

from contextlib import contextmanager
from types import SimpleNamespace as NS


def tool(id_, name, **args):
    return NS(type="tool_use", id=id_, name=name, input=args)


def reply(text="", *calls, stop=None):
    content = ([NS(type="text", text=text)] if text else []) + list(calls)
    usage = NS(input_tokens=1000, output_tokens=100, cache_creation_input_tokens=0, cache_read_input_tokens=5000)
    return NS(content=content, stop_reason=stop or ("tool_use" if calls else "end_turn"), usage=usage)


class FakeAnthropic:
    def __init__(self, *script):
        self.script, self.requests, self.messages = list(script), [], self

    @contextmanager
    def stream(self, **request):
        self.requests.append(request | {"messages": list(request["messages"])})
        step = self.script.pop(0)
        if isinstance(step, Exception):
            raise step
        text = "".join(b.text for b in step.content if b.type == "text")
        yield NS(text_stream=(text[i : i + 7] for i in range(0, len(text), 7)), get_final_message=lambda: step)
