"use client";

import { useEffect, useRef, useState } from "react";
import type { Conditions, Factor, Proposal, QuickReply, RegionResult } from "@/lib/api";
import { FACTOR_LABEL, POSE } from "@/lib/config";
import { type Answer, apply, EMPTY, readEvents } from "@/lib/consult";
import { jeju } from "@/lib/jeju";
import { monthOf, period, summary, won } from "@/lib/text";
import { CONDITION_NAME } from "./LiveNote";
import Loader from "./Loader";
import Rich from "./Rich";

type Decision = "applied" | "kept";
type Message =
  | { id: number; from: "user"; text: string }
  | { id: number; from: "note"; text: string }
  | { id: number; from: "dolmong"; answer: Answer; base: Conditions; decision?: Decision };

type Props = {
  region: RegionResult | null;
  conditions: Conditions;
  open: boolean;
  nudge: boolean;
  names: Record<string, string>;
  onOpen: (open: boolean) => void;
  onDismissNudge: () => void;
  onApply: (p: Proposal) => void;
};

const FALLBACK: Record<string, string> = {
  rate_limited: "질문이 한꺼번에 많이 와서, 이번에는 규칙과 데이터로만 답했어요.",
  budget: "오늘 쓸 수 있는 AI 예산을 다 써서, 규칙과 데이터로만 답했어요.",
  no_answer: "AI가 쓴 답에서 확인되지 않는 값이 나와 내보내지 않았어요. 규칙과 데이터로 다시 답했어요.",
  agent_error: "AI에 연결하지 못해서, 규칙과 데이터로만 답했어요.",
};

let nextId = 1;

