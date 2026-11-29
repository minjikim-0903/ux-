import { NextResponse } from "next/server";
import { z } from "zod";
import { unsubscribe } from "@/lib/wellness/repo";

// 구독 해지. 두 군데서 불려요.
// 1) 해지 화면(/wellness/unsubscribe)의 버튼 → JSON { token }
// 2) 메일 앱의 "구독 해지" 버튼(List-Unsubscribe-Post) → ?token=... 로 POST
// GET으로는 해지하지 않고 해지 화면으로 보내요. 메일 보안 검사기가 링크를 미리 열어도 해지되지 않게요.

const Token = z.string().uuid();

export async function POST(req: Request) {
  const url = new URL(req.url);
  const body = await req.json().catch(() => null);
  const parsed = Token.safeParse(url.searchParams.get("token") ?? body?.token);
  if (!parsed.success) return NextResponse.json({ error: "해지 링크가 올바르지 않아요." }, { status: 400 });
  try {
    const ok = await unsubscribe(parsed.data);
    if (!ok) return NextResponse.json({ error: "구독 정보를 찾지 못했어요." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[wellness] 해지 실패:", (e as Error).message);
    return NextResponse.json({ error: "해지하지 못했어요. 잠시 후 다시 시도해주세요." }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  return NextResponse.redirect(new URL(`/wellness/unsubscribe?token=${encodeURIComponent(token)}`, req.url), 303);
}
