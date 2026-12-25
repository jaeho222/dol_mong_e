// 상담 답을 받아 화면 상태로 바꾼다. 서버가 보내는 이벤트는 backend/app/schemas.py의 ConsultEvent.
import type { ConsultDone, ConsultEvent, ConsultStep, Proposal } from "./api";

export type Answer = {
  steps: ConsultStep[];
  lines: string[];
  proposal: Proposal | null;
  done: ConsultDone | null;
  error: string | null;
};
export const EMPTY: Answer = { steps: [], lines: [], proposal: null, done: null, error: null };

export function apply(a: Answer, e: ConsultEvent): Answer {
  switch (e.type) {
    case "step": {
      const at = a.steps.findIndex((s) => s.id === e.id);
      return { ...a, steps: at < 0 ? [...a.steps, e] : a.steps.with(at, e) };
    }
    case "line":
      return { ...a, lines: [...a.lines, e.text] };
    case "reset":
      return { ...a, lines: [] };
    case "restart":
      return EMPTY;
    case "proposal":
      return { ...a, proposal: e.proposal };
    case "done":
      return { ...a, lines: e.answer.split("\n"), done: e };
    case "error":
      return { ...a, error: e.detail };
  }
}

/** 서버 전송 이벤트를 하나씩 꺼낸다. 조각이 이벤트 중간에서 끊겨 와도 이어 붙인다. */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ConsultEvent> {
  const decoder = new TextDecoder();
  const reader = body.getReader();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const events = buffer.split("\n\n");
    buffer = events.pop()!;
    for (const event of events) {
      const data = event.split("\n").find((l) => l.startsWith("data: "));
      if (data) yield JSON.parse(data.slice(6)) as ConsultEvent;
    }
    if (done) return;
  }
}

export type Piece = { text: string; bold?: boolean; href?: string };

/** 답에 쓰는 표시는 **굵게**와 [이름](주소) 둘뿐이다. HTML은 만들지 않는다. */
export function pieces(line: string): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  for (const m of line.matchAll(/\*\*(.+?)\*\*|\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g)) {
    if (m.index > at) out.push({ text: line.slice(at, m.index) });
    out.push(m[1] ? { text: m[1], bold: true } : { text: m[2], href: m[3] });
    at = m.index + m[0].length;
  }
  if (at < line.length) out.push({ text: line.slice(at) });
  return out;
}
