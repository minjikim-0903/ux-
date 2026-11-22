import { NextResponse } from "next/server";
import { logFromRequest } from "@/lib/bot-log";
import { ADMIN_COOKIE, ADMIN_COOKIE_MAX_AGE, adminToken, sameText } from "@/lib/admin-session";

// 관리자 비밀번호 확인 → 맞으면 로그인 쿠키(7일)를 줘요. DELETE는 로그아웃.

export async function POST(req: Request) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return NextResponse.json({ error: "관리자 페이지가 꺼져 있어요." }, { status: 404 });

  const body = await req.json().catch(() => null);
  const given = typeof body?.password === "string" ? body.password : "";
  if (!sameText(given, password)) {
    await logFromRequest(req, "admin_login_failed", "관리자 비밀번호 틀림");
    // 비밀번호를 빠르게 여러 번 넣어보는 걸 늦춰요.
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "비밀번호가 맞지 않아요." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, await adminToken(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: ADMIN_COOKIE_MAX_AGE,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
