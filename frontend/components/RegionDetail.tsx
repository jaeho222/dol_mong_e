"use client";

import type { Conditions, Evidence, Factor, RegionResult, Rehearsal } from "@/lib/api";
import { FACTOR_LABEL, INDICES, POSE } from "@/lib/config";
import { REGION_PHOTO } from "@/lib/photos";
import { dolmongSays, five, monthOf, period, seasonEvents, traitName, won } from "@/lib/text";
import { Credit, Photo } from "./Photo";
import RehearsalPlan from "./RehearsalPlan";
import Rich from "./Rich";
import { useWhy } from "./Why";

type Props = { region: RegionResult; conditions: Conditions; rank: number; total: number; rehearsal: Rehearsal | "failed" | null };

export default function RegionDetail({ region: r, conditions: c, rank, total, rehearsal }: Props) {
  const photo = REGION_PHOTO[r.region_id];
  const costs = Object.entries(r.cost.breakdown);
  const max = Math.max(...costs.map(([, v]) => v), 1);
  const left = c.budget_total ? c.budget_total - r.cost.total : null;
  const seasons = seasonEvents(monthOf(c.start_date), c.days);
  const tips = INDICES.filter(([key]) => r.indices[key]);
  const alternative = r.cost.alternatives.at(0);
  return (
    <>
      <div className="d-top">
        <figure className="d-photo">
          <Photo photo={photo} alt={photo.place} />
          <figcaption>
            <Credit photo={photo} />
          </figcaption>
        </figure>
        <div>
          <p className="d-zone">
            {r.zone} / {traitName(r)}
          </p>
          <h2 className="d-name">{r.name}</h2>
          <p className="d-score">
            조건에 맞는 정도 <b>{r.score}점</b> / 100점
          </p>
          <div className="d-price">
            <p className="lbl">
              {period(c.days)}, {c.people}명, {r.cost.tier} 기준 예상 비용
            </p>
            <p>
              <span className="amt">
                {r.cost.total.toLocaleString()}
                <small>만 원</small>
              </span>
              {left !== null && (
                <span className={`budget ${left < 0 ? "over" : "ok"}`}>
                  예산보다 {won(Math.abs(left))} {left < 0 ? "많아요" : "적어요"}
                </span>
              )}
            </p>
            <p className="range">
              실제로는 {won(r.cost.range[0])}~{won(r.cost.range[1])} 사이{c.days > 31 && `, 한 달에 ${won(r.cost.per_month)} 꼴`}
            </p>
          </div>
          <table className="bd">
            <tbody>
              {costs.map(([name, value]) => (
                <CostRow key={name} name={name} value={value} share={value / max} why={r.evidence.cost[name]} />
              ))}
            </tbody>
          </table>
          {alternative && (
            <p className="alt">
              {alternative.tier}로 구하면 숙소비가 {won(alternative.lodging)}이에요.
            </p>
          )}
          <div className="say">
            <img src={left !== null && left < 0 ? POSE.calc : POSE.done} alt="" />
            <div>
              <b className="who">돌몽이 한마디</b>
              {dolmongSays(r, rank, total).map((line) => (
                <p key={line}>
                  <Rich text={line} />
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="d-cols">
        <div>
          <h3>이 동네, 살아보면?</h3>
          <ul className="kv">
            {(Object.entries(r.living_scores) as [Factor, number][]).map(([key, v]) => (
              <ScoreRow key={key} name={FACTOR_LABEL[key]} score={v} why={r.evidence.living[key]} />
            ))}
          </ul>
          <p className="note">제주 14개 동네끼리 순위로 비교한 점수예요.</p>
        </div>
        <div>
          <h3>유의 사항</h3>
          <ul className="checks">
            {r.warnings.map((t) => (
              <Check key={t} text={t} warn />
            ))}
            {r.badges.map((t) => (
              <Check key={t} text={t} />
            ))}
            {!r.warnings.length && !r.badges.length && <li>따로 챙길 점이 없어요.</li>}
          </ul>
          {seasons.length > 0 && (
            <>
              <h3 className="sub-h">머무는 동안 제주는</h3>
              <ul className="checks">
                {seasons.map((e) => (
                  <Check key={e.text} text={e.text} warn={e.warn} mark="·" />
                ))}
              </ul>
            </>
          )}
        </div>
        {tips.length > 0 && (
          <div>
            <h3>돌몽&apos;s Tip</h3>
            <ul className="idx">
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

function CostRow({ name, value, share, why }: { name: string; value: number; share: number; why?: Evidence }) {
  const { button, box, open } = useWhy(name, why?.how, why?.data);
  return (
    <>
      <tr>
        <th scope="row">
          {name} {why && button}
        </th>
        <td>
          <div className="bar">
            <i style={{ width: `${share * 100}%` }} />
          </div>
        </td>
        <td className="v">{won(value)}</td>
      </tr>
      <tr className="ev-row" hidden={!open}>
        <td colSpan={3}>{box}</td>
      </tr>
    </>
  );
}

function ScoreRow({ name, score, why }: { name: string; score: number; why?: Evidence }) {
  const { button, box } = useWhy(name, why?.how, why?.data);
  const n = five(score);
  return (
    <li>
      <span>
        {name} {why && button}
      </span>
      <span className="s" aria-hidden>
        {[1, 2, 3, 4, 5].map((i) => (
          <i key={i} className={i <= n ? "on" : ""} />
        ))}
      </span>
      <span className="n">{n}/5</span>
      {why?.reason && <small className="why">{why.reason}</small>}
      {why && box}
    </li>
  );
}

function TipRow({ name, index }: { name: string; index: RegionResult["indices"][string] }) {
  const { button, box } = useWhy(name, undefined, index.source);
  return (
    <li className={index.tone}>
      {name} {button}
      <b>{index.value}</b>
      <small>{index.text}</small>
      {box}
    </li>
  );
}

function Check({ text, warn, mark = "✓" }: { text: string; warn?: boolean; mark?: string }) {
  return (
    <li className={warn ? "warn" : "good"}>
      <span className="m" aria-hidden>
        {warn ? "!" : mark}
      </span>
      {warn && <span className="sr-only">주의: </span>}
      {text}
    </li>
  );
}
