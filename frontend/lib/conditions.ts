// 조건을 주소에 담는다. 주소를 보내면 받은 사람도 같은 리포트를 본다.
import type { Conditions, Factor, Mentioned } from "./api";
import { OPTIONS, PRIORITIES, type OptionKey } from "./config.ts";

/** 한국 날짜로 다음 달 1일부터 12달 */
export function startMonths(now = new Date()): string[] {
  const kst = new Date(now.getTime() + 9 * 3600_000);
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth() + 1 + i, 1));
    return d.toISOString().slice(0, 10);
  });
}

export function defaults(now = new Date()): Conditions {
  return {
    start_date: startMonths(now)[0],
    days: 30,
    people: 2,
    car: true,
    budget_total: null,
    with_kids: false,
    remote_work: false,
    with_pet: false,
    prefer_quiet: false,
    priorities: [],
  };
}

const whole = (raw: string | null, min: number, max: number) => {
  const n = Number(raw);
  return raw && Number.isInteger(n) && n >= min && n <= max ? n : undefined;
};

/** 주소에서 읽는다. 잘못된 값은 버리고 기본값을 쓴다. */
export function fromQuery(params: URLSearchParams, now = new Date()): Conditions {
  const base = defaults(now);
  const start = params.get("start");
  const flags = new Set((params.get("with") ?? "").split(","));
  const known = new Set<string>(PRIORITIES.map((p) => p.key));
  const wanted = (params.get("first") ?? "").split(",").filter((k) => known.has(k)) as Factor[];
  return {
    ...base,
    start_date: start && /^20\d{2}-(0[1-9]|1[0-2])$/.test(start) ? `${start}-01` : base.start_date,
    days: whole(params.get("days"), 7, 365) ?? base.days,
    people: whole(params.get("people"), 1, 6) ?? base.people,
    car: params.get("car") !== "no",
    budget_total: whole(params.get("budget"), 1, 100_000) ?? null,
    ...(Object.fromEntries(OPTIONS.map((o) => [o.key, flags.has(o.key)])) as Record<OptionKey, boolean>),
    priorities: [...new Set(wanted)].slice(0, 3),
  };
}

export function toQuery(c: Conditions, region?: string): string {
  const q = new URLSearchParams({ start: c.start_date.slice(0, 7), days: String(c.days), people: String(c.people) });
  if (c.car === false) q.set("car", "no");
  if (c.budget_total) q.set("budget", String(c.budget_total));
  const flags = OPTIONS.filter((o) => c[o.key]).map((o) => o.key);
  if (flags.length) q.set("with", flags.join(","));
  if (c.priorities.length) q.set("first", c.priorities.join(","));
  if (region) q.set("region", region);
  return q.toString();
}

/** 제안이나 문장에서 나온 조건을 덮어쓴다. budget_total의 null은 '예산 제한 없음'이라 살린다. */
export function merge(c: Conditions, change: Mentioned): Conditions {
  const set = Object.entries(change).filter(([k, v]) => v !== undefined && (v !== null || k === "budget_total"));
  return { ...c, ...Object.fromEntries(set) } as Conditions;
}

export const same = (a: Conditions, b: Conditions) => toQuery(a) === toQuery(b) && a.start_date === b.start_date;
