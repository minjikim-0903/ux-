"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UX_IN_MENU } from "@/lib/ux-status";
import { LogoutButton } from "./logout-button";

// 관리자 상단 탭: 뉴스레터 | 보안 | UX 진단(숨김). 로그인 화면에서는 안 보여요.
// UX 진단은 사이트에서 숨겨둔 상태라 "숨김" 뱃지를 달아요 (lib/ux-status.ts 의 UX_IN_MENU).
const TABS = [
  { href: "/admin/letter", label: "뉴스레터", badge: null, match: (p: string) => p.startsWith("/admin/letter") },
  { href: "/admin/security", label: "보안", badge: null, match: (p: string) => p.startsWith("/admin/security") },
  { href: "/admin", label: "UX 진단", badge: UX_IN_MENU ? null : "숨김", match: (p: string) => p === "/admin" },
];

export function AdminTabs() {
  const path = usePathname() ?? "";
  if (path.startsWith("/admin/login")) return null;
  return (
    <nav className="admin-tabs" aria-label="관리자 메뉴">
      <div className="admin-tabs-inner">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} className={t.match(path) ? "on" : undefined} aria-current={t.match(path) ? "page" : undefined}>
            {t.label}
            {t.badge && <span className="admin-tab-badge">{t.badge}</span>}
          </Link>
        ))}
        <span className="admin-tabs-spacer" />
        <LogoutButton />
      </div>
    </nav>
  );
}
