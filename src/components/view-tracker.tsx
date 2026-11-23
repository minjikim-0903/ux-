"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const VISITOR_KEY = "visitor-id";

/** 브라우저마다 무작위 방문자 ID 하나. 저장이 막힌 환경이면 매번 새로 만들어요. */
function visitorId(): string {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) { id = crypto.randomUUID(); localStorage.setItem(VISITOR_KEY, id); }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/** 페이지를 열 때마다 조회수 1을 남겨요. /admin은 세지 않아요. layout.tsx에 한 번만 둬요. */
export function ViewTracker() {
  const path = usePathname();
  useEffect(() => {
    if (!path || path.startsWith("/admin")) return;
    // 관리자로 로그인한 적 있는 브라우저(= 나)는 세지 않아요.
    try { if (localStorage.getItem("skip-view-tracking") === "1") return; } catch { /* 넘어가요 */ }
    fetch("/api/view", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path, visitor_id: visitorId() }),
      keepalive: true,
    }).catch(() => {});
  }, [path]);
  return null;
}
