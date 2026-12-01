import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { ADMIN_COOKIE, adminToken, sameText } from "@/lib/admin-session";
import { alwaysAllowed, judge } from "@/lib/access-block";
import { isBotUserAgent, logBotEvent } from "@/lib/bot-log";

// 0) 중국 접속, AI 학습 봇, 중국 봇, 수집 도구는 막고 기록해요. AI 검색 봇은 허용하고 기록해요 (lib/access-block.ts).
// 1) 그 밖에 봇처럼 보이는 접속은 기록만 해요 (검색 엔진, 링크 미리보기 등).
// 2) /admin 잠금. 로그인 쿠키가 없으면 /admin/login(비밀번호 입력 화면)으로 보내요.
//    ADMIN_PASSWORD가 없으면 /admin은 아예 열리지 않아요 (404).

export async function middleware(req: NextRequest, event: NextFetchEvent) {
  const { pathname } = req.nextUrl;
  const ua = req.headers.get("user-agent");

  // 0) 보안: 중국 접속·AI 학습 봇·중국 봇·수집 도구는 막고, AI 검색 봇은 허용하되 기록해요 (규칙: lib/access-block.ts).
  //    배포된 사이트에서만 동작해요 (내 컴퓨터 테스트는 그대로).
  if (process.env.VERCEL && !alwaysAllowed(pathname)) {
    const country = req.headers.get("x-vercel-ip-country");
    const v = judge(ua, country);
    if (v.action !== "pass") {
      event.waitUntil(logBotEvent({ kind: v.kind, path: pathname, userAgent: ua ?? "(없음)", detail: v.detail, country }));
      if (v.action === "block") return new NextResponse("Forbidden", { status: 403 });
      return NextResponse.next();
    }
  }

  if (isBotUserAgent(ua)) {
    event.waitUntil(logBotEvent({ kind: "bot_ua", path: pathname, userAgent: ua ?? "(없음)", detail: req.method }));
  }

  if (!pathname.startsWith("/admin")) return NextResponse.next();

  const password = process.env.ADMIN_PASSWORD;
  if (!password) return new NextResponse("Not found", { status: 404 });
  if (pathname === "/admin/login") return NextResponse.next();

  const cookie = req.cookies.get(ADMIN_COOKIE)?.value ?? "";
  if (cookie && sameText(cookie, await adminToken(password))) return NextResponse.next();

  return NextResponse.redirect(new URL("/admin/login", req.url));
}

// 정적 파일(_next, 이미지, 아이콘)은 빼고 모든 경로에서 돌아요.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
