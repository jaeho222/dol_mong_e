// 결과 값에서 문장을 만든다. 없는 사실을 보태지 않는다.
import type { Conditions, Factor, RegionResult } from "./api";
import { DAYS, FACTOR_LABEL, OPTIONS, SEASONS, TRAITS } from "./config.ts";
import { jeju } from "./jeju.ts";

export const won = (v: number) => `${v.toLocaleString("ko-KR")}만 원`;
export const signed = (v: number) => `${v > 0 ? "+" : "-"}${Math.abs(v).toLocaleString("ko-KR")}만`;
export const period = (days: number) => DAYS.find(([d]) => d === days)?.[1] ?? `${days}일`;
export const monthOf = (date: string) => Number(date.slice(5, 7));
export const five = (v: number) => Math.max(1, Math.round(v * 5));

const jong = (word: string) => {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  return c >= 0 && c < 11172 ? c % 28 : 0;
};
/** 받침에 따라 조사를 고른다: josa("애월읍", "은", "는") */
export const josa = (word: string, withJong: string, without: string) => word + (jong(word) ? withJong : without);

export function summary(c: Conditions): string {
  const parts = [`${monthOf(c.start_date)}월 출발`, period(c.days), `${c.people}명`, c.car ? "렌터카" : "버스와 도보"];
  if (c.budget_total) parts.push(`예산 ${won(c.budget_total)}`);
  return [...parts, ...OPTIONS.filter((o) => c[o.key]).map((o) => o.label)].join(", ");
}

const ranked = (r: RegionResult) => (Object.entries(r.living_scores) as [Factor, number][]).sort((a, b) => b[1] - a[1]);

/** 생활 점수 상위 두 항목(0.6 이상)으로 지은 동네 성격 */
export function traitName(r: RegionResult): string {
  const top = ranked(r).filter(([k, v]) => v >= 0.6 && TRAITS[k]).slice(0, 2).map(([k]) => TRAITS[k]!);
  if (!top.length) return "무난한 동네";
  return top.length === 1 ? `${top[0][0]} 동네` : `${top[0][1]} ${top[1][0]} 동네`;
}

export function seasonEvents(startMonth: number, days: number) {
  const n = Math.min(12, Math.max(1, Math.ceil(days / 30)));
  const months = new Set(Array.from({ length: n }, (_, k) => ((startMonth - 1 + k) % 12) + 1));
  const hits = SEASONS.filter((e) => e.months.some((m) => months.has(m)));
  return days >= 365 ? hits.filter((e) => !e.warn).slice(0, 6) : hits;
}

/** 돌몽이 한마디: 순위, 가장 좋은 점, 가장 아쉬운 점 */
export function dolmongSays(r: RegionResult, rank: number, total: number): string[] {
  const order = ranked(r);
  const why = (k: Factor) => (r.evidence.living[k]?.reason ? ` ${r.evidence.living[k].reason}.` : "");
  const point = (k: Factor) => josa(FACTOR_LABEL[k], "이에요", "예요");
  const [best] = order[0];
  const [worst] = order.at(-1)!;
  return [
    `${josa(r.name, "은", "는")} 조건에 맞는 동네 ${total}곳 중 **${rank}위**예요.`,
    `가장 좋은 점은 ${point(best)}.${why(best)}`,
    `가장 아쉬운 점은 ${point(worst)}.${why(worst)}`,
  ].map(jeju);
}

/** 1위와 점수가 가까운 동네. 추정치가 조금만 달라져도 순위가 바뀔 수 있다. */
export function closeToTop(results: RegionResult[], within = 5): RegionResult[] {
  return results.slice(1).filter((r) => results[0].score - r.score <= within);
}
