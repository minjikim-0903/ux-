import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/wellness/cron-auth";
import { releaseStuck } from "@/lib/wellness/watchdog";

// 매일 오전 11시(한국) 점검. 9시 발송이 도중에 멈췄으면 그날 안에 슬랙으로 알려요. (vercel.json)

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, released: await releaseStuck() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
