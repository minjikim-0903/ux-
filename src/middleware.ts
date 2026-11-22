import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { ADMIN_COOKIE, adminToken, sameText } from "@/lib/admin-session";
import { isBotUserAgent, logBotEvent } from "@/lib/bot-log";

// 1) 봇처럼 보이는 접속을 기록해요 (모든 페이지·API). 막지는 않고 기록만 해요.
// 2) /admin 잠금. 로그인 쿠키가 없으면 /admin/login(비밀번호 입력 화면)으로 보내요.
//    ADMIN_PASSWORD가 없으면 /admin은 아예 열리지 않아요 (404).

export async function middleware(req: NextRequest, event: NextFetchEvent) {
  const { pathname } = req.nextUrl;
  const ua = req.headers.get("user-agent");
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
