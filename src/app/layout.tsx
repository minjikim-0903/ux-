import type { Metadata } from "next";
import { IBM_Plex_Sans_KR, IBM_Plex_Mono } from "next/font/google";
import { BgmPlayer } from "@/components/bgm-player";
import { SiteHeader } from "@/components/site-header";
import { ViewTracker } from "@/components/view-tracker";
import { BRAND, BRAND_TAGLINE } from "@/lib/letter/brand";
import "./globals.css";

const sans = IBM_Plex_Sans_KR({ variable: "--font-sans", weight: ["400", "500", "600", "700"], subsets: ["latin"] });
const mono = IBM_Plex_Mono({ variable: "--font-mono", weight: ["400", "500"], subsets: ["latin"] });

// 메인(/)은 Morph 뉴스레터예요. UX 검증 서비스(/ux, /r/[id])는 ux/layout.tsx에서 제목을 따로 정해요.
export const metadata: Metadata = {
  title: BRAND,
  description: BRAND_TAGLINE,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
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
