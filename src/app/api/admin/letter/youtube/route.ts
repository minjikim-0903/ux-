import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminRequest } from "@/lib/admin-session";
import { VideoError, fetchVideo } from "@/lib/letter/youtube";

// 어드민 글쓰기: 유튜브 주소로 제목 · 채널 · 설명을 가져와요.

export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: "관리자 로그인이 필요해요." }, { status: 401 });
  const body = z.object({ url: z.string().max(500) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "유튜브 주소를 넣어주세요." }, { status: 400 });
  try {
    return NextResponse.json({ video: await fetchVideo(body.data.url) });
  } catch (e) {
    const status = e instanceof VideoError ? 422 : 500;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }
}
