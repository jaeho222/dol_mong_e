import Planner from "@/components/Planner";
import { fromApi, type Rehearsal, type Report } from "@/lib/api";
import { fromQuery } from "@/lib/conditions";
import { HERO } from "@/lib/photos";

export default async function Home({ searchParams }: PageProps<"/">) {
  const raw = await searchParams;
  const params = new URLSearchParams(Object.entries(raw).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const conditions = fromQuery(params);
  const report = await fromApi<Report>("/report", conditions);
  const wanted = params.get("region");
  const selected = report.results.find((r) => r.region_id === wanted) ?? report.results.at(0);
  const rehearsal = selected
    ? await fromApi<Rehearsal>("/rehearsal", { region_id: selected.region_id, conditions })
    : null;
  // 사진은 날마다 바뀐다. 접속할 때마다 바꾸면 서버와 브라우저가 다른 사진을 고를 수 있다.
  const photo = HERO[new Date().getUTCDate() % HERO.length];
  return (
    <Planner
      initial={report}
      initialSelected={selected?.region_id ?? null}
      initialRehearsal={rehearsal}
      photo={photo}
      forceOnboarding={params.get("start") === "1"}
    />
  );
}
