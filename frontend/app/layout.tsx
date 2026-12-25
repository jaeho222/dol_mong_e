import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { SUPPORT_URL } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  title: { default: "돌몽이 — 나의 제주 살이 동모", template: "%s | 돌몽이" },
  description: "기간·예산·인원을 넣으면 제주 동네별 한 달 살이 비용과 생활 환경을 비교해 줘요.",
  icons: { icon: "/dolmong/front.webp" },
  openGraph: { siteName: "돌몽이", locale: "ko_KR", type: "website", images: [{ url: "/og-dolmong.png", width: 1200, height: 630 }] },
};
export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <header className="gnb">
          <div className="wrap gnb-in">
            <Link className="logo" href="/">
              <img src="/dolmong/front.webp" alt="" width={34} height={34} />
              돌몽이<span className="logo-sub">- 나의 제주 살이 동모</span>
            </Link>
            <nav className="gnb-menu" aria-label="주요 메뉴">
              <Link href="/#result">동네 추천</Link>
              <Link href="/#detail">비용 비교</Link>
              <Link href="/#about">돌몽이 소개</Link>
              <a href={SUPPORT_URL} target="_blank" rel="noopener">
                제주 살이 지원사업
              </a>
              <Link href="/data">데이터와 계산식</Link>
            </nav>
          </div>
        </header>
        {children}
        <footer className="footer">
          <div className="wrap">
            <p className="f-name">돌몽이 - 나의 제주 살이 동모</p>
            <p>제주 AI·빅데이터 활용 AI Agent 개발 챌린지 출품작</p>
            <p>금액은 공공데이터와 시장 조사로 낸 추정치이며 실제 계약가와 다를 수 있어요.</p>
            <p>
              데이터: 제주데이터허브, 제주빅데이터센터, 공공데이터포털. 사진: 위키미디어 공용(사진마다 작가와 라이선스 표기). 계절 풍경과 하루 일과 그림: AI로 만든 그림(Higgsfield). 글꼴: 제주한라산체(제주특별자치도, SIL OFL 1.1)
            </p>
            <p className="f-links">
              <Link href="/data">데이터와 계산식</Link>
              <Link href="/ops">상담 운영 현황</Link>
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
