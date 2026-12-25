import Link from "next/link";

export default function NotFound() {
  return (
    <main className="wrap page">
      <img src="/dolmong/search.webp" alt="" className="h-28" />
      <h1 className="mt-4 text-[28px]">없는 주소예요</h1>
      <p className="mt-2 text-soft">
        주소를 다시 확인하거나 <Link href="/" className="font-bold text-moss underline underline-offset-4">제주 동네를 비교</Link>해 보세요.
      </p>
    </main>
  );
}
