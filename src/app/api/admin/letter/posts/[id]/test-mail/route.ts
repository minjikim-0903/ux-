import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminRequest } from "@/lib/admin-session";
import { sendTest } from "@/lib/letter/email";
import { getPost } from "@/lib/letter/repo";

// 관리자: 글 한 편을 한 주소로 테스트 발송. 발송 상태는 바꾸지 않아요.
type Ctx = { params: Promise<{ id: string }> };
const Body = z.object({ to: z.string().trim().toLowerCase().email().max(254) });

export async function POST(req: Request, { params }: Ctx) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: "관리자 로그인이 필요해요." }, { status: 401 });
  const { id } = await params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "이메일 주소를 확인해주세요." }, { status: 400 });
  const post = await getPost(id).catch(() => null);
  if (!post) return NextResponse.json({ error: "글이 없어요." }, { status: 404 });
  const r = await sendTest([post], parsed.data.to);
  if (!r.ok) {
    const hint = /only send testing emails|verify a domain/i.test(r.error)
      ? " Resend 테스트 주소로는 Resend 가입 이메일에만 보낼 수 있어요. 도메인을 인증하고 NEWSLETTER_FROM을 넣으면 누구에게나 보낼 수 있어요."
      : "";
    return NextResponse.json({ error: `보내지 못했어요: ${r.error.slice(0, 160)}${hint}` }, { status: 502 });
  }
  return NextResponse.json({ ok: true, from: r.from });
}
