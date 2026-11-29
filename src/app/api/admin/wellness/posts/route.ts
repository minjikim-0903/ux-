import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-session";
import { PostFields, toInput } from "@/lib/wellness/fields";
import { createPost } from "@/lib/wellness/repo";

// 수동 글 새로 만들기 (임시저장). 예약은 /[id]/schedule에서 해요.

export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: "관리자 로그인이 필요해요." }, { status: 401 });
  const parsed = PostFields.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "입력값을 확인해주세요." }, { status: 400 });
  try {
    const post = await createPost("manual", { ...toInput(parsed.data), status: "draft" });
    return NextResponse.json({ post });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
