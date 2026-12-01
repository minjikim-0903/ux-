"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BRAND } from "@/lib/letter/brand";
import { UX_IN_MENU } from "@/lib/ux-status";

// 사이트 공통 헤더: 갓생스쿱 로고 · 뉴스레터 | UX검증. 관리자 화면(/admin)에서는 숨겨요 (관리자 탭이 따로 있어요).
const ALL_NAV = [
  { href: "/", label: "뉴스레터", badge: undefined as string | undefined, match: (p: string) => p === "/" || p.startsWith("/letter") },
  { href: "/ux", label: "UX검증", badge: "beta", match: (p: string) => p.startsWith("/ux") || p.startsWith("/r/") },
];
// UX검증은 방향이 달라 메뉴에서 숨겨둬요 (lib/ux-status.ts 의 UX_IN_MENU).
const NAV = ALL_NAV.filter((n) => n.href !== "/ux" || UX_IN_MENU);

/** 쿠키 마크 (임시 로고). 매일 아침 구워 보내는 뷰티·웰니스 쿠키 한 조각이라는 뜻이에요. 로고 파일이 생기면 이 부분만 바꿔요. */
function Mark() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" className="site-mark">
      <circle cx="11" cy="11" r="10" />
      <circle cx="7.5" cy="8" r="1.6" className="chip" />
      <circle cx="13.5" cy="6.5" r="1.3" className="chip" />
      <circle cx="14.5" cy="13" r="1.7" className="chip" />
      <circle cx="8.5" cy="14.5" r="1.3" className="chip" />
    </svg>
  );
}

export function SiteHeader() {
  const path = usePathname() ?? "/";
  if (path.startsWith("/admin")) return null;
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="site-logo" aria-label={`${BRAND} 홈`}>
          <Mark />
          <span>{BRAND}</span>
        </Link>
        <nav className="site-nav" aria-label="서비스">
          {NAV.map((n, i) => (
            <span key={n.href} className="site-nav-item">
              {i > 0 && <span className="site-nav-sep" aria-hidden="true">|</span>}
              <Link href={n.href} className={n.match(path) ? "on" : undefined} aria-current={n.match(path) ? "page" : undefined}>
                {n.label}
                {n.badge && <span className="site-badge">{n.badge}</span>}
              </Link>
            </span>
          ))}
        </nav>
      </div>
    </header>
  );
}
