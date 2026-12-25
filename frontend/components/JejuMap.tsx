import type { RegionResult } from "@/lib/api";
import { POSE } from "@/lib/config";
import { HALLASAN, HEIGHT, ISLANDS, project, WIDTH } from "@/lib/map";

type Props = { results: RegionResult[]; selected: string; onSelect: (id: string) => void };

/** 번호는 순위. 이름표는 고른 동네에만 붙인다. 목록과 같은 일을 하므로 키보드는 목록과 아래 표로도 된다. */
export default function JejuMap({ results, selected, onSelect }: Props) {
  const pins = results
    .map((r, i) => ({ ...r, rank: i + 1, at: project(r.lon, r.lat) }))
    .sort((a, b) => Number(a.region_id === selected) - Number(b.region_id === selected) || b.rank - a.rank);
  const on = pins.at(-1)!;
  return (
    <figure className="relative min-w-0 self-start">
      <div className="relative overflow-hidden rounded-xl bg-sea">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" aria-hidden>
          {ISLANDS.map((d) => (
            <path key={d.slice(0, 20)} d={d} className="fill-land stroke-shore" strokeWidth={1.5} />
          ))}
          <ellipse cx={HALLASAN[0]} cy={HALLASAN[1]} rx={118} ry={60} className="fill-none stroke-shore" />
          <ellipse cx={HALLASAN[0]} cy={HALLASAN[1]} rx={70} ry={36} className="fill-none stroke-shore" />
          <ellipse cx={HALLASAN[0]} cy={HALLASAN[1]} rx={28} ry={15} className="fill-hill" />
          <text x={HALLASAN[0]} y={HALLASAN[1] - 22} textAnchor="middle" className="fill-mute text-[13px] font-semibold">
            한라산
          </text>
        </svg>
        {pins.map((p) => {
          const active = p === on;
          return (
            <button
              key={p.region_id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(p.region_id)}
              style={{ left: `${(p.at[0] / WIDTH) * 100}%`, top: `${(p.at[1] / HEIGHT) * 100}%`, zIndex: active ? 20 : 15 - p.rank }}
              className={`absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-paper font-bold leading-none hover:scale-110 ${
                active
                  ? "size-8 bg-cta text-[13px] text-on-cta"
                  : `size-6 text-xs ${p.rank === 1 ? "bg-gyul-fill text-on-gyul" : p.rank <= 3 ? "bg-moss-fill text-on-moss" : "bg-pin text-white"}`
              }`}
            >
              {p.rank}
              <span className="sr-only">위 {p.name}</span>
            </button>
          );
        })}
        <span
          aria-hidden
          style={{ left: `clamp(4rem, ${(on.at[0] / WIDTH) * 100}%, calc(100% - 4rem))`, top: `${(on.at[1] / HEIGHT) * 100}%` }}
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-[calc(100%+20px)] whitespace-nowrap rounded-md bg-cta px-2.5 py-1 text-sm font-bold text-on-cta"
        >
          {on.name}
        </span>
      </div>
      <img src={POSE.main} alt="" className="dolmong pointer-events-none absolute -bottom-1 right-1 h-16 @3xl:h-[84px]" />
      <figcaption className="mt-2 pr-24 text-[13px] text-mute">번호는 추천 순위예요. 누르면 그 동네가 아래에 열려요.</figcaption>
    </figure>
  );
}
