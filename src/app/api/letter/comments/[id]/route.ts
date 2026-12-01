import { NextResponse } from "next/server";
import { z } from "zod";
import { logFromRequest } from "@/lib/bot-log";
import { ipOf, previewLimited } from "@/lib/limits";
import { LINK } from "@/lib/letter/comment-rules";
import { deleteOwnComment, editOwnComment, isUuid } from "@/lib/letter/repo";

// 댓글 고치기(PATCH)·지우기(DELETE): 댓글을 쓴 브라우저의 작성자 열쇠(token)가 맞을 때만 돼요.
// 관리자 삭제는 /api/admin/letter/comments/[id] 에 따로 있어요.
type Ctx = { params: Promise<{ id: string }> };
const Token = z.string().regex(/^[0-9a-f]{64}$/);
const EditBody = z.object({ token: Token, body: z.string().trim().min(1, "내용을 적어주세요.").max(500, "500자까지 쓸 수 있어요.") });
const DeleteBody = z.object({ token: Token });

async function limited(req: Request): Promise<NextResponse | null> {
  if (!previewLimited(`comment:${ipOf(req)}`)) return null;
  await logFromRequest(req, "rate_limit", "댓글 고치기·지우기 너무 많음");
  return NextResponse.json({ error: "요청이 많아요. 잠시 후 다시 시도해주세요." }, { status: 429 });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const tooMany = await limited(req); if (tooMany) return tooMany;
  const { id } = await params;
  const parsed = EditBody.safeParse(await req.json().catch(() => null));
  if (!isUuid(id) || !parsed.success) return NextResponse.json({ error: parsed.success ? "댓글을 찾을 수 없어요." : parsed.error.issues[0]?.message ?? "입력값을 확인해주세요." }, { status: 400 });
  if (LINK.test(parsed.data.body)) return NextResponse.json({ error: "링크는 댓글에 넣을 수 없어요." }, { status: 400 });
  try {
    const c = await editOwnComment(id, parsed.data.token, parsed.data.body);
    return c ? NextResponse.json({ ok: true, comment: c }) : NextResponse.json({ error: "내가 쓴 댓글만 고칠 수 있어요." }, { status: 403 });
  } catch {
    return NextResponse.json({ error: "댓글을 고치지 못했어요." }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const tooMany = await limited(req); if (tooMany) return tooMany;
  const { id } = await params;
  const parsed = DeleteBody.safeParse(await req.json().catch(() => null));
  if (!isUuid(id) || !parsed.success) return NextResponse.json({ error: "댓글을 찾을 수 없어요." }, { status: 400 });
  try {
    const ok = await deleteOwnComment(id, parsed.data.token);
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "내가 쓴 댓글만 지울 수 있어요." }, { status: 403 });
  } catch {
    return NextResponse.json({ error: "댓글을 지우지 못했어요." }, { status: 500 });
  }
}
