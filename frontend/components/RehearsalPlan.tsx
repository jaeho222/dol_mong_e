"use client";

import Image from "next/image";
import { useState } from "react";
import type { Rehearsal } from "@/lib/api";
import { POSE } from "@/lib/config";
import Loader from "./Loader";

const DAYS = [
  ["weekday", "평일"],
  ["weekend", "주말"],
] as const;

/** 시간대 그림. 실제 장소의 모습이 아니므로 장소 이름과 떨어진 칸에 둔다. */
const PARTS = [
  { scene: "/scene/day-morning.webp", from: 0, to: 12 },
  { scene: "/scene/day-noon.webp", from: 12, to: 17 },
  { scene: "/scene/day-night.webp", from: 17, to: 24 },
];
const hour = (time: string) => Number(time.slice(0, 2));

export default function RehearsalPlan({ name, plan }: { name: string; plan: Rehearsal | "failed" | null }) {
  const [day, setDay] = useState<"weekday" | "weekend">("weekday");
  return (
    <section className="rehearsal" aria-label="돌몽이의 한 달 살기 리허설">
      <div className="rh-head">
        <img src={POSE.search} alt="" width={56} height={56} />
        <div>
          <h3>돌몽이랑 하루 살아보기</h3>
          <p>{name}에 살면 하루가 이렇게 흘러가요. 장소는 전부 공공데이터에 있는 실제 이름이에요.</p>
        </div>
        <div className="rh-tabs" role="tablist" aria-label="요일">
          {DAYS.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={day === key} aria-controls="rh-list" onClick={() => setDay(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div id="rh-list" role="tabpanel" aria-label={day === "weekday" ? "평일" : "주말"}>
        {plan === null && <Loader small />}
        {plan === "failed" && <p className="empty">리허설을 불러오지 못했어요.</p>}
        {plan && plan !== "failed" && (
          <>
            {PARTS.map(({ scene, from, to }) => {
              const steps = plan[day].filter((s) => hour(s.time) >= from && hour(s.time) < to);
              return (
                steps.length > 0 && (
                  <div key={scene} className="rh-part">
                    <ol className="rh-list">
                      {steps.map((s) => (
                        <li key={s.time + s.title}>
                          <time>{s.time}</time>
                          <div>
                            <b>{s.title}</b>
                            {s.url ? (
                              <a className="rh-place" href={s.url} target="_blank" rel="noopener" title="구글 지도에서 보기">
                                {s.place} ↗
                              </a>
                            ) : (
                              <span className="rh-place">{s.place}</span>
                            )}
                            <small>{s.why}</small>
                          </div>
                        </li>
                      ))}
                    </ol>
                    <div className="rh-scene">
                      <Image src={scene} alt="" fill sizes="(max-width: 1040px) 100vw, 400px" />
                    </div>
                  </div>
                )
              );
            })}
            <p className="rh-notes">{[...plan.notes, `${plan.month}월 기준`].join(" · ")}</p>
          </>
        )}
      </div>
    </section>
  );
}
