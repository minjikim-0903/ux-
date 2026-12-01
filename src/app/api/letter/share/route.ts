import { NextResponse } from "next/server";
import { z } from "zod";
import { ipOf, previewLimited } from "@/lib/limits";
import { recordShare } from "@/lib/letter/repo";

// 공유 기록: share = 공유 버튼을 누름, visit = 공유 링크(utm_source=share)로 들어옴. channel = utm_medium.
const Body = z.object({
  postId: z.string().uuid(),
  kind: z.enum(["share", "visit"]),
  channel: z.string().regex(/^[a-z0-9_-]{1,20}$/i).nullable().optional(),
  visitorId: z.string().uuid().nullable().optional(),
});

export async function POST(req: Request) {
  if (previewLimited(`share:${ipOf(req)}`)) return NextResponse.json({ ok: true });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "입력값을 확인해주세요." }, { status: 400 });
  const { postId, kind, channel, visitorId } = parsed.data;
  await recordShare({ post_id: postId, kind, channel: channel ?? null, visitor_id: visitorId ?? null }).catch(() => {});
  return NextResponse.json({ ok: true });
}
