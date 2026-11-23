import { NextResponse } from "next/server";
import { z } from "zod";
import { isBotUserAgent, logFromRequest } from "@/lib/bot-log";
import { supabaseAdmin } from "@/lib/supabase/server";

// 조회수 기록. 페이지 경로와 브라우저마다 무작위로 만든 방문자 ID만 받아요 (IP·기기 정보는 저장하지 않아요).
const BodySchema = z.object({
  path: z.string().startsWith("/").max(200),
  visitor_id: z.string().uuid(),
});

export async function POST(req: Request) {
  // 내 컴퓨터(npm run dev)에서 테스트한 방문과, 봇(Vercel 배포 확인 로봇 등)의 방문은 조회수에 세지 않아요.
  if (process.env.NODE_ENV !== "production" || isBotUserAgent(req.headers.get("user-agent"))) {
    return NextResponse.json({ ok: true });
  }
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    await logFromRequest(req, "bad_request", "조회수 요청 형식 오류");
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  // 리포트 주소(/r/{id})는 경로 모양만 남겨요. 어떤 진단을 봤는지는 조회수에 필요 없어요.
  const path = parsed.data.path.startsWith("/r/") ? "/r/[id]" : parsed.data.path.split("?")[0];
  if (path.startsWith("/admin")) return NextResponse.json({ ok: true });
  const { error } = await supabaseAdmin().from("page_views").insert({ path, visitor_id: parsed.data.visitor_id });
  if (error) console.error("[view] 조회 기록 실패:", error.message);
  return NextResponse.json({ ok: true });
}
