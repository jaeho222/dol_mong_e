"use client";

import { useState } from "react";
import type { Report } from "@/lib/api";
import { REGION_PHOTO } from "@/lib/photos";
import { closeToTop, josa, period, signed, traitName, won } from "@/lib/text";
import type { Before } from "./LiveNote";
import { Photo } from "./Photo";

const FIRST = 7;

type Props = { report: Report; before: Before | null; selected: string; onSelect: (id: string) => void };

export default function RegionList({ report, before, selected, onSelect }: Props) {
  const [all, setAll] = useState(false);
  const rows = all ? report.results : report.results.slice(0, FIRST);
  const near = closeToTop(report.results);
  return (
    <div>
      <ol className="border-t-2 border-rule">
        {rows.map((r, i) => (
          <li key={r.region_id} className="border-b border-line">
            <button
              type="button"
              aria-current={r.region_id === selected}
              onClick={() => onSelect(r.region_id)}
              className={`grid w-full grid-cols-[72px_1fr_auto] items-center gap-3 px-2 py-3 text-left @3xl:grid-cols-[96px_1fr_auto] @3xl:gap-4 ${
                r.region_id === selected ? "bg-moss-tint" : "hover:bg-panel"
              }`}
            >
              <span className="relative block h-[60px] overflow-hidden rounded-lg @3xl:h-[72px]">
                <Photo photo={REGION_PHOTO[r.region_id]} className="size-full" />
                <span
                  className={`absolute left-0 top-0 grid h-6 min-w-6 place-items-center rounded-br-lg px-1.5 text-[13px] font-bold ${
                    i === 0 ? "bg-gyul-fill text-on-gyul" : i < 3 ? "bg-moss-fill text-on-moss" : "bg-cta text-on-cta"
                  }`}
                >
                  {i + 1}
                </span>
              </span>
              <span className="min-w-0">
                <b className="block text-[17px]">{r.name}</b>
                <span className="mt-0.5 block text-[13px] text-mute">
                  {r.zone}, {traitName(r)}
                </span>
                <span className="mt-1 flex flex-wrap gap-x-3 text-[13px]">
                  {r.badges.slice(0, 2).map((b) => (
                    <span key={b} className="text-soft">{b}</span>
                  ))}
                  {r.warnings.slice(0, 1).map((w) => (
                    <span key={w} className="text-warn">{w}</span>
                  ))}
                </span>
              </span>
              <span className="whitespace-nowrap text-right">
                <b className="block text-[17px] tabular-nums @3xl:text-[19px]">{won(r.cost.total)}</b>
                <span className="block text-xs text-mute">{period(report.conditions.days)} 예상</span>
                <Moved before={before} id={r.region_id} rank={i + 1} total={r.cost.total} />
              </span>
            </button>
          </li>
        ))}
      </ol>
      {report.results.length > FIRST && !all && (
        <button type="button" onClick={() => setAll(true)} className="h-12 w-full font-semibold text-soft underline-offset-4 hover:underline">
          나머지 {report.results.length - FIRST}곳 더 보기
        </button>
      )}
      {near.length > 0 && (
        <p className="mt-2 text-[13px] text-mute">
          {josa(near.map((r) => r.name).join(", "), "은", "는")} 1위와 5점 안쪽이에요. 숙소비가 조금만 달라져도 순위가 바뀔 수 있으니 같이 살펴보세요.
        </p>
      )}
    </div>
  );
}

function Moved({ before, id, rank, total }: { before: Before | null; id: string; rank: number; total: number }) {
  if (!before) return null;
  const at = before.ranks.findIndex(([r]) => r === id);
  if (at < 0) return <span className="text-xs font-bold text-moss">새로 들어옴</span>;
  const up = at + 1 - rank;
  const cost = total - before.ranks[at][1];
  if (!up && !cost) return null;
  return (
    <span className="flex justify-end gap-1.5 text-xs font-bold">
      {up !== 0 && <span className={up > 0 ? "text-moss" : "text-warn"}>{Math.abs(up)}계단 {up > 0 ? "위로" : "아래로"}</span>}
      {cost !== 0 && <span className={cost < 0 ? "text-moss" : "text-warn"}>{signed(cost)}</span>}
    </span>
  );
}
