import type { Metadata } from "next";
import { IBM_Plex_Sans_KR, IBM_Plex_Mono } from "next/font/google";
import { BgmPlayer } from "@/components/bgm-player";
import { SiteHeader } from "@/components/site-header";
import { ViewTracker } from "@/components/view-tracker";
import { BRAND, BRAND_TAGLINE } from "@/lib/letter/brand";
import { siteUrl } from "@/lib/letter/email";
import "./globals.css";

const sans = IBM_Plex_Sans_KR({ variable: "--font-sans", weight: ["400", "500", "600", "700"], subsets: ["latin"] });
const mono = IBM_Plex_Mono({ variable: "--font-mono", weight: ["400", "500"], subsets: ["latin"] });

// 메인(/)은 갓생스쿱 뉴스레터예요. UX 검증 서비스(/ux, /r/[id])는 ux/layout.tsx에서 제목을 따로 정해요.
// 검색엔진·AI 답변 서비스·링크 미리보기가 읽는 기본 정보예요. 글 페이지는 letter/[id]/page.tsx 에서 덮어써요.
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: BRAND,
  description: BRAND_TAGLINE,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: BRAND, locale: "ko_KR", title: BRAND, description: BRAND_TAGLINE },
  twitter: { card: "summary", title: BRAND, description: BRAND_TAGLINE },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <head>
        {/* Pretendard (Figma 디자인 글꼴). 글자가 쓰인 만큼만 나눠 받아서 가벼워요. */}
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
      </head>
      <body className={`${sans.variable} ${mono.variable}`}>
        <SiteHeader />
        {children}
        <footer className="site-footer">@made by minji</footer>
        <BgmPlayer />
        <ViewTracker />
      </body>
    </html>
  );
}
