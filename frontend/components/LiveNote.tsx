import type { Conditions, Report } from "@/lib/api";
import { josa, won } from "@/lib/text";

/** 조건을 바꾸기 직전의 리포트. ranks는 순위대로 [동네, 총비용] */
export type Before = { conditions: Conditions; ranks: [string, number][] };

export const CONDITION_NAME: Record<keyof Conditions, string> = {
  start_date: "출발 달",
  days: "기간",
  people: "인원",
  car: "이동",
  budget_total: "예산",
  with_kids: "아이",
  remote_work: "원격근무",
  with_pet: "반려동물",
  prefer_quiet: "한적한 곳",
  priorities: "중요한 것",
};

const mean = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);

/** 조건을 바꾸면 무엇이 달라졌는지 한 줄로 알려 준다. */
export default function LiveNote({ before, report }: { before: Before | null; report: Report }) {
  return (
    <div role="status" className="empty:hidden">
      <Line before={before} report={report} />
    </div>
  );
}

function Line({ before, report }: { before: Before | null; report: Report }) {
  if (!before) return null;
  const keys = Object.keys(CONDITION_NAME) as (keyof Conditions)[];
  const changed = keys.filter((k) => JSON.stringify(before.conditions[k]) !== JSON.stringify(report.conditions[k]));
  if (!changed.length) return null;
  const what = changed.map((k) => CONDITION_NAME[k]).join(", ");
  const top = report.results.at(0);
  if (!top) return <Box what={what}>조건에 맞는 동네가 없어요. 아래 방법을 확인해 보세요.</Box>;

  const old = new Map(before.ranks.map(([id], i) => [id, i + 1]));
  const moved = report.results
    .map((r, i) => ({ name: r.name, by: (old.get(r.region_id) ?? i + 1) - (i + 1) }))
    .reduce((a, b) => (Math.abs(b.by) > Math.abs(a.by) ? b : a));
  const gap = before.ranks.length ? mean(report.results.map((r) => r.cost.total)) - mean(before.ranks.map(([, t]) => t)) : 0;
  return (
    <Box what={what}>
      {before.ranks.at(0)?.[0] === top.region_id ? `1위는 그대로 ${josa(top.name, "이에요", "예요")}.` : `이제 1위는 ${josa(top.name, "이에요", "예요")}.`}
      {moved.by !== 0 && ` ${josa(moved.name, "이", "가")} ${Math.abs(moved.by)}계단 ${moved.by > 0 ? "올랐어요" : "내려갔어요"}.`}
      {gap !== 0 && ` 평균 비용은 ${won(Math.abs(gap))} ${gap > 0 ? "늘었어요" : "줄었어요"}.`}
    </Box>
  );
}

function Box({ what, children }: { what: string; children: React.ReactNode }) {
  return (
    <p className="mb-4 rounded-lg border border-gyul-line bg-gyul-tint px-4 py-2.5 text-sm text-ink">
      <b>{what}</b> 바꾼 결과예요. {children}
    </p>
  );
}