export default function Consult({ region, conditions, open, nudge, names, onOpen, onDismissNudge, onApply }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const talkedAbout = useRef<string>(undefined);

  // 새 줄이 오면 끝을 보여 준다. 위로 올려 읽는 중이면 그대로 둔다.
  useEffect(() => {
    const box = list.current;
    if (box && box.scrollHeight - box.scrollTop - box.clientHeight < 320) box.scrollTop = box.scrollHeight;
  }, [messages, busy]);

  function toggle(next: boolean) {
    onOpen(next);
    if (next) {
      if (!messages.length) void ask("", null, "");
      requestAnimationFrame(() => input.current?.focus());
    } else requestAnimationFrame(() => opener.current?.focus());
  }

  async function ask(message: string, intent: string | null, shown: string) {
    if (!region || busy) return;
    const now = `${region.region_id} ${summary(conditions)}`;
    const history = messages.flatMap((m) =>
      m.from === "note"
        ? []
        : m.from === "user"
          ? [{ role: "user" as const, content: m.text }]
          : [
              { role: "assistant" as const, content: m.answer.lines.join("\n") },
              ...(m.decision ? [{ role: "user" as const, content: `(리포트 수정 제안을 ${m.decision === "applied" ? "적용함" : "적용하지 않음"})` }] : []),
            ],
    );
    const id = nextId++;
    const added: Message[] = [];
    if (shown && talkedAbout.current && talkedAbout.current !== now) {
      added.push({ id: nextId++, from: "note", text: `지금은 ${region.name}, ${summary(conditions)} 기준으로 답해요` });
    }
    talkedAbout.current = now;
    if (shown) added.push({ id: nextId++, from: "user", text: shown });
    setMessages((m) => [...m, ...added, { id, from: "dolmong", answer: EMPTY, base: conditions }]);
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
      update((a) => ({ ...a, error: "답을 끝까지 받지 못했어요. 잠시 후 다시 물어봐 주세요. 급하면 제주120만덕콜센터(국번 없이 120)로 물어보세요." }));
    } finally {
      setBusy(false);
    }
  }

  function decide(m: Extract<Message, { from: "dolmong" }>, decision: Decision) {
    setMessages((all) => all.map((x) => (x.id === m.id ? { ...m, decision } : x)));
    if (decision === "applied" && m.answer.proposal) onApply(m.answer.proposal);
  }

  const last = messages.at(-1);
  const replies = !busy && last?.from === "dolmong" ? (last.answer.done?.quick_replies ?? []) : [];

  if (!open) {
    return (
      <div className="fixed bottom-3 right-3 z-40 grid justify-items-end gap-2 @3xl:bottom-5 @3xl:right-5">
        {nudge && (
          <div className="relative rounded-xl rounded-br-sm border border-moss-fill bg-raised shadow-lg">
            <button type="button" onClick={() => toggle(true)} className="block px-4 py-3 pr-10 text-left text-sm">
              <b className="block font-voice text-base font-normal text-moss">잠깐! 나 여기 있수다</b>
              리포트 보다가 궁금한 거 생기민
              <br />
              여기 눌러 물어봅서!
            </button>
            <button type="button" onClick={onDismissNudge} aria-label="안내 닫기" className="absolute right-1 top-1 size-8 text-lg leading-none text-mute">
              ×
            </button>
          </div>
        )}
        <button
          ref={opener}
          type="button"
          disabled={!region}
          onClick={() => toggle(true)}
          className="flex items-center gap-2 rounded-2xl bg-cta py-1.5 pl-2 pr-4 font-voice text-base text-on-cta shadow-[0_6px_20px_rgb(0_0_0/0.25)] hover:bg-cta-hover disabled:hidden"
        >
          <span className="grid size-12 place-items-center rounded-xl bg-white">
            <img src={POSE.hello} alt="" className="h-11" />
          </span>
          돌몽이에게 물어보기
        </button>
      </div>
    );
  }

  return (
    <aside
      role="dialog"
      aria-label="돌몽이 상담"
      onKeyDown={(e) => e.key === "Escape" && toggle(false)}
      className="fixed inset-0 z-40 flex flex-col bg-paper sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[min(680px,calc(100dvh-100px))] sm:w-[420px] sm:overflow-hidden sm:rounded-xl sm:border sm:border-line sm:shadow-2xl dock:inset-y-0 dock:right-0 dock:h-auto dock:w-[clamp(360px,30vw,520px)] dock:rounded-none dock:border-y-0 dock:border-r-0 dock:shadow-none"
    >
      <div className="flex min-h-[68px] items-center gap-2.5 border-b border-line bg-moss-tint px-4 py-3">
        <img src={POSE.done} alt="" className="dolmong h-10" />
        <div className="min-w-0 flex-1">
          <h2 className="font-voice text-[17px]">돌몽이가 알려주쿠다</h2>
          <p className="truncate text-[13px] text-soft">{region ? `${region.name} 리포트를 같이 보는 중이에요` : "먼저 동네를 골라 주세요"}</p>
        </div>
        <button type="button" onClick={() => toggle(false)} aria-label="상담 닫기" className="grid size-10 place-items-center rounded-lg text-2xl leading-none hover:bg-raised">
          ×
        </button>
      </div>

      <div ref={list} role="log" aria-label="상담 내용" tabIndex={0} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-panel p-4">
        {messages.map((m) =>
          m.from === "user" ? (
            <p key={m.id} className="max-w-[86%] self-end whitespace-pre-wrap rounded-xl rounded-br-sm bg-moss-fill px-3.5 py-2.5 text-on-moss">
              {m.text}
            </p>
          ) : m.from === "note" ? (
            <p key={m.id} className="self-center text-center text-[13px] text-mute">{m.text}</p>
          ) : (
            <Reply key={m.id} message={m} names={names} live={busy && m === last} onDecide={(d) => decide(m, d)} />
          ),
        )}
        {replies.length > 0 && <Replies items={replies} onPick={(q) => ask("", q.id, q.label)} />}
      </div>

      <form
        className="border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) void ask(text.trim(), null, text.trim());
        }}
      >
        <div className="flex gap-1.5">
          <input
            ref={input}
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            aria-label="돌몽이에게 물어볼 내용"
            placeholder="차 없이 두 달이면 어디가 좋아?"
            className="h-12 min-w-0 flex-1 rounded-lg border border-line bg-raised px-3 placeholder:text-mute"
          />
          <button disabled={busy || !region} className="h-12 rounded-lg bg-cta px-4 font-bold text-on-cta hover:bg-cta-hover disabled:opacity-50">
            보내기
          </button>
        </div>
        <p className="mt-2 text-xs text-mute">숫자와 장소는 비용 계산식과 공공데이터에서만 가져와요. 데이터에 없는 것은 문의처를 알려드려요.</p>
      </form>
    </aside>
  );
}

