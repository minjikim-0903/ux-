import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminRequest } from "@/lib/admin-session";
import { canStillSend } from "@/lib/letter/dates";
import { publishManual } from "@/lib/letter/pipeline";
import { getPost } from "@/lib/letter/repo";

// 수동 글 예약: 공통 파이프라인(검수 → 제목·표지·메타·요약 → 저장)을 돌리고, 발행일 아침 9시에 보내요.
// AI가 여러 번 쓰고 검수하니까 1~3분 걸릴 수 있어요.

export const maxDuration = 300;

const Body = z.object({ publish_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
type Ctx = { params: Promise<{ id: string }> };

const STATUS_BLOCK: Record<string, string> = {
  processing: "AI가 지금 쓰고 있어요. 잠시 후 새로고침해주세요.",
  scheduled: "이미 예약된 글이에요.",
  published: "이미 발송된 글이에요.",
};

export async function POST(req: Request, { params }: Ctx) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: "관리자 로그인이 필요해요." }, { status: 401 });
  const { id } = await params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "발행일을 골라주세요." }, { status: 400 });
  const date = parsed.data.publish_date;
  if (!canStillSend(date)) {
    return NextResponse.json({ error: "그날 9시 발송이 이미 지났어요. 이후 날짜를 골라주세요." }, { status: 400 });
  }

  const post = await getPost(id);
  if (!post) return NextResponse.json({ error: "글이 없어요." }, { status: 404 });
  if (post.source !== "manual") return NextResponse.json({ error: "자동 글은 예약할 수 없어요." }, { status: 400 });
  if (post.input_mode === "seed" && !post.topic && !post.videos?.length) return NextResponse.json({ error: "주제나 참고 영상을 넣어주세요." }, { status: 400 });
  if (post.input_mode === "raw" && !post.body) return NextResponse.json({ error: "본문을 넣어주세요." }, { status: 400 });

  const result = await publishManual(id, date);
  if ("busy" in result) {
    const now = await getPost(id);
    return NextResponse.json({ error: STATUS_BLOCK[now?.status ?? ""] ?? "지금은 예약할 수 없는 상태예요." }, { status: 409 });
  }
  if (!result.ok) {
    return NextResponse.json({ error: `${result.step} 단계에서 멈췄어요. ${result.error}`, post: result.post }, { status: 422 });
  }
  return NextResponse.json({ post: result.post });
}
