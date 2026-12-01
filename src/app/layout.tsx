import type { Metadata } from "next";
import { BgmPlayer } from "@/components/bgm-player";
import { SiteHeader } from "@/components/site-header";
import { ViewTracker } from "@/components/view-tracker";
import { BRAND, BRAND_TAGLINE } from "@/lib/letter/brand";
import { siteUrl } from "@/lib/letter/email";
import "./globals.css";

// 메인(/)은 갓생쿠키 뉴스레터예요. UX 검증 서비스(/ux, /r/[id])는 ux/layout.tsx에서 제목을 따로 정해요.
// 검색엔진·AI 답변 서비스·링크 미리보기가 읽는 기본 정보예요. 글 페이지는 letter/[id]/page.tsx 에서 덮어써요.
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: BRAND,
  description: BRAND_TAGLINE,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: BRAND, locale: "ko_KR", title: BRAND, description: BRAND_TAGLINE },
  twitter: { card: "summary", title: BRAND, description: BRAND_TAGLINE },
  // 구글 서치 콘솔·네이버 서치어드바이저 소유 확인 값 (Vercel 환경변수에 넣으면 자동으로 붙어요)
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NAVER_SITE_VERIFICATION ? { "naver-site-verification": process.env.NAVER_SITE_VERIFICATION } : undefined,
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        {/* html의 data-intro는 편지 열기 장면 스크립트가 붙여요 (그래서 suppressHydrationWarning) */}
        {/* Pretendard (Figma 디자인 글꼴). 글자가 쓰인 만큼만 나눠 받아서 가벼워요. */}
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
      </head>
      <body>
        <SiteHeader />
        {children}
        <footer className="site-footer">@made by minji</footer>
        <BgmPlayer />
        <ViewTracker />
      </body>
    </html>
  );
}
