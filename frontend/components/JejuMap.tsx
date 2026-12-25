import type { RegionResult } from "@/lib/api";
import { POSE } from "@/lib/config";
import { HALLASAN, HEIGHT, ISLANDS, project, WIDTH } from "@/lib/map";

type Props = { results: RegionResult[]; selected?: string; onSelect: (id: string) => void };

/** 이름표 폭. 서버에서도 그려야 하므로 글자 폭을 재지 않고 어림한다(14px 굵은 글씨). */
const labelWidth = (name: string) => [...name].reduce((w, ch) => w + (/[가-힣]/.test(ch) ? 12.6 : 4), 24);

export default function JejuMap({ results, selected, onSelect }: Props) {
  const [hx, hy] = HALLASAN;
  const pins = results
    .map((r, i) => ({ id: r.region_id, name: r.name, n: i + 1, at: project(r.lon, r.lat) }))
    .sort((a, b) => Number(a.id === selected) - Number(b.id === selected) || b.n - a.n);
  const open = pins.find((p) => p.id === selected);
  return (
    <div className="map-wrap">
      <img className="map-pose" src={POSE.main} alt="" width={84} height={84} />
      <svg className="map" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="group" aria-label="제주 지도 위 추천 동네 위치">
        {ISLANDS.map((d) => (
          <path key={d.slice(0, 20)} className="island" d={d} />
        ))}
        <ellipse className="contour" cx={hx} cy={hy} rx={118} ry={60} />
        <ellipse className="contour" cx={hx} cy={hy} rx={70} ry={36} />
        <ellipse className="peak" cx={hx} cy={hy} rx={28} ry={15} />
        <text className="map-lbl" x={hx} y={hy - 22} textAnchor="middle">
          한라산
        </text>
        {pins.map(({ id, name, n, at: [x, y] }) => {
          const on = id === selected;
          return (
            <g
              key={id}
              className="pin"
              tabIndex={0}
              role="button"
              aria-label={`${name} ${n} 위`}
              aria-pressed={on}
              onClick={() => onSelect(id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(id);
                }
              }}
            >
              <circle className="dot" cx={x} cy={y} r={on ? 16 : 12} fill={on ? "var(--cta)" : n === 1 ? "var(--gyul)" : n <= 3 ? "var(--brand)" : "var(--ink-3)"} />
              <text className={n === 1 && !on ? "n first" : "n"} x={x} y={y} aria-hidden>
                {n}
              </text>
            </g>
          );
        })}
        {open && <NameTag pin={open} />}
      </svg>
      <p className="map-cap">번호는 추천 순위예요. 핀을 누르면 그 동네를 자세히 볼 수 있어요.</p>
    </div>
  );
}

function NameTag({ pin: { name, at } }: { pin: { name: string; at: [number, number] } }) {
  const [x, y] = at;
  const w = labelWidth(name);
  const left = Math.min(Math.max(x - w / 2, 4), WIDTH - w - 4);
  // 좁은 화면에서 1.7배로 키울 때 지도 밖으로 나가지 않게 기준점을 옮긴다
  const half = w * 0.85;
  const anchor = x - half < 4 ? left : x + half > WIDTH - 4 ? left + w : x;
  return (
    <g className="label" aria-hidden style={{ transformOrigin: `${anchor}px ${y - 24}px` }}>
      <rect x={left} y={y - 58} width={w} height={30} rx={6} />
      <text x={left + w / 2} y={y - 38} textAnchor="middle">
        {name}
      </text>
    </g>
  );
}
