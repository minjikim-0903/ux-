import { NextResponse } from "next/server";
import { z } from "zod";
import { logFromRequest } from "@/lib/bot-log";
import { ipOf, previewLimited } from "@/lib/limits";
import { BRAND } from "@/lib/letter/brand";
import { notifySlack } from "@/lib/letter/notify";
import { addComment, getPublished, listComments } from "@/lib/letter/repo";
import { LINK } from "@/lib/letter/comment-rules";

// 댓글 보기(GET ?post=글ID) · 남기기(POST).
// 닉네임과 내용만 받아요. 링크가 들어간 댓글은 스팸이 많아서 받지 않아요.
// website 칸은 사람 눈에 안 보이는 봇 함정이에요. 채워져 있으면 성공한 척하고 저장하지 않아요.

const UUID = z.string().uuid();

const Body = z.object({
  postId: UUID,
  nickname: z.string().trim().max(20).optional(),
  body: z.string().trim().min(1, "내용을 적어주세요.").max(500, "500자까지 쓸 수 있어요."),
  website: z.string().optional(),
});

export async function GET(req: Request) {
  const id = UUID.safeParse(new URL(req.url).searchParams.get("post"));
  if (!id.success) return NextResponse.json({ error: "글을 찾을 수 없어요." }, { status: 400 });
  try {
    return NextResponse.json({ comments: await listComments(id.data) }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "댓글을 불러오지 못했어요." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (previewLimited(`comment:${ipOf(req)}`)) {
    await logFromRequest(req, "rate_limit", "댓글 요청 너무 많음");
    return NextResponse.json({ error: "댓글을 너무 자주 남겼어요. 잠시 후 다시 시도해주세요." }, { status: 429 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "입력값을 확인해주세요." }, { status: 400 });
  }
  const { postId, body, website } = parsed.data;
  if (website) return NextResponse.json({ ok: true });
  if (LINK.test(body)) return NextResponse.json({ error: "링크는 댓글에 넣을 수 없어요." }, { status: 400 });
  const nickname = parsed.data.nickname || "익명";
  try {
    const post = await getPublished(postId);
    if (!post) return NextResponse.json({ error: "글을 찾을 수 없어요." }, { status: 404 });
    const { comment, token } = await addComment(postId, nickname, body);
    await notifySlack(`[${BRAND} 댓글] "${post.title ?? ""}"에 ${nickname}: ${body.slice(0, 120)}`).catch(() => {});
    return NextResponse.json({ ok: true, comment, token });
  } catch (e) {
    console.error("[letter] 댓글 실패:", (e as Error).message);
    return NextResponse.json({ error: "댓글을 남기지 못했어요. 잠시 후 다시 시도해주세요." }, { status: 500 });
  }
}
