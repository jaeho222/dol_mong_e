"use client";

import { useEffect, useRef, useState } from "react";
import { type BudgetAlternatives, type Conditions, post, type Proposal, type Rehearsal, type Report } from "@/lib/api";
import { defaults, merge, toQuery } from "@/lib/conditions";
import { LOADER, POSE } from "@/lib/config";
import type { Photo as PhotoInfo } from "@/lib/photos";
import { summary } from "@/lib/text";
import BudgetOptions from "./BudgetOptions";
import Consult from "./Consult";
import JejuMap from "./JejuMap";
import LiveNote, { type Before } from "./LiveNote";
import Onboarding from "./Onboarding";
import { Credit } from "./Photo";
import RegionDetail from "./RegionDetail";
import RegionList from "./RegionList";
import SearchBox from "./SearchBox";

type Props = {
  initial: Report;
  initialSelected: string | null;
  initialRehearsal: Rehearsal | null;
  photo: PhotoInfo;
  agent: boolean;
  forceOnboarding: boolean;
};

export default function Planner({ initial, initialSelected, initialRehearsal, photo, agent, forceOnboarding }: Props) {
  const [form, setForm] = useState<Conditions>(initial.conditions);
  const [report, setReport] = useState(initial);
  const [before, setBefore] = useState<Before | null>(null);
  const [selected, setSelected] = useState(initialSelected);
  const [rehearsal, setRehearsal] = useState<Rehearsal | "failed" | null>(initialRehearsal);
  const [options, setOptions] = useState<BudgetAlternatives | null>(null);
  const [busy, setBusy] = useState<"loading" | "updating" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [docked, setDocked] = useState(false);
  const [nudge, setNudge] = useState(false);
  const [asking, setAsking] = useState(false);
  const latest = useRef<AbortController>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const result = useRef<HTMLElement>(null);

  const region = report.results.find((r) => r.region_id === selected) ?? report.results.at(0) ?? null;

  function show(next: Report, want: string | null = selected) {
    const keep = next.results.find((r) => r.region_id === want) ?? next.results.at(0);
    setBefore({ conditions: report.conditions, ranks: report.results.map((r) => [r.region_id, r.cost.total]) });
    setReport(next);
    setForm(next.conditions);
    setSelected(keep?.region_id ?? null);
    setError(null);
    history.replaceState(null, "", `?${toQuery(next.conditions, keep?.region_id)}${location.hash}`);
  }

  /** 버튼으로 찾으면 돌몽이 로딩을, 조건만 바꾸면 지금 목록을 흐리게 두고 다시 계산한다. */
  async function calculate(next: Conditions, want?: string | null, how: "loading" | "updating" = "updating") {
    clearTimeout(timer.current);
    latest.current?.abort();
    const mine = (latest.current = new AbortController());
    setBusy(how);
    setError(null);
    try {
      const pause = new Promise((r) => setTimeout(r, how === "loading" ? LOADER.minMs : 0));
      const [got] = await Promise.all([post<Report>("/report", next), pause]);
      if (!mine.signal.aborted) show(got, want);
    } catch (e) {
      if (!mine.signal.aborted) setError((e as Error).message);
    } finally {
      if (!mine.signal.aborted) setBusy(null);
    }
  }

  /** 조건을 만지는 동안은 기다렸다가 멈추면 다시 계산한다. */
  function change(next: Conditions) {
    setForm(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => calculate(next), 500);
  }

  function select(id: string, scroll = false) {
    setSelected(id);
    history.replaceState(null, "", `?${toQuery(report.conditions, id)}${location.hash}`);
    if (scroll) document.getElementById("detail")?.scrollIntoView({ behavior: "smooth" });
  }

  async function applyProposal(p: Proposal) {
    await calculate(merge(form, p.conditions), p.select_region_id ?? selected);
    const box = result.current;
    box?.scrollIntoView({ behavior: "smooth" });
    box?.classList.remove("flash");
    requestAnimationFrame(() => box?.classList.add("flash"));
  }

  const regionId = region?.region_id;
  const conditions = report.conditions;
  useEffect(() => {
    if (!regionId) return;
    let live = true;
    post<Rehearsal>("/rehearsal", { region_id: regionId, conditions }).then(
      (r) => live && setRehearsal(r),
      () => live && setRehearsal("failed"),
    );
    return () => void (live = false);
  }, [regionId, conditions]);

  const over = report.over_budget.length;
  useEffect(() => {
    if (!over) return;
    let live = true;
    post<BudgetAlternatives>("/budget-alternatives", conditions).then(
      (o) => live && setOptions(o),
      () => live && setOptions(null),
    );
    return () => void (live = false);
  }, [over, conditions]);

  return (
    <>
      <main>
        <section className="hero">
          <div className="hero-photo" style={{ backgroundImage: `url("${photo.src}")` }} />
          <div className="wrap hero-in">
            <h1>
              돌몽이와 함께
              <br />
              나에게 딱 맞는 제주도를 찾아봅서예!
            </h1>
            <SearchBox
              value={form}
              onChange={change}
              onSubmit={() => {
                void calculate(form, undefined, "loading");
                result.current?.scrollIntoView({ behavior: "smooth" });
              }}
            />
          </div>
          <p className="credit wrap">
            <span>
              <Credit photo={photo} />
            </span>
          </p>
          <div className="hero-wall" aria-hidden />
        </section>

        <section className="wrap result" id="result" ref={result}>
          <div className="sec-head">
            <img className="sec-pose" src={POSE.hello} alt="" width={64} height={64} />
            <h2>이 조건으로 살기 좋은 동네</h2>
            <span className="sec-sub">{summary(conditions)}</span>
            <button type="button" className="redo" onClick={() => setAsking(true)}>
              <img src={POSE.hello} alt="" className="redo-dolmong" />
              <span>돌몽이랑 다시 고르기</span>
              <svg className="redo-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M20 7v5h-5M4 17v-5h5M5.5 9A7 7 0 0 1 18 7l2 5M18.5 15A7 7 0 0 1 6 17l-2-5" />
              </svg>
            </button>
          </div>
          <LiveNote before={before} report={report} />
          {over > 0 && options?.budget === conditions.budget_total && <BudgetOptions options={options} excluded={over} />}
          <div className="result-grid">
            <RegionList
              report={report}
              before={before}
              selected={regionId}
              busy={busy}
              error={error}
              onRetry={() => calculate(form)}
              onSelect={(id) => select(id, true)}
            />
            <JejuMap results={report.results} selected={regionId} onSelect={select} />
          </div>
        </section>

        <section className="detail-band" id="detail" aria-label={region ? `${region.name} 자세히` : "고른 동네"}>
          <div className="wrap">
            {region && (
              <RegionDetail
                key={region.region_id}
                region={region}
                conditions={conditions}
                rank={report.results.indexOf(region) + 1}
                total={report.results.length}
                rehearsal={rehearsal === "failed" || rehearsal?.region_id === region.region_id ? rehearsal : null}
              />
            )}
          </div>
        </section>

        <section className="wrap about" id="about">
          <div className="about-text">
            <h2>나 돌몽이를 소개허쿠다!</h2>
            <p>제주 현무암에서 태어난 뜨거운 남자, 돌몽이수꽝. 열정 가득 돌몽이가 제주에 대해 알려 드리겟수다!</p>
            <p>돌몽이가 알려주는 금액과 점수는 제주데이터허브와 제주빅데이터센터의 공공데이터로 계산해요.</p>
          </div>
          <ul className="turn">
            {([["front", "앞"], ["three4", "비스듬히"], ["side", "옆"], ["back", "뒤"]] as const).map(([pose, name]) => (
              <li key={pose}>
                <img src={POSE[pose]} alt="" />
                {name}
              </li>
            ))}
          </ul>
        </section>
      </main>

      <Consult
        region={region}
        agent={agent}
        conditions={conditions}
        open={docked}
        nudge={nudge}
        onOpen={(open) => {
          setDocked(open);
          setNudge(false);
        }}
        onDismissNudge={() => setNudge(false)}
        onApply={applyProposal}
        names={Object.fromEntries([...report.results, ...report.over_budget].map((r) => [r.region_id, r.name]))}
      />
      <Onboarding
        requested={asking}
        force={forceOnboarding}
        onClose={() => {
          setAsking(false);
          if (!docked) setNudge(true);
        }}
        onDone={(next) => {
          show(next, null);
          requestAnimationFrame(() => result.current?.scrollIntoView());
        }}
        base={defaults()}
      />
    </>
  );
}
