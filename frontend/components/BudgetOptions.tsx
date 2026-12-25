import type { BudgetAlternatives } from "@/lib/api";
import { POSE } from "@/lib/config";
import { won } from "@/lib/text";

/** 예산을 넘어 빠진 동네를 예산 안으로 넣는 방법. 금액은 모두 비용 계산식을 다시 돌린 값이다. */
export default function BudgetOptions({ options, excluded }: { options: BudgetAlternatives; excluded: number }) {
  if (!options.items.length) return null;
  const least = options.raises.at(0);
  const nearest = least && options.items.find((i) => i.over === least.plus);
  return (
    <section className="budget-alt" aria-label="예산을 넘은 동네">
      <img className="ba-pose" src={POSE.calc} alt="" width={64} height={64} />
      <h3>
        예산 {won(options.budget!)}을 넘어서 빠진 동네 {excluded}곳
      </h3>
      <p className="ba-sub">점수가 높은데 예산 때문에 빠진 곳이에요. 비용 계산식을 조건만 바꿔 다시 돌려 봤어요.</p>
      <ul>
        {options.items.map((i) => (
          <li key={i.region_id}>
            <div className="ba-head">
              <b>{i.name}</b>{" "}
              <span>
                {i.score}점 · {won(i.total)} (예산 +{i.over.toLocaleString()}만)
              </span>
            </div>
            {i.fixes.length ? (
              <ul className="ba-fix">
                {i.fixes.map((f) => (
                  <li key={f.label}>
                    {f.label} → <b>{won(f.new_total)}</b> <small>{f.how}</small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ba-none">조건을 한두 개 바꿔서는 예산 안에 들어오지 않아요.</p>
            )}
          </li>
        ))}
      </ul>
      {least && nearest && (
        <p className="ba-raise">
          예산을 <b>{won(least.plus)}</b>만 늘리면 {nearest.name}도 들어와요.
        </p>
      )}
    </section>
  );
}
