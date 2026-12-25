"use client";

import { useEffect, useRef, useState } from "react";
import { type Conditions, post, type Report } from "@/lib/api";
import { startMonths } from "@/lib/conditions";
import { LOADER, ONBOARDING, POSE, type Pose } from "@/lib/config";
import { jeju } from "@/lib/jeju";
import { REGION_PHOTO } from "@/lib/photos";
import { monthOf, period, seasonEvents, summary, traitName, won } from "@/lib/text";
import Loader from "./Loader";
import { Photo } from "./Photo";
import Rich from "./Rich";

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
      className="ob"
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
      <div className="ob-main">
        <div className="ob-hero ob-wait">
          <Loader name={name} />
        </div>
      </div>
    );
  }
  if (phase.at === "failed") {
    return (
      <Screen next={{ text: "본 화면으로", onClick: onClose }}>
        <Stand pose="calc" title="계산하지 못했어요" sub={`${phase.message} 본 화면에서 조건을 직접 넣어도 돼요.`} />
      </Screen>
    );
  }
  if (phase.at === "found") {
    const { report } = phase;
    if (report.results.length) {
      return (
        <Screen next={{ text: "전체 동네 비교하기", onClick: () => finish(report) }}>
          <Found report={report} name={name} />
        </Screen>
      );
    }
    const near = report.over_budget.at(0);
    const budgetAt = ONBOARDING.findIndex((s) => s.type === "choice" && s.options.some((o) => "budget_total" in o.set));
    const again = () => {
      setPhase({ at: "asking" });
      go(budgetAt);
    };
    return (
      <Screen next={{ text: "예산 다시 고르기", onClick: again }}>
        <Stand
          pose="calc"
          title="예산 안에 드는 동네가 없어요"
          sub={`${near ? `제일 가까운 곳은 ${near.name}, ${won(near.total)}이에요. ` : ""}예산을 조금 늘려 볼까요?`}
        />
      </Screen>
    );
  }

  const next: NextProps =
    step.type === "ready"
      ? { text: step.cta, onClick: find }
      : step.type === "intro"
        ? { text: step.cta, onClick: () => go(i + 1) }
        : {
            text: step.type === "name" && !name ? "건너뛰고 계속" : "계속",
            disabled: step.type !== "name" && picks[i] === undefined,
            onClick: () => go(i + 1),
          };

  /** 답은 숫자 키로도 고른다. */
  function onKeyDown(e: React.KeyboardEvent) {
    if (step.type !== "choice") return;
    const o = step.options[Number(e.key) - 1];
    if (o) choose(Number(e.key) - 1, o.react ?? step.react);
  }

  return (
    <div style={{ display: "contents" }} onKeyDown={onKeyDown}>
      <div className="ob-top">
        <button type="button" className="ob-back" aria-label="이전 질문" style={i ? undefined : { visibility: "hidden" }} onClick={() => go(i - 1)}>
          ‹
        </button>
        <div className="ob-bar" role="progressbar" aria-label="진행" aria-valuenow={answered} aria-valuemax={QUESTIONS}>
          <i style={{ width: `${Math.min(100, (answered / QUESTIONS) * 100)}%` }} />
        </div>
        <button type="button" className="ob-skip" onClick={onClose}>
          건너뛰기
        </button>
      </div>
      <Screen next={next}>
        {step.type === "intro" || step.type === "ready" ? (
          <Stand pose={step.pose} title={jeju(step.say)} sub={step.sub && jeju(step.sub)} chips={step.type === "ready" ? chips(chosen) : undefined} />
        ) : (
          <>
            <Speech key={`${i}${reaction}`} pose={step.pose} bump={!!reaction} sub={reaction ? undefined : step.sub}>
              {step.type === "name" && name ? jeju(`${name}님, 반가워요!`) : jeju(reaction ?? step.say)}
            </Speech>
            {step.type === "name" && (
              <input
                className="ob-name"
                value={String(picks[i] ?? "")}
                maxLength={12}
                autoComplete="nickname"
                placeholder="이름이나 별명"
                aria-label="부를 이름"
                onChange={(e) => setPicks({ ...picks, [i]: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && go(i + 1)}
              />
            )}
            {step.type === "month" && (
              <div className="ob-opts grid">
                {startMonths().map((m) => {
                  const event = seasonEvents(monthOf(m), 30).find((e) => !e.warn);
                  const react = event ? `${monthOf(m)}월이면 ${event.text}이우다!` : "좋아요, 그때 맞춰 준비해 보쿠다.";
                  return (
                    <button key={m} type="button" className={`ob-opt ${picks[i] === m ? "on" : ""}`} aria-pressed={picks[i] === m} onClick={() => choose(m, react)}>
                      <span className="txt">
                        <b>{monthOf(m)}월</b>
                        <span>{m.slice(0, 4)}년</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {step.type === "choice" && (
              <div className="ob-opts">
                {step.options.map((o, k) => (
                  <button
                    key={o.label}
                    type="button"
                    className={`ob-opt ${picks[i] === k ? "on" : ""}`}
                    aria-pressed={picks[i] === k}
                    onClick={() => choose(k, o.react ?? step.react)}
                  >
                    <span className="key" aria-hidden>
                      {k + 1}
                    </span>
                    <span className="txt">
                      <b>{o.label}</b>
                      {o.sub && <span>{o.sub}</span>}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </Screen>
    </div>
  );
}

function chips(c: Conditions): string[] {
  return [...summary({ ...c, budget_total: null }).split(", "), c.budget_total ? `예산 ${won(c.budget_total)}` : "예산 상관없음"];
}

type NextProps = { text: string; disabled?: boolean; onClick: () => void };

function Screen({ children, next }: { children: React.ReactNode; next: NextProps }) {
  return (
    <>
      <div className="ob-main">{children}</div>
      <div className="ob-foot">
        <button type="button" className="ob-next" disabled={next.disabled} onClick={next.onClick}>
          {next.text}
        </button>
      </div>
    </>
  );
}

function Speech({ pose, bump, sub, children }: { pose: Pose; bump?: boolean; sub?: string; children: React.ReactNode }) {
  return (
    <div className="ob-q">
      <img className={`ob-pose ${bump ? "bump" : ""}`} src={POSE[pose]} alt="" />
      <div className="ob-bubble" aria-live="polite">
        <h2 className="ob-say">{children}</h2>
        {sub && <p className="ob-sub">{jeju(sub)}</p>}
      </div>
    </div>
  );
}

/** 돌몽이가 밭담 위에 서 있는 화면 */
function Stand({ pose, title, sub, chips: items }: { pose: Pose; title: string; sub?: string; chips?: string[] }) {
  return (
    <div className="ob-hero">
      <div className="ob-stage">
        <img className="ob-pose big" src={POSE[pose]} alt="" />
        <div className="ob-wall" />
      </div>
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
      {items && (
        <ul className="ob-sum">
          {items.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Found({ report, name }: { report: Report; name: string }) {
  const [top, ...others] = report.results;
  const c = report.conditions;
  const photo = REGION_PHOTO[top.region_id];
  const events = seasonEvents(monthOf(c.start_date), c.days);
  const line = `찾았어요! 우리랑 제일 잘 맞는 동네는 **${top.name}**예요. 귤 하나 드릴게요!`;
  return (
    <div className="ob-reveal">
      <Speech pose="signature">
        {name && `${name}님, `}
        <Rich text={jeju(line)} />
      </Speech>
      <article className="ob-card">
        <div className="ob-photo">
          <Photo photo={photo} alt={photo.place} />
          <span>추천 1위</span>
        </div>
        <div className="ob-card-body">
          <p className="ob-trait">{traitName(top)}</p>
          <h3>
            {top.name} <small>{top.zone}</small>
          </h3>
          <p className="ob-cost">
            <b>{won(top.cost.total)}</b> {period(c.days)} 예상
            {c.budget_total && <span>예산보다 {won(c.budget_total - top.cost.total)} 적어요</span>}
          </p>
          {events.length > 0 && (
            <>
              <p className="ob-ev-h">머무는 동안 제주는</p>
              <ul className="ob-ev">
                {events.map((e) => (
                  <li key={e.text} className={e.warn ? "warn" : ""}>
                    {e.text}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </article>
      {others.length > 0 && (
        <ol className="ob-more">
          {others.slice(0, 2).map((r, k) => (
            <li key={r.region_id}>
              <i>{k + 2}</i>
              <b>{r.name}</b>
              <span>{traitName(r)}</span>
              <em>{won(r.cost.total)}</em>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
