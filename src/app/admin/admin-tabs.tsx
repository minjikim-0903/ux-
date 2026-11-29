"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoutButton } from "./logout-button";

// 관리자 상단 탭: UX 진단 | 뉴스레터. 로그인 화면에서는 안 보여요.
const TABS = [
  { href: "/admin", label: "UX 진단", match: (p: string) => p === "/admin" },
  { href: "/admin/letter", label: "뉴스레터", match: (p: string) => p.startsWith("/admin/letter") },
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
          </Link>
        ))}
        <span className="admin-tabs-spacer" />
        <LogoutButton />
      </div>
    </nav>
  );
}
