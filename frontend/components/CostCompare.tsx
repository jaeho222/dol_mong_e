import type { RegionResult } from "@/lib/api";

type Props = { results: RegionResult[]; selected: string; onSelect: (id: string) => void };

/** 싼 순서로 세운 비용 막대. 동네마다 달라지는 것은 숙소비라서 숙소만 색으로 가른다. */
export default function CostCompare({ results, selected, onSelect }: Props) {
  const rows = [...results].sort((a, b) => a.cost.total - b.cost.total);
  const max = Math.max(...rows.map((r) => r.cost.total));
  const low = rows[0].cost.total;
  return (
    <section id="costs" className="min-w-0" aria-labelledby="costs-title">
      <div className="flex flex-wrap items-end justify-between gap-x-4 border-b-2 border-rule pb-2">
        <h3 id="costs-title" className="text-[17px] font-bold">싼 순서로 비용 비교</h3>
        <p className="flex gap-4 text-[13px] text-soft">
          <span><i className="mr-1.5 inline-block size-2.5 rounded-xs bg-moss-fill" />숙소</span>
          <span><i className="mr-1.5 inline-block size-2.5 rounded-xs bg-rest" />이동, 식비, 공과금</span>
        </p>
      </div>
      <ul>
        {rows.map((r) => {
          const stay = r.cost.breakdown["숙소"];
          const extra = r.cost.total - low;
          return (
            <li key={r.region_id}>
              <button
                type="button"
                onClick={() => onSelect(r.region_id)}
                aria-pressed={r.region_id === selected}
                title={`숙소 ${stay}만 원, 나머지 ${r.cost.total - stay}만 원`}
                className={`grid w-full grid-cols-[6.4rem_1fr_7.6rem] items-center gap-2 rounded-sm px-1.5 py-[5px] text-left text-sm ${
                  r.region_id === selected ? "bg-moss-tint font-bold" : "hover:bg-panel"
                }`}
              >
                <span className="truncate">{r.name}</span>
                <span className="flex gap-0.5">
                  <i className="h-2.5 rounded-xs bg-moss-fill" style={{ width: `${(stay / max) * 100}%` }} />
                  <i className="h-2.5 rounded-xs bg-rest" style={{ width: `${((r.cost.total - stay) / max) * 100}%` }} />
                </span>
                <span className="text-right tabular-nums">
                  {r.cost.total.toLocaleString()}만 <span className="inline-block w-14 font-normal text-mute">{extra ? `+${extra}` : "가장 쌈"}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
