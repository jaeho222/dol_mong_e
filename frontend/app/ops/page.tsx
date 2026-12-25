import type { Metadata } from "next";
import { connection } from "next/server";
import { fromApi, type Ops } from "@/lib/api";

export const metadata: Metadata = { title: "상담 운영 현황" };

const usd = (n: number) => `$${n.toFixed(4)}`;
const num = (n: number) => n.toLocaleString("ko-KR");
const STAGE: Record<string, string> = { plan: "도구 고르기", answer: "답 쓰기" };
const REASON: Record<string, string> = {
  rate_limited: "질문이 너무 잦음",
  budget: "하루 예산 소진",
  no_answer: "근거 있는 답을 못 씀",
  agent_error: "AI 연결 오류",
};

export default async function OpsPage() {
  await connection();
  const o = await fromApi<Ops>("/ops");
  const facts: [string, string][] = [
    ["상담", `${num(o.consults)}번`],
    ["그중 AI가 답함", `${num(o.agent_consults)}번`],
    ["규칙으로 넘어감", `${num(o.fallbacks)}번`],
    ["답에서 대조한 값", `${num(o.claims_checked)}개`],
    ["근거가 없던 값", `${num(o.claims_rejected)}개`],
    ["고쳐 쓴 답", `${num(o.rewrites)}번`],
    ["뺀 줄", `${num(o.lines_dropped)}줄`],
  ];
  return (
    <main className="mx-auto max-w-[1220px] px-5 py-10">
      <h1 className="font-voice text-[32px]">상담 운영 현황</h1>
      <p className="mt-1 text-soft">최근 7일 동안 돌몽이가 근거 있는 답을 했는지 봐요. 질문과 답의 글은 저장하지 않아요.</p>
      <dl className="mt-6 grid grid-cols-2 border-t-2 border-rule sm:grid-cols-4">
        {facts.map(([k, v]) => (
          <div key={k} className="border-b border-line py-3.5">
            <dt className="text-[13px] text-mute">{k}</dt>
            <dd className="text-xl font-bold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {o.fallback_reasons.length > 0 && (
        <p className="mt-3 text-sm text-soft">
          규칙으로 넘어간 까닭: {o.fallback_reasons.map((f) => `${REASON[f.reason] ?? f.reason} ${f.count}번`).join(", ")}
        </p>
      )}

      <h2 className="mt-10 text-lg font-bold">오늘 쓴 AI 비용</h2>
      <p className="mt-1">
        <b>{usd(o.spent_today_usd)}</b> 썼어요. {usd(o.daily_budget_usd)}에 닿으면 규칙으로만 답해요.
      </p>
      <progress value={o.spent_today_usd} max={o.daily_budget_usd} aria-label="오늘 예산 사용량" className="mt-2 h-3 w-full max-w-xl accent-moss-fill" />

      <h2 className="mt-10 text-lg font-bold">단계별 AI 호출</h2>
      {o.stages.length === 0 ? (
        <p className="mt-3 rounded-lg bg-panel p-5 text-soft">아직 호출 기록이 없어요. API 키를 넣고 자유롭게 질문하면 단계별 비용과 응답 시간이 여기에 쌓여요.</p>
      ) : (
        <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="단계별 AI 호출 표">
          <table className="w-full min-w-[40rem] text-right tabular-nums">
            <thead className="border-b border-rule text-sm">
              <tr>
                {["단계", "호출", "오류", "입력 토큰", "출력 토큰", "응답 시간 중앙값", "비용"].map((h) => (
                  <th key={h} scope="col" className="py-2 first:text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {o.stages.map((s) => (
                <tr key={s.stage} className="border-b border-line">
                  <th scope="row" className="py-2.5 text-left">{STAGE[s.stage] ?? s.stage}</th>
                  <td>{num(s.calls)}</td>
                  <td className={s.errors ? "font-bold text-warn" : ""}>{num(s.errors)}</td>
                  <td>{num(s.input_tokens)}</td>
                  <td>{num(s.output_tokens)}</td>
                  <td>{num(Math.round(s.median_latency_ms))}ms</td>
                  <td>{usd(s.cost_usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-8 text-[13px] text-mute">데이터 버전 {o.data_version ?? "없음"}</p>
    </main>
  );
}