function Replies({ items, onPick }: { items: QuickReply[]; onPick: (q: QuickReply) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" aria-label="이어서 물어보기" role="group">
      {items.map((q) => (
        <button
          key={q.id}
          type="button"
          onClick={() => onPick(q)}
          className="flex h-10 items-center gap-1 rounded-lg border border-line bg-raised pl-2 pr-3 text-sm font-semibold hover:border-moss-fill hover:text-moss"
        >
          {q.icon && <img src={`/icons/${q.icon}.webp`} alt="" className="size-6" />}
          {q.label}
        </button>
      ))}
    </div>
  );
}

type ReplyProps = {
  message: Extract<Message, { from: "dolmong" }>;
  names: Record<string, string>;
  live: boolean;
  onDecide: (d: Decision) => void;
};

function Reply({ message, names, live, onDecide }: ReplyProps) {
  const { answer: a, base, decision } = message;
  const done = a.done;
  return (
    <div className="grid max-w-[94%] gap-2 self-start rounded-xl rounded-bl-sm border border-line bg-raised px-3.5 py-3">
      {live && !a.lines.length && !a.steps.length && <Loader small />}
      {a.steps.length > 0 && <Steps answer={a} live={live} />}
      {a.lines.length > 0 && (
        <div className="flex gap-2.5">
          {done?.icon && <img src={`/icons/${done.icon}.webp`} alt="" className="size-10 shrink-0" />}
          <div className="min-w-0">
            {a.lines.map((line, i) => (
              <p key={i} className={/^\s+└/.test(line) ? "pl-3 text-[13px] text-soft" : "mt-0.5"}>
                <Rich text={line.replace(/^\s*└\s*/, "").trim()} />
              </p>
            ))}
          </div>
        </div>
      )}
      {live && a.steps.length > 0 && !done && (
        <p className="waiting text-[13px] text-mute">{jeju(a.lines.length ? "이어서 쓰고 있어요." : "찾은 것을 정리하고 있어요.")}</p>
      )}
      {a.error && <p role="alert" className="text-warn">{a.error}</p>}
      {done?.fallback && <p className="text-[13px] text-mute">{FALLBACK[done.fallback]}</p>}
      {done && done.sources.length > 0 && (
        <p className="border-t border-line pt-2 text-xs text-mute">참고 데이터: {done.sources.join(", ")}</p>
      )}
      {a.proposal && (done || !live) && (
        <ProposalCard proposal={a.proposal} base={base} names={names} decision={decision} onDecide={onDecide} />
      )}
    </div>
  );
}

