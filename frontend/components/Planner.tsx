"use client";

import { useEffect, useRef, useState } from "react";
import { type BudgetAlternatives, type Conditions, post, type Proposal, type Rehearsal, type Report } from "@/lib/api";
import { defaults, merge, toQuery } from "@/lib/conditions";
import { POSE } from "@/lib/config";
import { jeju } from "@/lib/jeju";
import type { Photo as PhotoInfo } from "@/lib/photos";
import { josa, summary, won } from "@/lib/text";
import BudgetOptions from "./BudgetOptions";
import Consult from "./Consult";
import CostCompare from "./CostCompare";
import JejuMap from "./JejuMap";
import LiveNote, { type Before } from "./LiveNote";
import Onboarding from "./Onboarding";
import { Credit, Photo } from "./Photo";
import RegionDetail from "./RegionDetail";
import RegionList from "./RegionList";
import SearchBox from "./SearchBox";

type Props = {
  initial: Report;
  initialSelected: string | null;
  initialRehearsal: Rehearsal | null;
  photo: PhotoInfo;
  forceOnboarding: boolean;
};

export default function Planner({ initial, initialSelected, initialRehearsal, photo, forceOnboarding }: Props) {
  const [form, setForm] = useState<Conditions>(initial.conditions);
  const [report, setReport] = useState(initial);
  const [before, setBefore] = useState<Before | null>(null);
  const [selected, setSelected] = useState(initialSelected);
  const [rehearsal, setRehearsal] = useState(initialRehearsal);
  const [options, setOptions] = useState<BudgetAlternatives | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [docked, setDocked] = useState(false);
  const [nudge, setNudge] = useState(false);
  const [asking, setAsking] = useState(false);
  const latest = useRef<AbortController>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const result = useRef<HTMLElement>(null);

  const region = report.results.find((r) => r.region_id === selected) ?? report.results.at(0) ?? null;
  const top = report.results.at(0);

  function show(next: Report, want: string | null = selected) {
    const keep = next.results.find((r) => r.region_id === want) ?? next.results.at(0);
    setBefore({ conditions: report.conditions, ranks: report.results.map((r) => [r.region_id, r.cost.total]) });
    setReport(next);
    setForm(next.conditions);
    setSelected(keep?.region_id ?? null);
    setError(null);
    history.replaceState(null, "", `?${toQuery(next.conditions, keep?.region_id)}${location.hash}`);
  }

  async function calculate(next: Conditions, want?: string | null) {
    clearTimeout(timer.current);
    latest.current?.abort();
    const mine = (latest.current = new AbortController());
    setBusy(true);
    try {
      const got = await post<Report>("/report", next);
      if (!mine.signal.aborted) show(got, want);
    } catch (e) {
      if (!mine.signal.aborted) setError((e as Error).message);
    } finally {
      if (!mine.signal.aborted) setBusy(false);
    }
  }

  /** 조건을 만지는 동안은 기다렸다가 멈추면 다시 계산한다. */
  function change(next: Conditions) {
    setForm(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => calculate(next), 400);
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
    box?.classList.remove("settle");
    requestAnimationFrame(() => box?.classList.add("settle"));
  }

  const regionId = region?.region_id;
  const conditions = report.conditions;
  useEffect(() => {
    if (!regionId) return;
    let live = true;
    post<Rehearsal>("/rehearsal", { region_id: regionId, conditions }).then(
      (r) => live && setRehearsal(r),
      () => live && setRehearsal(null),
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
      <main className={`@container ${docked ? "dock:pr-(--dock)" : ""}`} style={{ "--dock": "clamp(360px, 30vw, 520px)" } as React.CSSProperties}>
        <section className="relative overflow-hidden bg-dusk pb-16 pt-8 text-white @4xl:pb-20 @4xl:pt-11">
          <div className="hero-shade absolute inset-0">
            <Photo photo={photo} className="size-full bg-transparent" />
          </div>
          <div className="relative mx-auto max-w-[1220px] px-5">
            <div className="flex items-end justify-between gap-4">
              <div className="pb-6">
              <h1 className="font-voice text-[27px] leading-[1.3] [text-shadow:0_1px_8px_rgb(0_0_0/0.35)] @4xl:text-[40px]">
                돌몽이와 함께
                <br />
                나에게 딱 맞는 제주도를 찾아봅서예!
              </h1>
              {top && (
                <p className="mt-1.5 font-voice text-base [text-shadow:0_1px_6px_rgb(0_0_0/0.5)] @4xl:hidden">
                  {jeju(`${josa(top.name, "이", "가")} 지금 1위예요. ${won(top.cost.total)}쯤 들어요.`)}
                </p>
              )}
              </div>
              <div className="relative z-10 -mb-2 flex shrink-0 items-end gap-3 @4xl:-mb-3">
                {top && (
                  <p className="mb-14 hidden max-w-72 rounded-xl rounded-br-sm bg-raised px-4 py-3 font-voice text-[17px] leading-snug text-ink @4xl:block">
                    {jeju(`${josa(top.name, "이", "가")} 지금 1위예요.`)}
                    <br />
                    {jeju(`${won(top.cost.total)}쯤 들어요.`)}
                  </p>
                )}
                <img src={POSE.signature} alt="" width={124} height={132} className="h-[82px] w-auto @4xl:h-[132px]" />
              </div>
            </div>
            <SearchBox
              value={form}
              onChange={change}
              onSubmit={() => {
                void calculate(form);
                result.current?.scrollIntoView({ behavior: "smooth" });
              }}
            />
            <Credit photo={photo} className="mt-2 text-white" />
          </div>
          <div aria-hidden className="batdam absolute inset-x-0 -bottom-1 h-12 @4xl:h-[60px]" />
        </section>

        <section id="result" ref={result} className="mx-auto max-w-[1220px] px-5 pb-14 pt-9">
          <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
            <img src={POSE.hello} alt="" width={61} height={64} className="dolmong h-14" />
            <h2 className="font-voice text-2xl @4xl:text-[28px]">이 조건으로 살기 좋은 동네</h2>
            <p className="text-mute">{summary(conditions)}</p>
            <button
              type="button"
              onClick={() => setAsking(true)}
              className="ml-auto flex h-12 items-center gap-2 rounded-lg border-2 border-gyul-line bg-gyul-tint pl-2 pr-4 font-bold text-gyul hover:border-gyul-fill"
            >
              <img src={POSE.done} alt="" className="dolmong h-9" />
              돌몽이랑 다시 고르기
            </button>
          </div>

          {error && (
            <p role="alert" className="mb-4 rounded-lg bg-warn-tint px-4 py-3 text-warn">
              {error}{" "}
              <button type="button" className="font-bold underline underline-offset-4" onClick={() => calculate(form)}>
                다시 계산하기
              </button>
            </p>
          )}
          <LiveNote before={before} report={report} />
          {over > 0 && options?.budget === conditions.budget_total && <BudgetOptions options={options} excluded={over} />}

          {top && region ? (
            <div
              aria-busy={busy}
              className={`grid gap-8 transition-opacity @3xl:grid-cols-2 @5xl:grid-cols-[1fr_1.02fr] @5xl:grid-rows-[auto_1fr] ${busy ? "opacity-50" : ""}`}
            >
              <JejuMap results={report.results} selected={region.region_id} onSelect={select} />
              <div className="min-w-0 @3xl:order-last @3xl:col-span-2 @5xl:order-none @5xl:col-span-1 @5xl:col-start-1 @5xl:row-span-2 @5xl:row-start-1">
                <RegionList report={report} before={before} selected={region.region_id} onSelect={(id) => select(id, true)} />
              </div>
              <CostCompare results={report.results} selected={region.region_id} onSelect={select} />
            </div>
          ) : (
            <div className="rounded-xl bg-panel p-6">
              <p className="text-lg font-bold">예산 안에 드는 동네가 없어요</p>
              <p className="mt-1 text-soft">
                가장 가까운 곳은 {report.over_budget.slice(0, 3).map((o) => `${o.name} ${won(o.total)}`).join(", ")}이에요. 예산을 늘리거나 기간을 줄여 보세요.
              </p>
            </div>
          )}
        </section>

        {region && (
          <section id="detail" className="border-t border-line bg-panel py-12" aria-label={`${region.name} 자세히`}>
            <div className="mx-auto max-w-[1220px] px-5">
              <RegionDetail
                key={region.region_id}
                region={region}
                conditions={conditions}
                rank={report.results.indexOf(region) + 1}
                total={report.results.length}
                rehearsal={rehearsal?.region_id === region.region_id ? rehearsal : null}
              />
            </div>
          </section>
        )}

        <section id="about" className="mx-auto grid max-w-[1220px] items-center gap-10 px-5 py-16 @4xl:grid-cols-2">
          <div>
            <h2 className="font-voice text-[28px]">나 돌몽이를 소개허쿠다!</h2>
            <p className="mt-3 max-w-[34em] text-base text-soft">
              제주 현무암에서 태어난 뜨거운 남자, 돌몽이수꽝. 열정 가득 돌몽이가 제주에 대해 알려 드리겟수다!
            </p>
            <p className="mt-2 max-w-[34em] text-base text-soft">
              돌몽이가 알려주는 금액과 점수는 제주데이터허브와 제주빅데이터센터의 공공데이터로 계산해요.
            </p>
          </div>
          <ul className="grid grid-cols-4 items-end gap-3 text-center text-[13px] text-mute">
            {([["front", "앞"], ["three4", "비스듬히"], ["side", "옆"], ["back", "뒤"]] as const).map(([pose, name]) => (
              <li key={pose}>
                <img src={POSE[pose]} alt="" loading="lazy" className="dolmong mx-auto mb-1.5 max-h-36" />
                {name}
              </li>
            ))}
          </ul>
        </section>
      </main>

      <Consult
        region={region}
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
