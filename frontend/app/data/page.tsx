import type { Metadata } from "next";
import { connection } from "next/server";
import { fromApi, type Method } from "@/lib/api";
import { POSE } from "@/lib/config";

export const metadata: Metadata = {
  title: "데이터와 계산식",
  description: "비용과 점수를 어떤 데이터로 어떻게 계산했는지, 어디까지가 가정인지 적어 두었어요.",
};

const head = "border-b-2 border-rule pb-2 font-voice text-2xl";
const STATE_NOTE = { 가정: "가이드와 기사를 보고 정한 값", 표본: "한 시점의 평균", 실거래: "신고된 거래로 계산" };

export default async function DataPage() {
  await connection();
  const m = await fromApi<Method>("/method");
  const used = m.sources.filter((s) => s.used_for);
  const rest = m.sources.filter((s) => !s.used_for);
  return (
    <main className="mx-auto max-w-[1220px] px-5 py-10">
      <div className="flex items-end gap-4">
        <img src={POSE.calc} alt="" className="dolmong h-24" />
        <div>
          <h1 className="font-voice text-[32px]">데이터와 계산식</h1>
          <p className="text-soft">
            아래 숫자는 지금 계산에 쓰는 값을 그대로 불러온 거예요. 합계는 앞뒤로 {m.range_percent}%의 범위를 함께 보여 줘요.
          </p>
        </div>
      </div>

      <section className="mt-8 rounded-xl border border-gyul-line bg-gyul-tint px-5 py-4">
        <h2 className="font-bold">먼저 알아 두세요</h2>
        <ul className="mt-1.5 grid list-disc gap-1 pl-5">
          {m.limits.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </section>

      <section className="mt-12">
        <h2 className={head}>비용은 이렇게 더해요</h2>
        {m.costs.map((c) => (
          <div key={c.name} className="grid gap-x-8 gap-y-2 border-b border-line py-5 md:grid-cols-[13rem_1fr]">
            <div>
              <h3 className="text-[17px] font-bold">{c.name}</h3>
              <p className={`text-[13px] ${c.state === "가정" ? "text-gyul" : "text-moss"}`}>
                {c.state}, {STATE_NOTE[c.state]}
              </p>
            </div>
            <div>
              <p>{c.formula}</p>
              <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                {c.values.map(([k, v]) => (
                  <div key={k} className="flex gap-1.5">
                    <dt className="text-mute">{k}</dt>
                    <dd className="font-bold tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-[13px] text-mute">{c.basis}</p>
            </div>
          </div>
        ))}
      </section>

      <section className="mt-12">
        <h2 className={head}>점수는 이렇게 매겨요</h2>
        <ul className="mt-3 grid list-disc gap-1 pl-5">
          {m.weighting.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
        <div className="mt-5 grid gap-x-10 md:grid-cols-2">
          {m.factors.map((f) => (
            <div key={f.key} className="border-t border-line py-3.5">
              <h3 className="font-bold">{f.label}</h3>
              <ul className="mt-1 text-sm">
                {f.parts.map((p) => (
                  <li key={p.label} className="flex gap-3">
                    <b className="w-12 shrink-0 text-right tabular-nums">{Math.round(p.weight * 100)}%</b>
                    <span>
                      {p.label} <span className="text-mute">(데이터 {p.source}번)</span>
                    </span>
                  </li>
                ))}
              </ul>
              {f.note && <p className="mt-1 text-[13px] text-mute">{f.note}</p>}
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className={head}>계산에 쓴 데이터 {used.length}가지</h2>
        <p className="mt-2 text-[13px] text-mute">
          번호는 제주데이터허브의 데이터 번호예요. 마지막으로 올린 때는 {new Date(m.data_loaded_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}이에요.
        </p>
        <Sources rows={used} usedFor />
        <details className="mt-6">
          <summary className="font-bold">모아 두었지만 계산에 쓰지 않은 데이터 {rest.length}가지</summary>
          <Sources rows={rest} />
        </details>
      </section>
    </main>
  );
}

function Sources({ rows, usedFor }: { rows: Method["sources"]; usedFor?: boolean }) {
  return (
    <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="데이터 목록">
      <table className="w-full min-w-[46rem] text-left text-sm">
        <thead className="border-b border-rule text-[13px]">
          <tr>
            <th scope="col" className="w-14 py-2">번호</th>
            <th scope="col">데이터</th>
            <th scope="col" className="w-40">기간</th>
            {usedFor && <th scope="col" className="w-56">쓰는 곳</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={`${s.hub_no}${s.name}`} className="border-b border-line align-top">
              <td className="py-2 tabular-nums">
                {s.hub_no ? (
                  <a href={`https://jejudatahub.net/data/view/data/${s.hub_no}`} target="_blank" rel="noopener" className="text-moss underline underline-offset-3" aria-label={`제주데이터허브 ${s.hub_no}번`}>
                    {s.hub_no}
                  </a>
                ) : (
                  <span className="text-mute">없음</span>
                )}
              </td>
              <td className="py-2 pr-4">
                {s.name}
                <span className="block text-xs text-mute">{s.kind}{s.rows ? `, ${s.rows.toLocaleString()}줄` : ""}</span>
              </td>
              <td className="py-2 pr-4">{s.period ?? "적혀 있지 않음"}</td>
              {usedFor && <td className="py-2">{s.used_for}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
