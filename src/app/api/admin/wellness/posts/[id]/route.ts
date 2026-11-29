import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminRequest } from "@/lib/admin-session";
import { PostFields, toInput } from "@/lib/wellness/fields";
import { deletePostIf, getPost, updatePostIf } from "@/lib/wellness/repo";

// 수동 글 임시저장(PUT) · 발송 대기로 되돌리기(PATCH) · 삭제(DELETE).
// 예약된 글을 고쳐 저장하면 예약이 풀리고 임시저장으로 돌아가요. 다시 예약하면 검수부터 다시 해요.
// AI가 쓰는 중(processing)이거나 발송 중(sending)인 글은 건드리지 않아요.

type Ctx = { params: Promise<{ id: string }> };
const unauthorized = () => NextResponse.json({ error: "관리자 로그인이 필요해요." }, { status: 401 });

async function blockedReason(id: string): Promise<{ error: string; status: number }> {
  const p = await getPost(id);
  if (!p) return { error: "글이 없어요.", status: 404 };
  if (p.status === "published") return { error: "이미 발송된 글은 고칠 수 없어요.", status: 409 };
  if (p.status === "processing") return { error: "AI가 지금 쓰고 있어요. 잠시 후 다시 시도해주세요.", status: 409 };
  if (p.send_status === "sending") return { error: "지금 발송 중이에요.", status: 409 };
  if (p.source === "auto") return { error: "자동 글은 고칠 수 없어요. 삭제만 할 수 있어요.", status: 409 };
  return { error: "지금은 바꿀 수 없는 상태예요. 새로고침해주세요.", status: 409 };
}

export async function PUT(req: Request, { params }: Ctx) {
  if (!(await isAdminRequest(req))) return unauthorized();
  const { id } = await params;
  const parsed = PostFields.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "입력값을 확인해주세요." }, { status: 400 });
  try {
    const current = await getPost(id);
    if (current?.source !== "manual") {
      const b = await blockedReason(id);
      return NextResponse.json({ error: b.error }, { status: b.status });
    }
    const post = await updatePostIf(id, { status: ["draft", "scheduled", "failed"], notSendStatus: "sending" },
      { ...toInput(parsed.data), status: "draft", is_scheduled: false, send_status: "pending" });
    if (!post) {
      const b = await blockedReason(id);
      return NextResponse.json({ error: b.error }, { status: b.status });
    }
    return NextResponse.json({ post });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** 발송에 실패한 예약 글을 다시 '발송 대기'로. 발행일이 지났으면 다음 날 아침 9시에 나가요. */
export async function PATCH(req: Request, { params }: Ctx) {
  if (!(await isAdminRequest(req))) return unauthorized();
  const { id } = await params;
  const body = z.object({ action: z.literal("requeue") }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "잘못된 요청이에요." }, { status: 400 });
  try {
    const post = await updatePostIf(id, { status: ["scheduled"], sendStatus: "failed" }, { send_status: "pending" });
    if (!post) return NextResponse.json({ error: "발송 실패 상태인 예약 글만 되돌릴 수 있어요." }, { status: 409 });
    return NextResponse.json({ post });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  if (!(await isAdminRequest(req))) return unauthorized();
  const { id } = await params;
  try {
    if (await deletePostIf(id, ["draft", "scheduled", "failed"])) return NextResponse.json({ ok: true });
    const b = await blockedReason(id);
    return NextResponse.json({ error: b.error }, { status: b.status });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
