import type { Conditions, Report } from "@/lib/api";

/** 조건을 바꾸기 직전의 리포트. ranks는 순위대로 [동네, 총비용] */
export type Before = { conditions: Conditions; ranks: [string, number][] };

export const CONDITION_NAME: Record<keyof Conditions, string> = {
  start_date: "시작 달",
  days: "기간",
  people: "인원",
  car: "렌터카",
  budget_total: "예산",
  with_kids: "아이",
  remote_work: "원격근무",
  with_pet: "반려동물",
  prefer_quiet: "조용한 곳",
  priorities: "중요한 것",
};

const mean = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

/** 조건을 바꾸면 무엇이 달라졌는지 한 줄로 알려 준다. */
export default function LiveNote({ before, report }: { before: Before | null; report: Report }) {
  return <div role="status">{before && <Note before={before} report={report} />}</div>;
}

function Note({ before, report }: { before: Before; report: Report }) {
  const keys = Object.keys(CONDITION_NAME) as (keyof Conditions)[];
  const changed = keys.filter((k) => JSON.stringify(before.conditions[k]) !== JSON.stringify(report.conditions[k]));
  if (!changed.length) return null;
  const what = <b>{changed.map((k) => CONDITION_NAME[k]).join("·")}</b>;
  const top = report.results.at(0);
  if (!top) {
    return (
      <div className="live-note">
        <span className="live-dot" />
        <span>{what}을(를) 바꿨더니 조건에 맞는 동네가 없어요. 아래 대안을 확인해 보세요.</span>
      </div>
    );
  }
  const old = new Map(before.ranks.map(([id], i) => [id, i + 1]));
  const moved = report.results
    .map((r, i) => ({ name: r.name, by: (old.get(r.region_id) ?? i + 1) - (i + 1) }))
    .reduce((a, b) => (Math.abs(b.by) > Math.abs(a.by) ? b : a));
  const gap = mean(report.results.map((r) => r.cost.total)) - mean(before.ranks.map(([, t]) => t));
  return (
    <div className="live-note">
      <span className="live-dot" />
      <span>
        {what}을(를) 바꿨더니 ·{" "}
        {before.ranks.at(0)?.[0] === top.region_id ? (
          `1위는 그대로 ${top.name}`
        ) : (
          <>
            1위가 <b>{top.name}</b>(으)로 바뀌었어요
          </>
        )}
        {moved.by !== 0 && ` · ${moved.name} ${moved.by > 0 ? "▲" : "▼"}${Math.abs(moved.by)}`}
        {gap !== 0 && ` · 평균 비용 ${gap > 0 ? "+" : ""}${gap.toLocaleString()}만 원`}
      </span>
    </div>
  );
}
