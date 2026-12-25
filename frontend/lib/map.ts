// 제주 해안선(경도, 위도)을 대략 그린 모양. 동네 위치는 실제 좌표로 찍는다.
type Point = [number, number];
const COAST: Point[] = [
  [126.163, 33.3], [126.185, 33.352], [126.232, 33.4], [126.29, 33.437], [126.335, 33.462], [126.4, 33.477],
  [126.468, 33.5], [126.522, 33.518], [126.6, 33.527], [126.668, 33.544], [126.75, 33.556], [126.828, 33.546],
  [126.885, 33.523], [126.935, 33.478], [126.938, 33.44], [126.885, 33.385], [126.848, 33.328], [126.78, 33.3],
  [126.7, 33.274], [126.622, 33.246], [126.56, 33.238], [126.48, 33.236], [126.41, 33.238], [126.335, 33.222],
  [126.28, 33.2], [126.25, 33.21], [126.208, 33.24], [126.172, 33.268],
];
const UDO: Point[] = [[126.94, 33.512], [126.962, 33.52], [126.968, 33.505], [126.95, 33.494], [126.936, 33.5]];
const K = 860;
const LON0 = 126.13;
const LAT0 = 33.585;
const COS = 0.836;

export const project = (lon: number, lat: number): Point => [(lon - LON0) * COS * K, (LAT0 - lat) * K];

/** 점들을 지나는 부드러운 닫힌 곡선 */
function smooth(points: Point[]): string {
  const p = points.map(([lon, lat]) => project(lon, lat));
  const n = p.length;
  const f = (v: Point) => v.map((x) => x.toFixed(1)).join(" ");
  let d = `M${f(p[0])}`;
  for (let i = 0; i < n; i++) {
    const [a, b, c, e] = [p[(i - 1 + n) % n], p[i], p[(i + 1) % n], p[(i + 2) % n]];
    d += ` C${f([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${f([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6])} ${f(c)}`;
  }
  return d + "Z";
}

export const [WIDTH, HEIGHT] = project(126.99, 33.17).map(Math.round);
export const HALLASAN = project(126.533, 33.362);
export const ISLANDS = [smooth(COAST), smooth(UDO)];
