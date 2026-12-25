"use client";

import type { Conditions, Evidence, Factor, RegionResult, Rehearsal } from "@/lib/api";
import { FACTOR_LABEL, INDICES, POSE } from "@/lib/config";
import { REGION_PHOTO } from "@/lib/photos";
import { dolmongSays, five, monthOf, period, seasonEvents, traitName, won } from "@/lib/text";
import { Credit, Photo } from "./Photo";
import RehearsalPlan from "./RehearsalPlan";
import Rich from "./Rich";
import { useWhy } from "./Why";

type Props = { region: RegionResult; conditions: Conditions; rank: number; total: number; rehearsal: Rehearsal | null };

const heading = "border-b-2 border-rule pb-2 text-[17px] font-bold";

export default function RegionDetail({ region: r, conditions: c, rank, total, rehearsal }: Props) {
  const photo = REGION_PHOTO[r.region_id];
  const costs = Object.entries(r.cost.breakdown);
  const max = Math.max(...costs.map(([, v]) => v), 1);
  const left = c.budget_total ? c.budget_total - r.cost.total : null;
  const seasons = seasonEvents(monthOf(c.start_date), c.days);
  const tips = INDICES.filter(([key]) => r.indices[key]);
  return (
    <>
      <div className="grid gap-x-9 gap-y-5 @4xl:grid-cols-[1.1fr_1fr] @4xl:grid-rows-[auto_1fr]">
        <div>
          <Photo photo={photo} alt={photo?.place} className="aspect-[16/10] w-full rounded-xl" />
          {photo && <Credit photo={photo} className="mt-1.5 text-mute" />}
        </div>
        <div className="@4xl:row-span-2">
          <p className="text-sm text-mute">{r.zone}, {traitName(r)}</p>
          <h2 className="font-voice text-[34px] leading-tight">{r.name}</h2>
          <p className="mt-1.5 text-soft">
            조건에 맞는 정도 <b className="text-moss">{r.score}점</b> (100점 만점)
          </p>
          <div className="mt-5 border-t border-line pt-5">
            <p className="text-sm text-soft">
              {period(c.days)}, {c.people}명, {r.cost.tier} 기준 예상 비용
            </p>
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="text-[34px] font-extrabold tabular-nums tracking-tight">
                {r.cost.total.toLocaleString()}
                <span className="ml-0.5 text-lg">만 원</span>
              </span>
              {left !== null && (
                <span className={`text-sm font-bold ${left < 0 ? "text-warn" : "text-moss"}`}>
                  예산보다 {won(Math.abs(left))} {left < 0 ? "많아요" : "적어요"}
                </span>
              )}
            </p>
            <p className="text-sm text-mute">
              추정치라 {won(r.cost.range[0])}에서 {won(r.cost.range[1])} 사이로 보세요.
              {c.days > 31 && ` 한 달에 ${won(r.cost.per_month)} 꼴이에요.`}
            </p>
          </div>
          <ul className="mt-4 grid gap-3">
            {costs.map(([name, value], i) => (
              <CostRow key={name} name={name} value={value} share={value / max} first={i === 0} why={r.evidence.cost[name]} />
            ))}
          </ul>
          {r.cost.alternatives.map((a) => (
            <p key={a.tier} className="mt-3 text-sm text-soft">
              {a.tier}로 구하면 숙소비가 {won(a.lodging)}이에요.
            </p>
          ))}
          {r.cost.assumptions.length > 1 && (
            <p className="mt-3 text-[13px] text-mute">계산에 넣은 가정: {r.cost.assumptions.slice(1).join(", ")}</p>
          )}
        </div>
          <div className="flex self-start @4xl:col-start-1 items-start gap-3 rounded-xl border border-line bg-raised px-4 py-4">
            <img src={left !== null && left < 0 ? POSE.calc : POSE.done} alt="" className="dolmong h-16" />
            <div>
              <h3 className="text-[13px] font-bold text-moss">돌몽이 한마디</h3>
              {dolmongSays(r, rank, total).map((line) => (
                <p key={line} className="mt-0.5 font-voice text-[17px]">
                  <Rich text={line} />
                </p>
              ))}
            </div>
          </div>
      </div>

      <div className="mt-11 grid gap-9 @4xl:grid-cols-3">
        <div>
          <h3 className={heading}>이 동네, 살아보면?</h3>
          <ul>
            {(Object.entries(r.living_scores) as [Factor, number][]).map(([key, v]) => (
              <ScoreRow key={key} name={FACTOR_LABEL[key]} score={v} why={r.evidence.living[key]} />
            ))}
          </ul>
          <p className="mt-2 text-[13px] text-mute">제주 14개 동네끼리 순위로 비교한 점수예요.</p>
        </div>
        <div>
          <h3 className={heading}>유의 사항</h3>
          <Checks items={[...r.warnings.map((t) => ({ text: t, warn: true })), ...r.badges.map((t) => ({ text: t }))]} none="따로 챙길 점이 없어요." />
          {seasons.length > 0 && (
            <>
              <h3 className={`mt-7 ${heading}`}>머무는 동안 제주는</h3>
              <Checks items={seasons} none="" />
            </>
          )}
        </div>
        {tips.length > 0 && (
          <div>
            <h3 className={heading}>돌몽&apos;s Tip</h3>
            <ul>
              {tips.map(([key, name]) => (
                <TipRow key={key} name={name} index={r.indices[key]} />
              ))}
            </ul>
          </div>
        )}
      </div>
      <RehearsalPlan name={r.name} plan={rehearsal} />
    </>
  );
}

