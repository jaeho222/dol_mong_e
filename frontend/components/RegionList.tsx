"use client";

import { useState } from "react";
import type { Report } from "@/lib/api";
import { REGION_PHOTO } from "@/lib/photos";
import { closeToTop, josa, period, traitName, won } from "@/lib/text";
import type { Before } from "./LiveNote";
import Loader from "./Loader";
import { Photo } from "./Photo";

const FIRST = 7;

type Props = {
  report: Report;
  before: Before | null;
  selected?: string;
  busy: "loading" | "updating" | null;
  error: string | null;
  onRetry: () => void;
  onSelect: (id: string) => void;
};

export default function RegionList({ report, before, selected, busy, error, onRetry, onSelect }: Props) {
  const [all, setAll] = useState(false);
  if (error) {
    return (
      <ol className="list">
        <li className="empty" role="alert">
          추천을 계산하지 못했어요. {error} <button onClick={onRetry}>다시 계산하기</button>
        </li>
      </ol>
    );
  }
  if (busy === "loading") {
    return (
      <ol className="list">
        <li>
          <Loader />
        </li>
      </ol>
    );
  }
  const { results, over_budget } = report;
  if (!results.length) {
    return (
      <ol className="list">
        <li className="empty">
          예산 안에 드는 동네가 없어요. 예산을 늘리거나 기간을 줄여 보세요.
          <br />
          가장 가까운 곳: {over_budget.slice(0, 3).map((o) => `${o.name} ${won(o.total)}`).join(", ")}
        </li>
      </ol>
    );
  }
  const near = closeToTop(results);
  return (
    <div>
      <ol className={`list ${busy ? "updating" : ""}`} aria-busy={!!busy}>
        {(all ? results : results.slice(0, FIRST)).map((r, i) => (
          <li key={r.region_id}>
            <button type="button" className="row" aria-current={r.region_id === selected} onClick={() => onSelect(r.region_id)}>
              <span className="thumb">
                <Photo photo={REGION_PHOTO[r.region_id]} />
                <span className="rk">{i + 1}</span>
              </span>
              <span>
                <span className="row-name">{r.name}</span>
                <span className="row-meta">
                  {r.zone}, {traitName(r)}
                </span>
                <span className="row-tags">
                  {r.badges.slice(0, 2).map((b) => (
                    <span key={b} className="tag">{b}</span>
                  ))}
                  {r.warnings.slice(0, 1).map((w) => (
                    <span key={w} className="tag warn">{w}</span>
                  ))}
                </span>
              </span>
              <span className="row-price">
                <b>{won(r.cost.total)}</b>
                <span>{period(report.conditions.days)} 예상</span>
                <Moved before={before} id={r.region_id} rank={i + 1} total={r.cost.total} />
              </span>
            </button>
          </li>
        ))}
        {results.length > FIRST && !all && (
          <li>
            <button type="button" className="more" onClick={() => setAll(true)}>
              나머지 {results.length - FIRST}곳 더 보기
            </button>
          </li>
        )}
      </ol>
      {near.length > 0 && (
        <p className="note">
          {josa(near.map((r) => r.name).join(", "), "은", "는")} 1위와 5점 안쪽이에요. 숙소비가 조금만 달라져도 순위가 바뀔 수 있어요.
        </p>
      )}
    </div>
  );
}

function Moved({ before, id, rank, total }: { before: Before | null; id: string; rank: number; total: number }) {
  if (!before) return null;
  const at = before.ranks.findIndex(([r]) => r === id);
  if (at < 0) return <em className="dl new">새로 들어옴</em>;
  const up = at + 1 - rank;
  const cost = total - before.ranks[at][1];
  return (
    <>
      {up !== 0 && <em className={`dl ${up > 0 ? "up" : "down"}`}>{up > 0 ? "▲" : "▼"}{Math.abs(up)}</em>}
      {cost !== 0 && <em className={`dl ${cost < 0 ? "up" : "down"}`}>{cost > 0 ? "+" : ""}{cost.toLocaleString()}만 원</em>}
    </>
  );
}
