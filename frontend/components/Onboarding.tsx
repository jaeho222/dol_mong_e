"use client";

import { useEffect, useRef, useState } from "react";
import { type Conditions, post, type Report } from "@/lib/api";
import { startMonths } from "@/lib/conditions";
import { LOADER, ONBOARDING, POSE, type Pose } from "@/lib/config";
import { jeju } from "@/lib/jeju";
import { REGION_PHOTO } from "@/lib/photos";
import { josa, monthOf, period, seasonEvents, summary, traitName, won } from "@/lib/text";
import Loader from "./Loader";
import { Photo } from "./Photo";

const SEEN = "dolmong.onboarded";
const NAME = "dolmong.name";
const QUESTIONS = ONBOARDING.filter((s) => s.type !== "intro" && s.type !== "ready").length;

type Props = {
  requested: boolean;
  force: boolean;
  base: Conditions;
  onClose: () => void;
  onDone: (report: Report) => void;
};
type Phase = { at: "asking" } | { at: "finding" } | { at: "found"; report: Report } | { at: "failed"; message: string };

/** 저장소가 막힌 브라우저에서도 화면은 떠야 한다. */
const remember = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};
const recall = (key: string, fallback = "") => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback || "1";
  }
};

export default function Onboarding({ requested, force, base, onClose, onDone }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [run, setRun] = useState(0);

  useEffect(() => {
    // 처음 온 사람에게 한 번. 조건이 담긴 주소로 들어왔으면 그 리포트를 바로 보여 준다.
    const shared = new URLSearchParams(location.search).has("days");
    if (requested || force || (!recall(SEEN) && !shared)) dialog.current?.showModal();
  }, [requested, force]);

  return (
    <dialog
      ref={dialog}
      aria-label="돌몽이와 동네 고르기"
      onClose={() => {
        remember(SEEN, "1");
        setRun((n) => n + 1);
        onClose();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-paper text-ink open:flex open:flex-col"
    >
      <Questions key={run} base={base} onClose={() => dialog.current?.close()} onDone={onDone} />
    </dialog>
  );
}

function Questions({ base, onClose, onDone }: { base: Conditions; onClose: () => void; onDone: (r: Report) => void }) {
  const [i, setI] = useState(0);
  const [picks, setPicks] = useState<Record<number, number | string>>({});
  const [phase, setPhase] = useState<Phase>({ at: "asking" });
  const [reaction, setReaction] = useState<string | null>(null);
  const step = ONBOARDING[i];
  const nameAt = ONBOARDING.findIndex((s) => s.type === "name");
  const name = String(picks[nameAt] ?? "").trim();
  const answered = ONBOARDING.slice(0, i).filter((s) => s.type !== "intro").length;

  const chosen: Conditions = ONBOARDING.reduce((c, s, k) => {
    const pick = picks[k];
    if (pick === undefined) return c;
    if (s.type === "month") return { ...c, start_date: String(pick) };
    if (s.type === "choice") return { ...c, ...s.options[Number(pick)].set };
    return c;
  }, base);

  function go(n: number) {
    setReaction(null);
    setI(n);
  }

  function choose(value: number | string, react?: string) {
    setPicks({ ...picks, [i]: value });
    setReaction(react ?? null);
  }

  async function find() {
    if (name) remember(NAME, name);
    setPhase({ at: "finding" });
    try {
      // 결과가 바로 와도 세 장면은 한 번씩 보여 준다
      const pause = new Promise((r) => setTimeout(r, LOADER.frameMs * LOADER.frames.length));
      const [report] = await Promise.all([post<Report>("/report", chosen), pause]);
      setPhase({ at: "found", report });
    } catch (e) {
      setPhase({ at: "failed", message: (e as Error).message });
    }
  }

  function finish(report: Report) {
    onDone(report);
    onClose();
  }

  if (phase.at === "finding") {
    return (
      <div className="grid flex-1 place-items-center p-6">
        <Loader name={name} />
      </div>
    );
  }
  if (phase.at === "failed") {
    return (
      <Screen foot={<Next onClick={onClose}>본 화면으로</Next>}>
        <Stand pose="calc" title="계산하지 못했어요" sub={`${phase.message} 본 화면에서 조건을 직접 넣어도 돼요.`} />
      </Screen>
    );
  }
  if (phase.at === "found") {
    const { report } = phase;
    const top = report.results.at(0);
    if (!top) {
      const near = report.over_budget.at(0);
      const budgetAt = ONBOARDING.findIndex((s) => s.type === "choice" && s.options.some((o) => "budget_total" in o.set));
      return (
        <Screen
          foot={
            <Next
              onClick={() => {
                setPhase({ at: "asking" });
                go(budgetAt);
              }}
            >
              예산 다시 고르기
            </Next>
          }
        >
          <Stand
            pose="calc"
            title="예산 안에 드는 동네가 없어요"
            sub={near ? `제일 가까운 곳은 ${near.name}, ${won(near.total)}이에요. 예산을 조금 늘려 볼까요?` : "예산을 조금 늘려 볼까요?"}
          />
        </Screen>
      );
    }
    return (
      <Screen foot={<Next onClick={() => finish(report)}>전체 동네 비교하기</Next>}>
        <Found report={report} name={name} />
      </Screen>
    );
  }

  const next =
    step.type === "ready" ? (
      <Next onClick={find}>{step.cta}</Next>
    ) : step.type === "intro" ? (
      <Next onClick={() => go(i + 1)}>{step.cta}</Next>
    ) : (
      <Next disabled={step.type !== "name" && picks[i] === undefined} onClick={() => go(i + 1)}>
        {step.type === "name" && !name ? "건너뛰고 계속" : "계속"}
      </Next>
    );

  return (
    <>
      <div className="mx-auto flex w-full max-w-[760px] items-center gap-4 px-4 pt-5">
        <button type="button" onClick={() => go(i - 1)} aria-label="이전 질문" className={`size-10 text-3xl leading-none text-mute ${i ? "" : "invisible"}`}>
          ‹
        </button>
        <div role="progressbar" aria-label="진행" aria-valuenow={answered} aria-valuemax={QUESTIONS} className="h-3 flex-1 overflow-hidden rounded-full bg-track">
          <div className="h-full rounded-full bg-moss-fill transition-[width] duration-300" style={{ width: `${Math.min(100, (answered / QUESTIONS) * 100)}%` }} />
        </div>
        <button type="button" onClick={onClose} className="h-10 font-semibold text-soft underline-offset-4 hover:underline">
          건너뛰기
        </button>
      </div>
      <Screen foot={next}>
        {step.type === "intro" || step.type === "ready" ? (
          <Stand pose={step.pose} title={jeju(step.say)} sub={step.sub ? jeju(step.sub) : summary(chosen)} />
        ) : (
          <>
            <Speech key={`${i}${reaction}`} pose={step.pose} nod={!!reaction}>
              <h2 className="font-voice text-[21px] leading-snug">
                {step.type === "name" && name ? `${name}님, ${jeju("반가워요!")}` : jeju(reaction ?? step.say)}
              </h2>
              {step.sub && !reaction && <p className="mt-1 text-soft">{jeju(step.sub)}</p>}
            </Speech>
            {step.type === "name" && (
              <input
                value={String(picks[i] ?? "")}
                maxLength={12}
                autoComplete="nickname"
                aria-label="부를 이름"
                placeholder="이름이나 별명"
                onChange={(e) => setPicks({ ...picks, [i]: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && go(i + 1)}
                className="h-14 w-full rounded-xl border-2 border-line bg-raised px-4 text-lg font-semibold placeholder:text-mute"
              />
            )}
            {step.type === "month" && (
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {startMonths().map((m) => {
                  const event = seasonEvents(monthOf(m), 30).find((e) => !e.warn);
                  return (
                    <Option
                      key={m}
                      on={picks[i] === m}
                      label={`${monthOf(m)}월`}
                      sub={`${m.slice(0, 4)}년`}
                      center
                      onClick={() => choose(m, event ? `${monthOf(m)}월이면 ${event.text}이우다!` : "좋수다, 그때 맞춰 준비해 보쿠다.")}
                    />
                  );
                })}
              </div>
            )}
            {step.type === "choice" && (
              <div className="grid gap-2.5">
                {step.options.map((o, k) => (
                  <Option key={o.label} on={picks[i] === k} label={o.label} sub={o.sub} onClick={() => choose(k, o.react ?? step.react)} />
                ))}
              </div>
            )}
          </>
        )}
      </Screen>
    </>
  );
}

function Screen({ children, foot }: { children: React.ReactNode; foot: React.ReactNode }) {
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[640px] px-4 py-6">{children}</div>
      </div>
      <div className="border-t-2 border-line p-4">
        <div className="mx-auto max-w-[640px]">{foot}</div>
      </div>
    </>
  );
}

function Next({ children, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className="h-[52px] w-full rounded-xl bg-cta text-[17px] font-bold text-on-cta hover:bg-cta-hover disabled:bg-track disabled:text-soft"
    >
      {children}
    </button>
  );
}

function Option({ on, label, sub, center, onClick }: { on: boolean; label: string; sub?: string; center?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`rounded-xl border-2 border-b-4 px-4 py-3 ${center ? "text-center" : "text-left"} ${on ? "border-moss-fill bg-moss-tint" : "border-line bg-raised hover:bg-panel"}`}
    >
      <b className="block text-base">{label}</b>
      {sub && <span className="block text-sm text-mute">{sub}</span>}
    </button>
  );
}

function Speech({ pose, nod, children }: { pose: Pose; nod?: boolean; children: React.ReactNode }) {
  return (
    <div className="mb-6 flex items-end gap-3.5">
      <img src={POSE[pose]} alt="" className={`dolmong w-[84px] shrink-0 sm:w-[110px] ${nod ? "nod" : ""}`} />
      <div aria-live="polite" className="mb-4 rounded-xl rounded-bl-none border-2 border-line px-4 py-3.5">
        {children}
      </div>
    </div>
  );
}

/** 돌몽이가 밭담 위에 서 있는 화면 */
function Stand({ pose, title, sub }: { pose: Pose; title: string; sub: string }) {
  return (
    <div className="grid justify-items-center gap-3 pt-[4vh] text-center">
      <div className="grid w-[min(300px,100%)] justify-items-center">
        <img src={POSE[pose]} alt="" className="dolmong relative z-10 -mb-8 h-[200px]" />
        <div aria-hidden className="batdam h-[78px] w-full" />
      </div>
      <h2 className="max-w-[18em] font-voice text-[26px] leading-snug sm:text-[30px]">{title}</h2>
      <p className="max-w-[28em] text-base text-soft">{sub}</p>
    </div>
  );
}

function Found({ report, name }: { report: Report; name: string }) {
  const [top, ...others] = report.results;
  const c = report.conditions;
  const left = c.budget_total ? c.budget_total - top.cost.total : null;
  const events = seasonEvents(monthOf(c.start_date), c.days);
  return (
    <>
      <Speech pose="signature">
        <h2 className="font-voice text-[21px] leading-snug">
          {name && `${name}님, `}
          {jeju(`찾았어요! 우리랑 제일 잘 맞는 동네는 ${josa(top.name, "이에요", "예요")}. 귤 하나 드릴게요!`)}
        </h2>
      </Speech>
      <article className="overflow-hidden rounded-xl border-2 border-line bg-raised">
        <div className="relative">
          <Photo photo={REGION_PHOTO[top.region_id]} className="aspect-[2/1] w-full" />
          <span className="absolute left-0 top-0 rounded-br-lg bg-gyul-fill px-3 py-1 font-bold text-on-gyul">추천 1위</span>
        </div>
        <div className="p-5">
          <p className="text-sm font-bold text-moss">{traitName(top)}</p>
          <h3 className="font-voice text-[30px] leading-tight">{top.name}</h3>
          <p className="mt-1 text-soft">
            {period(c.days)} 예상 <b className="text-[22px] text-ink">{won(top.cost.total)}</b>
            {left !== null && <span className="ml-2 font-bold text-moss">예산보다 {won(left)} 적어요</span>}
          </p>
          {events.length > 0 && (
            <>
              <p className="mt-4 text-sm font-bold">머무는 동안 제주는</p>
              <ul className="mt-1 text-sm text-soft">
                {events.map((e) => (
                  <li key={e.text} className={e.warn ? "text-warn" : ""}>{e.text}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      </article>
      <ol start={2} className="mt-3">
        {others.slice(0, 2).map((r, k) => (
          <li key={r.region_id} className="flex items-baseline gap-2 border-b border-line px-1.5 py-2.5">
            <span className="w-5 font-bold text-mute">{k + 2}</span>
            <b>{r.name}</b>
            <span className="min-w-0 flex-1 text-sm text-mute">{traitName(r)}</span>
            <b className="whitespace-nowrap tabular-nums">{won(r.cost.total)}</b>
          </li>
        ))}
      </ol>
    </>
  );
}