function CostRow({ name, value, share, first, why }: { name: string; value: number; share: number; first: boolean; why?: Evidence }) {
  const { button, box } = useWhy(name, why?.how, why?.data);
  return (
    <li>
      <div className="grid grid-cols-[7.4rem_1fr_5.2rem] items-center gap-3">
        <span className="text-soft">
          {name}
          {why && button}
        </span>
        <span className="h-2 overflow-hidden rounded-full bg-track">
          <i className={`block h-full rounded-full ${first ? "bg-moss-fill" : "bg-cta"}`} style={{ width: `${share * 100}%` }} />
        </span>
        <b className="text-right tabular-nums">{won(value)}</b>
      </div>
      <div className="mt-1.5 empty:hidden">{box}</div>
    </li>
  );
}

function ScoreRow({ name, score, why }: { name: string; score: number; why?: Evidence }) {
  const { button, box } = useWhy(name, why?.how, why?.data);
  const n = five(score);
  return (
    <li className="border-b border-line py-2.5">
      <div className="grid grid-cols-[6.4rem_1fr_2.2rem] items-center gap-2.5">
        <span>
          {name}
          {why && button}
        </span>
        <span aria-hidden className="grid grid-cols-5 gap-[3px]">
          {[1, 2, 3, 4, 5].map((i) => (
            <i key={i} className={`h-2 rounded-xs ${i <= n ? "bg-moss-fill" : "bg-track"}`} />
          ))}
        </span>
        <span className="text-right text-sm tabular-nums text-soft">{n}/5</span>
      </div>
      {why?.reason && <p className="mt-0.5 text-[13px] text-soft">{why.reason}</p>}
      <div className="mt-1.5 empty:hidden">{box}</div>
    </li>
  );
}

function TipRow({ name, index }: { name: string; index: RegionResult["indices"][string] }) {
  const { button, box } = useWhy(name, undefined, index.source);
  return (
    <li className="border-b border-line py-2.5">
      <div className="flex justify-between gap-3">
        <span>
          {name}
          {button}
        </span>
        <b className={index.tone === "warn" ? "text-warn" : "text-moss"}>{index.value}</b>
      </div>
      <p className="mt-0.5 text-[13px] text-soft">{index.text}</p>
      <div className="mt-1.5">{box}</div>
    </li>
  );
}

function Checks({ items, none }: { items: { text: string; warn?: boolean }[]; none: string }) {
  if (!items.length) return <p className="py-2.5 text-soft">{none}</p>;
  return (
    <ul>
      {items.map((i) => (
        <li key={i.text} className="flex gap-2 border-b border-line py-2.5">
          <span aria-hidden className={`w-4 shrink-0 text-center font-extrabold ${i.warn ? "text-warn" : "text-moss"}`}>
            {i.warn ? "!" : "✓"}
          </span>
          {i.warn && <span className="sr-only">주의:</span>}
          {i.text}
        </li>
      ))}
    </ul>
  );
}
