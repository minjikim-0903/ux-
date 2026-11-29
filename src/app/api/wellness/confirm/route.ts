import { NextResponse } from "next/server";
import { z } from "zod";
import { confirmSubscription } from "@/lib/wellness/repo";

// 구독 확인. 확인 화면의 버튼(POST)으로만 확인해요. 메일 보안 검사기가 링크만 열어서는 구독되지 않게요.

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const token = z.string().uuid().safeParse(body?.token);
  if (!token.success) return NextResponse.json({ error: "확인 링크가 올바르지 않아요." }, { status: 400 });
  try {
    if (!(await confirmSubscription(token.data))) return NextResponse.json({ error: "구독 신청을 찾지 못했어요." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[wellness] 구독 확인 실패:", (e as Error).message);
    return NextResponse.json({ error: "확인하지 못했어요. 잠시 후 다시 시도해주세요." }, { status: 500 });
  }
}
