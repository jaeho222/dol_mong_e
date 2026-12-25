"use client";

import { useState } from "react";
import type { Rehearsal } from "@/lib/api";
import { POSE } from "@/lib/config";

const DAYS = [
  ["weekday", "평일"],
  ["weekend", "주말"],
] as const;

/** 넓은 화면에서는 평일과 주말을 나란히, 좁은 화면에서는 골라서 본다. */
export default function RehearsalPlan({ name, plan }: { name: string; plan: Rehearsal | null }) {
  const [day, setDay] = useState<"weekday" | "weekend">("weekday");
  return (
    <section className="mt-10 rounded-xl border border-line bg-raised px-5 pb-4 pt-5" aria-labelledby="rehearsal">
      <div className="flex flex-wrap items-center gap-3">
        <img src={POSE.search} alt="" className="dolmong h-14" />
        <div className="min-w-0 flex-1 basis-60">
          <h3 id="rehearsal" className="font-voice text-[21px]">돌몽이랑 하루 살아보기</h3>
          <p className="text-sm text-mute">{name}에 살면 하루가 이렇게 흘러가요. 장소는 전부 공공데이터에 있는 실제 이름이에요.</p>
        </div>
        <div role="group" aria-label="요일" className="flex rounded-lg bg-panel p-1 @4xl:hidden">
          {DAYS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={day === key}
              onClick={() => setDay(key)}
              className={`h-9 rounded-md px-4 font-bold ${day === key ? "bg-moss-fill text-on-moss" : "text-soft"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {plan ? (
        <>
          <div className="mt-4 grid gap-10 @4xl:grid-cols-2">
            {DAYS.map(([key, label]) => (
              <div key={key} className={day === key ? "" : "hidden @4xl:block"}>
                <h4 className="mb-1 hidden font-bold text-moss @4xl:block">{label}</h4>
                <ol className="relative before:absolute before:bottom-4 before:left-[58px] before:top-4 before:w-0.5 before:bg-moss-tint">
                  {plan[key].map((s) => (
                    <li key={s.time + s.title} className="relative grid grid-cols-[50px_1fr] gap-6 py-2">
                      <time className="text-sm font-bold leading-6 text-moss">{s.time}</time>
                      <span aria-hidden className="absolute left-[53px] top-[15px] size-3 rounded-full border-2 border-moss-fill bg-raised" />
                      <div>
                        <b>{s.title}</b>{" "}
                        {s.url ? (
                          <a href={s.url} target="_blank" rel="noopener" title="구글 지도에서 보기" className="ml-1 font-semibold text-moss underline underline-offset-3">
                            {s.place}
                          </a>
                        ) : (
                          <span className="ml-1 font-semibold text-soft">{s.place}</span>
                        )}
                        <span className="block text-[13px] text-mute">{s.why}</span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[13px] text-mute">{[...plan.notes, `${plan.month}월 기준`].join(". ")}이에요.</p>
        </>
      ) : (
        <p className="py-6 text-mute">하루 일과를 짜는 중이에요.</p>
      )}
    </section>
  );
}
