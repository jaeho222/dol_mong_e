import type { BudgetAlternatives } from "@/lib/api";
import { POSE } from "@/lib/config";
import { josa, won } from "@/lib/text";

/** 예산을 넘어 빠진 동네를 예산 안으로 넣는 방법. 금액은 모두 비용 계산식을 다시 돌린 값이다. */
export default function BudgetOptions({ options, excluded }: { options: BudgetAlternatives; excluded: number }) {
  if (!options.items.length) return null;
  const least = options.raises.at(0);
  const nearest = least && options.items.find((i) => i.over === least.plus);
  return (
    <section className="mb-6 flex gap-4 rounded-xl border border-line bg-panel p-4" aria-label="예산을 넘은 동네">
      <img src={POSE.calc} alt="" className="dolmong hidden h-16 @3xl:block" />
      <div className="min-w-0 flex-1">
        <h3 className="font-bold">예산 {won(options.budget!)}을 넘어서 빠진 동네 {excluded}곳</h3>
        <p className="text-[13px] text-mute">그중 점수가 높은 곳이에요. 조건을 바꿔 비용을 다시 계산해 봤어요.</p>
        <ul className="mt-3 grid gap-x-6 gap-y-4 @3xl:grid-cols-3">
          {options.items.map((i) => (
            <li key={i.region_id} className="border-t border-line pt-2.5">
              <b>{i.name}</b> <span className="text-[13px] text-mute">{i.score}점, {won(i.total)}으로 {i.over.toLocaleString()}만 원 넘어요</span>
              {i.fixes.length ? (
                i.fixes.map((f) => (
                  <p key={f.label} className="mt-1.5 text-sm">
                    {f.label}: <b className="text-moss">{won(f.new_total)}</b>
                    <span className="block text-xs text-mute">{f.how}</span>
                  </p>
                ))
              ) : (
                <p className="mt-1.5 text-sm text-soft">조건 한두 개로는 예산 안에 들어오지 않아요.</p>
              )}
            </li>
          ))}
        </ul>
        {least && nearest && (
          <p className="mt-3 text-sm">
            예산을 <b>{won(least.plus)}</b>만 늘리면 {josa(nearest.name, "이", "가")} 들어와요.
          </p>
        )}
      </div>
    </section>
  );
}
