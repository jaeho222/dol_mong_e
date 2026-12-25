"use client";

import { useEffect, useRef, useState } from "react";
import type { Conditions, Factor, Proposal, RegionResult } from "@/lib/api";
import { FACTOR_LABEL, POSE } from "@/lib/config";
import { type Answer, apply, EMPTY, readEvents } from "@/lib/consult";
import { monthOf, period, summary, won } from "@/lib/text";
import Icon from "./Icon";
import { CONDITION_NAME } from "./LiveNote";
import Loader from "./Loader";
import Rich from "./Rich";

type Decision = "applied" | "dismissed";
type Reply = { id: number; from: "dolmong"; answer: Answer; base: Conditions; decision?: Decision };
type Message = { id: number; from: "user"; text: string } | { id: number; from: "note"; text: string } | Reply;

type Props = {
  region: RegionResult | null;
  agent: boolean;
  conditions: Conditions;
  open: boolean;
  nudge: boolean;
  names: Record<string, string>;
  onOpen: (open: boolean) => void;
  onDismissNudge: () => void;
  onApply: (p: Proposal) => void;
};

const FALLBACK: Record<string, string> = {
  rate_limited: "질문이 많아서 잠깐 기본 모드로 답했어요",
  budget: "오늘 쓸 AI 예산을 다 써서 기본 모드로 답했어요",
  no_answer: "AI가 쓴 답에 확인되지 않는 값이 있어서 기본 모드로 다시 답했어요",
  agent_error: "AI에 연결하지 못해서 기본 모드로 답했어요",
};

let nextId = 1;