/** 어떤 데이터를 찾고 무엇을 계산했는지. 답을 쓰는 동안은 펼쳐 두고 끝나면 접는다. */
function Steps({ answer: a, live }: { answer: Answer; live: boolean }) {
  const check = a.done?.check;
  return (
    <details open={live || undefined} className="text-[13px] text-soft">
      <summary className="font-semibold text-moss">
        {live ? "돌몽이가 확인하는 중" : `돌몽이가 확인한 것 ${a.steps.length}가지`}
      </summary>
      <ol className="mt-1.5 grid gap-2 border-l-2 border-moss-tint pl-3">
        {a.steps.map((s) => (
          <li key={s.id}>
            <b className={s.state === "failed" ? "text-warn" : "text-ink"}>{s.label}</b>
            {s.state === "running" && <span className="waiting"> 찾는 중</span>}
            {s.state === "failed" && " 못 찾아서 다시 시도했어요"}
            {s.found.map((f, i) => (
              <span key={i} className="block">
                <Rich text={f} />
              </span>
            ))}
            {s.sources.length > 0 && <span className="block text-xs text-mute">출처: {s.sources.join(", ")}</span>}
          </li>
        ))}
      </ol>
      {check && check.claims_checked > 0 && (
        <p className="mt-2 text-xs">
          답에 나온 값 {check.claims_checked}개를 위 결과와 대조했어요.
          {check.rewrites > 0 && " 맞지 않는 값이 있어 한 번 고쳐 썼어요."}
          {check.lines_dropped > 0 && ` 확인되지 않은 ${check.lines_dropped}줄은 뺐어요.`}
        </p>
      )}
      {a.done?.mode === "rule" && <p className="mt-2 text-xs">AI 없이 정해 둔 규칙으로 답했어요. 값은 데이터에서 바로 가져왔어요.</p>}
    </details>
  );
}

function valueText(key: string, v: unknown): string {
  if (key === "car") return v ? "렌터카" : "버스와 도보";
  if (key === "days") return period(v as number);
  if (key === "people") return `${v}명`;
  if (key === "budget_total") return v ? `${won(v as number)} 이하` : "상관없음";
  if (key === "start_date") return `${String(v).slice(0, 4)}년 ${monthOf(String(v))}월`;
  if (key === "priorities") return (v as Factor[]).map((k) => FACTOR_LABEL[k]).join(", ") || "없음";
  return v ? "예" : "아니요";
}

type CardProps = { proposal: Proposal; base: Conditions; names: Record<string, string>; decision?: Decision; onDecide: (d: Decision) => void };

/** 리포트는 사용자가 누를 때만 바뀐다. */
function ProposalCard({ proposal: p, base, names, decision, onDecide }: CardProps) {
  const rows = (Object.entries(p.conditions) as [keyof Conditions, unknown][]).filter(([k, v]) => v !== undefined && k in CONDITION_NAME);
  return (
    <section aria-label="리포트 수정 제안" className="rounded-lg border-2 border-gyul-line bg-gyul-tint p-3 text-sm">
      <h3 className="font-bold">리포트를 이렇게 바꿀까요?</h3>
      {p.reason && <p className="mt-0.5 text-soft">{p.reason}</p>}
      <dl className="mt-2 grid gap-1">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[5.5rem_1fr] gap-2">
            <dt className="text-soft">{CONDITION_NAME[k]}</dt>
            <dd>
              <s className="text-mute">{valueText(k, base[k])}</s> <b>{valueText(k, v)}</b>
            </dd>
          </div>
        ))}
        {p.select_region_id && (
          <div className="grid grid-cols-[5.5rem_1fr] gap-2">
            <dt className="text-soft">열어 볼 동네</dt>
            <dd><b>{names[p.select_region_id]}</b></dd>
          </div>
        )}
      </dl>
      {decision ? (
        <p role="status" className="mt-2.5 font-bold text-moss">{decision === "applied" ? "리포트에 적용했어요" : "그대로 두었어요"}</p>
      ) : (
        <div className="mt-3 flex gap-1.5">
          <button type="button" onClick={() => onDecide("applied")} className="h-10 flex-1 rounded-lg bg-cta font-bold text-on-cta hover:bg-cta-hover">
            적용하기
          </button>
          <button type="button" onClick={() => onDecide("kept")} className="h-10 flex-1 rounded-lg border border-line bg-raised font-bold">
            그대로 두기
          </button>
        </div>
      )}
    </section>
  );
}
