import { NextResponse } from "next/server";
import { z } from "zod";
import { logFromRequest } from "@/lib/bot-log";
import { ipOf, previewLimited } from "@/lib/limits";
import { getPublished, isUuid, reactionCounts, setReaction } from "@/lib/letter/repo";

// 글 반응: 좋아요(like)·아쉬워요(meh). 브라우저(방문자 ID)마다 글 하나에 하나.
const Body = z.object({ postId: z.string().uuid(), visitorId: z.string().uuid(), kind: z.enum(["like", "meh"]).nullable() });

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const post = q.get("post"), visitor = q.get("visitor");
  if (!isUuid(post)) return NextResponse.json({ error: "글을 찾을 수 없어요." }, { status: 400 });
  try {
    return NextResponse.json(await reactionCounts(post, isUuid(visitor) ? visitor : null), { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "반응을 불러오지 못했어요." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (previewLimited(`reaction:${ipOf(req)}`)) {
    await logFromRequest(req, "rate_limit", "반응 요청 너무 많음");
    return NextResponse.json({ error: "요청이 많아요. 잠시 후 다시 시도해주세요." }, { status: 429 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "입력값을 확인해주세요." }, { status: 400 });
  const { postId, visitorId, kind } = parsed.data;
  try {
    if (!(await getPublished(postId))) return NextResponse.json({ error: "글을 찾을 수 없어요." }, { status: 404 });
    await setReaction(postId, visitorId, kind);
    return NextResponse.json(await reactionCounts(postId, visitorId));
  } catch {
    return NextResponse.json({ error: "반응을 저장하지 못했어요." }, { status: 500 });
  }
}
