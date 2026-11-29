"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// 사이트 공통 헤더: mory 로고 · 뉴스레터 | UX검증. 관리자 화면(/admin)에서는 숨겨요 (관리자 탭이 따로 있어요).
const NAV = [
  { href: "/", label: "뉴스레터", match: (p: string) => p === "/" || p.startsWith("/letter") },
  { href: "/ux", label: "UX검증", match: (p: string) => p.startsWith("/ux") || p.startsWith("/r/") },
];

/** 블록 세 개가 계단처럼 쌓이는 마크. 경험을 쌓아 성장한다(MORE + GROW)는 뜻이에요. */
function Mark() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" className="site-mark">
      <rect x="1" y="14" width="6" height="7" rx="1.5" />
      <rect x="8" y="8" width="6" height="13" rx="1.5" />
      <rect x="15" y="1" width="6" height="20" rx="1.5" />
    </svg>
  );
}

export function SiteHeader() {
  const path = usePathname() ?? "/";
  if (path.startsWith("/admin")) return null;
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="site-logo" aria-label="mory 홈">
          <Mark />
          <span>mory</span>
        </Link>
        <nav className="site-nav" aria-label="서비스">
          {NAV.map((n, i) => (
            <span key={n.href} className="site-nav-item">
              {i > 0 && <span className="site-nav-sep" aria-hidden="true">|</span>}
              <Link href={n.href} className={n.match(path) ? "on" : undefined} aria-current={n.match(path) ? "page" : undefined}>
                {n.label}
              </Link>
            </span>
          ))}
        </nav>
      </div>
    </header>
  );
}
