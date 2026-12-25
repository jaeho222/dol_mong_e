"use client";

import { useId, useState } from "react";
import { type Conditions, type Mentioned, post } from "@/lib/api";
import { merge, startMonths } from "@/lib/conditions";
import { BUDGETS, DAYS, OPTIONS, PRIORITIES } from "@/lib/config";
import { period, won } from "@/lib/text";

type Props = { value: Conditions; onChange: (next: Conditions) => void; onSubmit: () => void };

function Field({ label, children }: { label: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className="min-w-0 border-line px-4 py-2 @4xl:border-l @4xl:first:border-l-0">
      <label htmlFor={id} className="block text-[13px] text-mute">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

function Step({ label, sign, disabled, onClick }: { label: string; sign: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="size-7 rounded-full border border-line text-lg leading-none text-soft enabled:hover:border-moss enabled:hover:text-moss disabled:text-mute"
    >
      {sign}
    </button>
  );
}

const pick = "w-full appearance-none bg-transparent py-0.5 text-[17px] font-bold";

export default function SearchBox({ value: c, onChange, onSubmit }: Props) {
  const set = (part: Partial<Conditions>) => onChange({ ...c, ...part });
  // 문장이나 제안에서 온 값이 목록에 없어도 고를 수 있게 넣는다
  const months = [...new Set([...startMonths(), c.start_date])].sort();
  const days = [...new Set([...DAYS.map(([d]) => d), c.days])].sort((a, b) => a - b);
  const budgets = [...new Set([...BUDGETS, ...(c.budget_total ? [c.budget_total] : [])])].sort((a, b) => a - b);

  const toggle = (key: Conditions["priorities"][number]) =>
    set({
      priorities: c.priorities.includes(key)
        ? c.priorities.filter((k) => k !== key)
        : [...c.priorities, key].slice(0, 3),
    });

  return (
    <div className="relative rounded-xl bg-raised text-ink shadow-[0_6px_24px_rgb(0_0_0/0.18)]">
      <form
        aria-label="제주 살이 조건"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <div className="grid grid-cols-2 items-center gap-y-1 p-2.5 @4xl:grid-cols-[1.25fr_1fr_1.1fr_1fr_1.3fr_auto]">
          <Field label="출발">
            {(id) => (
              <select id={id} className={pick} value={c.start_date} onChange={(e) => set({ start_date: e.target.value })}>
                {months.map((m) => (
                  <option key={m} value={m}>
                    {m.slice(0, 4)}년 {Number(m.slice(5, 7))}월
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="기간">
            {(id) => (
              <select id={id} className={pick} value={c.days} onChange={(e) => set({ days: Number(e.target.value) })}>
                {days.map((d) => (
                  <option key={d} value={d}>
                    {period(d)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <div role="group" aria-label="인원" className="border-line px-4 py-2 @4xl:border-l">
            <span className="block text-[13px] text-mute">인원</span>
            <span className="flex items-center gap-2.5">
              <Step label="한 명 줄이기" sign="−" disabled={c.people <= 1} onClick={() => set({ people: c.people - 1 })} />
              <output className="min-w-9 text-center text-[17px] font-bold">{c.people}명</output>
              <Step label="한 명 늘리기" sign="+" disabled={c.people >= 6} onClick={() => set({ people: c.people + 1 })} />
            </span>
          </div>
          <Field label="이동">
            {(id) => (
              <select id={id} className={pick} value={c.car ? "car" : "bus"} onChange={(e) => set({ car: e.target.value === "car" })}>
                <option value="car">렌터카</option>
                <option value="bus">버스와 도보</option>
              </select>
            )}
          </Field>
          <Field label="총 예산">
            {(id) => (
              <select
                id={id}
                className={pick}
                value={c.budget_total ?? ""}
                onChange={(e) => set({ budget_total: Number(e.target.value) || null })}
              >
                <option value="">상관없음</option>
                {budgets.map((b) => (
                  <option key={b} value={b}>
                    {won(b)} 이하
                  </option>
                ))}
              </select>
            )}
          </Field>
          <button className="col-span-2 mx-1.5 h-12 rounded-lg bg-cta px-7 text-[17px] font-bold text-on-cta hover:bg-cta-hover @4xl:col-span-1 @4xl:mx-0 @4xl:h-14">
            동네 찾기
          </button>
        </div>

        <fieldset className="border-t border-line px-6 py-3">
          <legend className="sr-only">함께 따져볼 조건</legend>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span aria-hidden className="text-[13px] text-mute">함께 따져볼 조건</span>
            {OPTIONS.map((o) => (
              <label key={o.key} className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={c[o.key]}
                  onChange={(e) => set({ [o.key]: e.target.checked })}
                  className="size-[18px] accent-moss-fill"
                />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="border-t border-line px-6 pb-4 pt-3">
          <legend className="sr-only">가장 중요한 것 3가지</legend>
          <p aria-hidden className="mb-2.5 font-bold">
            가장 중요한 것 3가지 <span className="text-[13px] font-normal text-mute">누른 순서대로 중요하게 봐요</span>
          </p>
          <div className="grid grid-cols-3 gap-1.5 @3xl:grid-cols-5 @5xl:grid-cols-9">
            {PRIORITIES.map((p) => {
              const order = c.priorities.indexOf(p.key) + 1;
              return (
                <button
                  key={p.key}
                  type="button"
                  aria-pressed={order > 0}
                  disabled={!order && c.priorities.length === 3}
                  onClick={() => toggle(p.key)}
                  className={`relative flex h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border text-sm font-semibold ${
                    order ? "border-moss-fill bg-moss-tint text-moss" : "border-line enabled:hover:border-moss disabled:text-mute"
                  }`}
                >
                  <img src={`/icons/${p.icon}.webp`} alt="" className="size-7" />
                  {p.label}
                  {order > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-moss-fill text-xs text-on-moss">
                      {order}
                      <span className="sr-only">번째로 중요</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      </form>
      <Sentence onFound={(found) => onChange(merge(c, found))} />
    </div>
  );
}

/** 문장으로 적으면 그 안에 나온 조건만 위 칸에 채운다. */
function Sentence({ onFound }: { onFound: (found: Mentioned) => void }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState<{ bad: boolean; text: string }>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      const found = await post<Mentioned>("/conditions/parse", { text });
      const n = Object.values(found).filter((v) => v !== null).length;
      if (!n) return setNote({ bad: true, text: "조건을 찾지 못했어요. 기간이나 인원, 예산을 넣어서 적어 주세요." });
      onFound(found);
      setNote({ bad: false, text: `조건 ${n}개를 채웠어요. 빠진 것은 그대로 두었어요.` });
    } catch (error) {
      setNote({ bad: true, text: (error as Error).message });
    }
  }

  return (
    <form onSubmit={submit} className="border-t border-line px-6 py-3" aria-label="문장으로 조건 채우기">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="sentence" className="text-[13px] text-mute">말로 적어도 돼요</label>
        <input
          id="sentence"
          value={text}
          maxLength={300}
          onChange={(e) => setText(e.target.value)}
          placeholder="1월부터 석 달, 둘이서, 차 없이, 예산 900만 원"
          className="h-10 min-w-0 flex-1 basis-60 rounded-md border border-line bg-paper px-3 placeholder:text-mute"
        />
        <button className="h-10 rounded-md border border-cta px-4 font-semibold hover:bg-panel">조건 채우기</button>
      </div>
      <p role="status" className={`text-[13px] ${note ? "mt-1.5" : ""} ${note?.bad ? "text-warn" : "text-moss"}`}>{note?.text}</p>
    </form>
  );
}
