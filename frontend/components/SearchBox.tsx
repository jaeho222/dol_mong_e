"use client";

import type { Conditions } from "@/lib/api";
import { startMonths } from "@/lib/conditions";
import { BUDGETS, DAYS, OPTIONS, POSE, PRIORITIES } from "@/lib/config";
import { period, won } from "@/lib/text";
import Icon from "./Icon";

type Props = { value: Conditions; onChange: (next: Conditions) => void; onSubmit: () => void };

export default function SearchBox({ value: c, onChange, onSubmit }: Props) {
  const set = (part: Partial<Conditions>) => onChange({ ...c, ...part });
  // 상담 제안이나 주소에서 온 값이 목록에 없어도 고를 수 있게 넣는다
  const months = [...new Set([...startMonths(), c.start_date])].sort();
  const days = [...new Set([...DAYS.map(([d]) => d), c.days])].sort((a, b) => a - b);
  const budgets = [...new Set([...BUDGETS, ...(c.budget_total ? [c.budget_total] : [])])].sort((a, b) => a - b);

  function toggle(key: Conditions["priorities"][number]) {
    if (c.priorities.includes(key)) set({ priorities: c.priorities.filter((k) => k !== key) });
    else if (c.priorities.length < 3) set({ priorities: [...c.priorities, key] });
  }

  return (
    <form
      className="search"
      autoComplete="off"
      aria-label="제주 살이 조건"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <img className="hero-dolmong" src={POSE.signature} alt="" />
      <div className="sf">
        <label htmlFor="f-month">출발</label>
        <select id="f-month" value={c.start_date} onChange={(e) => set({ start_date: e.target.value })}>
          {months.map((m) => (
            <option key={m} value={m}>
              {m.slice(0, 4)}년 {Number(m.slice(5, 7))}월
            </option>
          ))}
        </select>
      </div>
      <div className="sf">
        <label htmlFor="f-days">기간</label>
        <select id="f-days" value={c.days} onChange={(e) => set({ days: Number(e.target.value) })}>
          {days.map((d) => (
            <option key={d} value={d}>
              {period(d)}
            </option>
          ))}
        </select>
      </div>
      <div className="sf">
        <span className="sf-label" id="l-people">
          인원
        </span>
        <div className="stepper" role="group" aria-labelledby="l-people">
          <button type="button" aria-label="한 명 줄이기" disabled={c.people <= 1} onClick={() => set({ people: c.people - 1 })}>
            <Icon name="minus" />
          </button>
          <output>{c.people}명</output>
          <button type="button" aria-label="한 명 늘리기" disabled={c.people >= 6} onClick={() => set({ people: c.people + 1 })}>
            <Icon name="plus" />
          </button>
        </div>
      </div>
      <div className="sf">
        <label htmlFor="f-car">이동</label>
        <select id="f-car" value={String(c.car !== false)} onChange={(e) => set({ car: e.target.value === "true" })}>
          <option value="true">렌터카</option>
          <option value="false">버스·도보</option>
        </select>
      </div>
      <div className="sf">
        <label htmlFor="f-budget">총 예산</label>
        <select id="f-budget" value={c.budget_total ?? ""} onChange={(e) => set({ budget_total: Number(e.target.value) || null })}>
          <option value="">상관없음</option>
          {budgets.map((b) => (
            <option key={b} value={b}>
              {won(b)} 이하
            </option>
          ))}
        </select>
      </div>
      <button className="search-btn" type="submit">
        <Icon name="search" />
        동네 찾기
      </button>
      <fieldset className="opts">
        <legend>함께 따져볼 조건</legend>
        {OPTIONS.map((o) => (
          <label key={o.key} className="chk">
            <input type="checkbox" checked={c[o.key]} onChange={(e) => set({ [o.key]: e.target.checked })} />
            {o.label}
          </label>
        ))}
      </fieldset>
      <fieldset className="opts prio">
        <legend>
          가장 중요한 것 3가지 <small>(누른 순서대로 중요)</small>
        </legend>
        <div className="prio-scroll">
          <div className="prio-items">
            {PRIORITIES.map((p) => {
              const order = c.priorities.indexOf(p.key) + 1;
              return (
                <button
                  key={p.key}
                  type="button"
                  className={`pchip ${order ? "on" : ""}`}
                  data-n={order || ""}
                  aria-pressed={order > 0}
                  onClick={() => toggle(p.key)}
                >
                  <img className="pchip-icon" src={`/icons/${p.icon}.webp`} alt="" />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </fieldset>
    </form>
  );
}
