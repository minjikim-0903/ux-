import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-session";
import { deleteComment } from "@/lib/letter/repo";

// 관리자: 댓글 삭제.
type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(req: Request, { params }: Ctx) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: "관리자 로그인이 필요해요." }, { status: 401 });
  const { id } = await params;
  try {
    const ok = await deleteComment(id);
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "댓글이 없어요." }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "댓글을 지우지 못했어요." }, { status: 500 });
  }
}