export default function Consult({ region, agent, conditions, open, nudge, names, onOpen, onDismissNudge, onApply }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  // 다른 동네를 열거나 조건을 바꾸면 상담 기준도 바뀐다고 알려 준다. 제안을 적용한 직후에는 알리지 않는다.
  const [basis, setBasis] = useState({ region, conditions });
  const [quiet, setQuiet] = useState(false);
  if (region && (basis.region?.region_id !== region.region_id || basis.conditions !== conditions)) {
    const changed = basis.conditions !== conditions;
    setBasis({ region, conditions });
    setQuiet(false);
    if (messages.length && !quiet) {
      const note = changed
        ? `조건이 바뀌었어요 (${summary(conditions)}). 새 리포트 기준으로 답할게요`
        : `이제 ${region.name} 리포트 기준으로 답해요`;
      setMessages((m) => [...m, { id: -m.length - 1, from: "note", text: note }]);
    }
  }

  // 넓은 화면에서는 리포트 옆에 나란히 붙는다 (globals.css의 body.cs-docked)
  useEffect(() => {
    const wide = matchMedia("(min-width: 1200px)");
    const dock = () => document.body.classList.toggle("cs-docked", open && wide.matches);
    dock();
    wide.addEventListener("change", dock);
    return () => {
      wide.removeEventListener("change", dock);
      document.body.classList.remove("cs-docked");
    };
  }, [open]);

  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages, busy, open]);

  function toggle(next: boolean) {
    onOpen(next);
    if (next && !messages.length) void ask("", null, "");
    requestAnimationFrame(() => (next ? input : opener).current?.focus());
  }

  async function ask(message: string, intent: string | null, shown: string) {
    if (!region || busy) return;
    const history = messages.flatMap((m) => {
      if (m.from === "note") return [];
      if (m.from === "user") return [{ role: "user", content: m.text }];
      const said = [{ role: "assistant", content: m.answer.lines.join("\n") }];
      if (m.decision) said.push({ role: "user", content: `(리포트 수정 제안을 ${m.decision === "applied" ? "적용함" : "적용하지 않음"})` });
      return said;
    });
    const id = nextId++;
    const asked: Message[] = shown ? [{ id: nextId++, from: "user", text: shown }] : [];
    setMessages((m) => [...m, ...asked, { id, from: "dolmong", answer: EMPTY, base: conditions }]);
    setText("");
    setBusy(true);
    const update = (change: (a: Answer) => Answer) =>
      setMessages((all) => all.map((m) => (m.id === id && m.from === "dolmong" ? { ...m, answer: change(m.answer) } : m)));
    try {
      const res = await fetch("/api/consult", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ region_id: region.region_id, conditions, message, intent, history: history.filter((h) => h.content).slice(-8) }),
      });
      if (!res.ok || !res.body) throw new Error();
      let finished = false;
      for await (const event of readEvents(res.body)) {
        finished ||= event.type === "done";
        update((a) => apply(a, event));
      }
      if (!finished) throw new Error();
    } catch {
      update((a) => ({ ...a, error: "답을 만들지 못했어요. 제주120만덕콜센터(국번 없이 120)로 물어봐 주세요." }));
    } finally {
      setBusy(false);
    }
  }

  function decide(m: Reply, decision: Decision) {
    setMessages((all) => all.map((x) => (x.id === m.id ? { ...m, decision } : x)));
    if (decision === "applied" && m.answer.proposal) {
      setQuiet(true);
      onApply(m.answer.proposal);
    }
  }

  const last = messages.at(-1);
  const replies = !busy && last?.from === "dolmong" ? (last.answer.done?.quick_replies ?? []) : [];

  return (
    <>
      {nudge && !open && (
        <div className="dolmong-nudge">
          <button type="button" className="dolmong-nudge-close" aria-label="안내 닫기" onClick={onDismissNudge}>
            ×
          </button>
          <button type="button" className="dolmong-nudge-talk" onClick={() => toggle(true)}>
            <span className="dolmong-nudge-bubble">
              <strong>잠깐! 나 여기 있수다 🍊</strong>
              <span>
                리포트 보다가 궁금한 거 생기민
                <br />
                여기 눌러 물어봅서!
              </span>
            </span>
            <img src={POSE.hello} alt="" className="dolmong-nudge-img" />
          </button>
        </div>
      )}
      <button ref={opener} type="button" className="cs-fab" aria-expanded={open} disabled={!region} onClick={() => toggle(true)}>
        <img src={POSE.hello} alt="" width={52} height={52} />
        <span>돌몽이에게 물어보기</span>
      </button>
      <div
        className="cs-panel"
        role="dialog"
        aria-label="돌몽이 상담"
        hidden={!open}
        onKeyDown={(e) => e.key === "Escape" && !matchMedia("(min-width: 1200px)").matches && toggle(false)}
      >
        <div className="cs-head">
          <img src={POSE.done} alt="" width={40} height={40} />
          <div className="cs-title">
            <b>돌몽이가 알려주쿠다</b>
            <span className={agent ? "cs-sub-agent" : ""}>
              {!region ? "리포트에 열린 동네가 없어요" : agent ? `리포트와 연결됨 · ${region.name}` : `${region.name} 리포트 기준 · 공공데이터로만 답해요`}
            </span>
          </div>
          <span
            className={`cs-mode ${agent ? "" : "off"}`}
            title={agent ? "자유 질문은 AI Agent 가 도구를 골라 답해요" : "API 키가 없어 규칙 + 데이터로만 답해요"}
          >
            {agent ? "AI Agent" : "기본 모드"}
          </span>
          <button type="button" className="cs-close" aria-label="상담 닫기" onClick={() => toggle(false)}>
            <Icon name="x" />
          </button>
        </div>
        <div className="cs-msgs" ref={list} role="log" aria-label="상담 내용" tabIndex={0}>
          {messages.map((m) =>
            m.from === "dolmong" ? (
              <Bubble key={m.id} message={m} names={names} live={busy && m === last} onDecide={(d) => decide(m, d)} />
            ) : (
              <div key={m.id} className={`msg ${m.from}`}>
                {m.text}
              </div>
            ),
          )}
          {replies.length > 0 && (
            <div className="qr">
              {replies.map((q) => (
                <button key={q.id} type="button" onClick={() => ask("", q.id, q.label)}>
                  {q.icon && <img src={`/icons/${q.icon}.webp`} alt="" />}
                  {q.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <form
          className="cs-ask"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) void ask(text.trim(), null, text.trim());
          }}
        >
          <input
            ref={input}
            value={text}
            maxLength={500}
            autoComplete="off"
            onChange={(e) => setText(e.target.value)}
            placeholder="예) 차 없이 두 달이면 어디가 좋아? 리포트도 바꿔줘"
            aria-label="돌몽이에게 물어볼 내용"
          />
          <button className="send" aria-label="보내기" disabled={busy || !region}>
            <Icon name="send" />
          </button>
        </form>
        <p className="cs-foot">
          숫자와 장소는 비용 계산식과 공공데이터에서만 가져와요. 데이터로 답하기 어려운 건 제주120만덕콜센터(국번 없이 120)로 안내해요.
        </p>
      </div>
    </>
  );
}

function Bubble({ message, names, live, onDecide }: { message: Reply; names: Record<string, string>; live: boolean; onDecide: (d: Decision) => void }) {
  const { answer: a, base, decision } = message;
  const done = a.done;
  if (a.error) {
    return (
      <div className="msg bot" role="alert">
        {a.error}
      </div>
    );
  }
  return (
    <>
      {a.lines.length > 0 ? (
        <div className={`msg bot ${done?.icon ? "has-ico" : ""}`}>
          {done?.icon && <img className="cs-ico" src={`/icons/${done.icon}.webp`} alt="" />}
          {a.lines.map((line, i) => (
            <p key={i} className={/^\s+└/.test(line) ? "sub" : ""}>
              <Rich text={line.trim()} />
            </p>
          ))}
          {done && done.sources.length > 0 && <p className="cs-src">참고 데이터: {done.sources.join(" · ")}</p>}
          <Steps answer={a} live={live} />
        </div>
      ) : (
        <>
          {live && (
            <div className="msg bot loading">
              <Loader small />
            </div>
          )}
          {a.steps.length > 0 && (
            <div className="msg bot">
              <Steps answer={a} live={live} />
            </div>
          )}
        </>
      )}
      {done?.fallback && <div className="msg note">{FALLBACK[done.fallback]}</div>}
      {a.proposal && !live && <ProposalCard proposal={a.proposal} base={base} names={names} decision={decision} onDecide={onDecide} />}
    </>
  );
}

/** 어떤 도구로 무엇을 찾았고 출처가 무엇인지. 답을 쓰는 동안은 펼쳐 두고 끝나면 접는다. */
function Steps({ answer: a, live }: { answer: Answer; live: boolean }) {
  if (!a.steps.length) return null;
  const check = a.done?.check;
  const who = a.done?.mode === "rule" ? "돌몽이가 확인한 것" : "돌몽이(AI Agent)가 확인한 것";
  return (
    <details className="cs-trace" open={live || undefined}>
      <summary>
        {who} {a.steps.length}단계
      </summary>
      <ol>
        {a.steps.map((s) => (
          <li key={s.id} className={s.state === "failed" ? "err" : ""}>
            {s.label}
            {s.state === "running" && <span className="run"> 찾는 중</span>}
            {s.state === "failed" && " (다시 시도)"}
            {s.found.map((f, i) => (
              <span key={i} className="found">
                └ <Rich text={f} />
              </span>
            ))}
            {s.sources.length > 0 && <span className="src">출처: {s.sources.join(" · ")}</span>}
          </li>
        ))}
      </ol>
      {check && check.claims_checked > 0 && (
        <span className="src">
          답에 나온 값 {check.claims_checked}개를 위 결과와 대조했어요.
          {check.rewrites > 0 && " 맞지 않는 값이 있어 한 번 고쳐 썼어요."}
          {check.lines_dropped > 0 && ` 확인되지 않은 ${check.lines_dropped}줄은 뺐어요.`}
        </span>
      )}
    </details>
  );
}

function valueText(key: string, v: unknown): string {
  if (key === "car") return v ? "렌터카" : "버스·도보";
  if (key === "days") return period(v as number);
  if (key === "people") return `${v}명`;
  if (key === "budget_total") return v ? `${won(v as number)} 이하` : "상관없음";
  if (key === "start_date") return `${String(v).slice(0, 4)}년 ${monthOf(String(v))}월 출발`;
  if (key === "priorities") return (v as Factor[]).map((k) => FACTOR_LABEL[k]).join(" > ") || "없음";
  return v ? "예" : "아니요";
}

type CardProps = { proposal: Proposal; base: Conditions; names: Record<string, string>; decision?: Decision; onDecide: (d: Decision) => void };

/** 리포트는 사용자가 누를 때만 바뀐다. */
function ProposalCard({ proposal: p, base, names, decision, onDecide }: CardProps) {
  const rows = (Object.entries(p.conditions) as [keyof Conditions, unknown][]).filter(([k, v]) => v !== undefined && k in CONDITION_NAME);
  return (
    <section className={`cs-propose ${decision ? `done ${decision}` : ""}`} aria-label="리포트 수정 제안">
      <h4>리포트 수정 제안</h4>
      {p.reason && <p className="why">{p.reason}</p>}
      <ul>
        {rows.map(([k, v]) => (
          <li key={k}>
            <b>{CONDITION_NAME[k]}</b>
            <span>
              <s>{valueText(k, base[k])}</s> → <strong>{valueText(k, v)}</strong>
            </span>
          </li>
        ))}
        {p.select_region_id && (
          <li>
            <b>열어 볼 동네</b>
            <span>
              <strong>{names[p.select_region_id]}</strong>
            </span>
          </li>
        )}
      </ul>
      <div className="acts">
        <button type="button" className="ok" onClick={() => onDecide("applied")}>
          적용하기
        </button>
        <button type="button" className="no" onClick={() => onDecide("dismissed")}>
          그대로 둘게요
        </button>
      </div>
      {decision && (
        <p className="pr-done" role="status">
          {decision === "applied" ? "리포트에 적용했어요" : "그대로 둘게요"}
        </p>
      )}
    </section>
  );
}
