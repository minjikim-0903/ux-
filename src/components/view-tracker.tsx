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

let sentEntry = false;
/** 이 탭에서 처음 연 페이지일 때만 유입 정보(리퍼러 사이트 이름, utm_source, 메일에서 왔는지)를 줘요. */
function entryInfo(): { entry?: true; referrer_host?: string; utm_source?: string; from?: string } {
  if (sentEntry) return {};
  sentEntry = true;
  const q = new URLSearchParams(location.search);
  let host = "";
  try { host = document.referrer ? new URL(document.referrer).hostname : ""; } catch { /* 넘어가요 */ }
  return { entry: true, referrer_host: host || undefined, utm_source: q.get("utm_source") ?? undefined, from: q.get("from") ?? undefined };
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
      // 유입 경로: 처음 들어온 페이지에서만 이전 사이트(리퍼러)와 utm_source를 같이 보내요 (사이트 이름만 써요).
      body: JSON.stringify({ path, visitor_id: visitorId(), ...entryInfo() }),
      keepalive: true,
    }).catch(() => {});
  }, [path]);
  return null;
}
