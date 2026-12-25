"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto min-h-[60vh] max-w-[1220px] px-5 py-14">
      <img src="/dolmong/calc.webp" alt="" className="dolmong h-28" />
      <h1 className="mt-4 font-voice text-[28px]">계산 서버에 연결하지 못했어요</h1>
      <p className="mt-2 text-soft">잠시 후 다시 불러와 주세요. 입력한 조건은 주소에 남아 있어요.</p>
      <button onClick={reset} className="mt-6 h-12 rounded-lg bg-cta px-6 font-bold text-on-cta hover:bg-cta-hover">
        다시 불러오기
      </button>
    </main>
  );
}
