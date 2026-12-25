import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { SUPPORT_URL } from "@/lib/config";
import "./globals.css";

const description = "기간, 예산, 인원을 넣으면 제주 14개 동네의 비용과 생활환경을 비교해 드려요.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  title: { default: "돌몽이, 나의 제주 살이 동모", template: "%s | 돌몽이" },
  description,
  icons: { icon: "/dolmong/front.webp" },
  openGraph: { siteName: "돌몽이", locale: "ko_KR", type: "website", images: [{ url: "/og-dolmong.png", width: 1200, height: 630 }] },
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1a1c1e" },
  ],
  viewportFit: "cover",
};

const MENU = [
  ["/#result", "동네 추천"],
  ["/#costs", "비용 비교"],
  ["/data", "데이터와 계산식"],
  ["/#about", "돌몽이 소개"],
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <header className="@container sticky top-0 z-30 border-b border-line bg-paper">
          <div className="mx-auto flex h-14 max-w-[1220px] items-center gap-8 px-5 @3xl:h-[68px]">
            <Link href="/" className="flex items-center gap-1.5 whitespace-nowrap font-voice text-[22px] @3xl:text-[27px]">
              <img src="/dolmong/front.webp" alt="" width={34} height={34} className="dolmong size-[34px]" />
              돌몽이
              <span className="ml-1 text-[13px] text-soft @3xl:text-[15px]">나의 제주 살이 동모</span>
            </Link>
            <nav aria-label="주요 메뉴" className="hidden gap-7 font-semibold @4xl:flex">
              {MENU.map(([href, label]) => (
                <Link key={href} href={href} className="hover:text-moss">
                  {label}
                </Link>
              ))}
              <a href={SUPPORT_URL} target="_blank" rel="noopener" className="hover:text-moss">
                제주 살이 지원사업
              </a>
            </nav>
          </div>
        </header>
        {children}
        <footer className="border-t border-line bg-panel pb-24 text-[13px] text-mute">
          <div className="mx-auto grid max-w-[1220px] gap-1 px-5 py-7">
            <p className="font-bold text-soft">돌몽이, 나의 제주 살이 동모</p>
            <p>금액은 공공데이터와 시장 조사로 낸 추정치예요. 실제 계약가와 다를 수 있어요.</p>
            <p>데이터: 제주데이터허브, 제주빅데이터센터, 공공데이터포털, 국토교통부. 사진: 위키미디어 공용(사진마다 작가와 라이선스 표기).</p>
            <p>글꼴: 제주한라산체(제주특별자치도, SIL OFL 1.1), Pretendard(SIL OFL 1.1). 제주 AI·빅데이터 활용 AI Agent 개발 챌린지 출품작을 다시 만들었어요.</p>
            <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-soft underline underline-offset-4">
              <Link href="/data">데이터와 계산식</Link>
              <Link href="/ops">상담 운영 현황</Link>
              <a href={SUPPORT_URL} target="_blank" rel="noopener">제주 살이 지원사업</a>
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
