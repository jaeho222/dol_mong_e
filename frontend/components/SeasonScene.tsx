import Image from "next/image";

const season = (month: number) =>
  month >= 3 && month <= 5 ? "spring" : month >= 6 && month <= 8 ? "summer" : month >= 9 && month <= 11 ? "autumn" : "winter";

/** 고른 출발 달의 제주 풍경. 돌몽이가 그림 안에 있어서 찾기 창이 가리지 않게 자리를 잡는다(globals.css). */
export default function SeasonScene({ month }: { month: number }) {
  const now = season(month);
  return (
    <div className={`scene ${now}`} aria-hidden>
      <Image key={now} src={`/scene/season-${now}.webp`} alt="" fill preload sizes="(max-width: 600px) 720px, 100vw" />
    </div>
  );
}
