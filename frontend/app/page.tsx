import Planner from "@/components/Planner";
import { fromApi, type Health, type Rehearsal, type Report } from "@/lib/api";
import { fromQuery } from "@/lib/conditions";
import { heroPhoto } from "@/lib/photos";

export default async function Home({ searchParams }: PageProps<"/">) {
  const raw = await searchParams;
  const params = new URLSearchParams(Object.entries(raw).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const conditions = fromQuery(params);
  const [report, health] = await Promise.all([fromApi<Report>("/report", conditions), fromApi<Health>("/health")]);
  const wanted = params.get("region");
  const selected = report.results.find((r) => r.region_id === wanted) ?? report.results.at(0);
  const rehearsal = selected
    ? await fromApi<Rehearsal>("/rehearsal", { region_id: selected.region_id, conditions })
    : null;
  return (
    <Planner
      initial={report}
      initialSelected={selected?.region_id ?? null}
      initialRehearsal={rehearsal}
      photo={heroPhoto()}
      agent={health.agent}
      forceOnboarding={params.get("start") === "1"}
    />
  );
}
