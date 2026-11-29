import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/wellness/cron-auth";
import { kstToday } from "@/lib/wellness/dates";
import { publishAuto } from "@/lib/wellness/pipeline";
import { releaseStuck } from "@/lib/wellness/watchdog";

// 매일 아침 7시(한국) 자동 글 한 편을 만들어 오늘 9시 발송으로 예약해요. (vercel.json)

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let result;
  try {
    await releaseStuck();
    result = await publishAuto(kstToday());
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
  if ("skipped" in result) return NextResponse.json({ ok: true, skipped: result.skipped });
  if (!result.ok) return NextResponse.json({ ok: false, step: result.step, error: result.error }, { status: 500 });
  return NextResponse.json({ ok: true, id: result.post.id, title: result.post.title });
}
