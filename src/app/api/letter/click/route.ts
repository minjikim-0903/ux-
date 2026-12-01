import { NextResponse } from "next/server";
import { isUuid, recordEmailEvents } from "@/lib/letter/repo";

// 메일 속 "웹에서 보기" 누름 기록 → 기록한 뒤 그 글로 보내요.
// 우리 글 주소로만 보내요 (다른 사이트로 보내는 데 악용되지 않게).
export async function GET(req: Request) {
  const u = new URL(req.url);
  const p = u.searchParams.get("p"), s = u.searchParams.get("s");
  if (!isUuid(p)) return NextResponse.redirect(new URL("/", u.origin), 302);
  if (isUuid(s)) await recordEmailEvents([{ post_id: p, subscriber_id: s, kind: "click" }]).catch(() => {});
  return NextResponse.redirect(new URL(`/letter/${p}?from=mail`, u.origin), 302);
}
