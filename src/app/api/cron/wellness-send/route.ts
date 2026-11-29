import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/wellness/cron-auth";
import { sendToday } from "@/lib/wellness/send";

// 매일 아침 9시(한국) 오늘 발행일인 글을 구독자에게 보내고, 결과를 슬랙으로 알려요. (vercel.json)

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, ...(await sendToday()) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
