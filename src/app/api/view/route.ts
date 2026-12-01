import { NextResponse } from "next/server";
import { z } from "zod";
import { isBotUserAgent, logFromRequest } from "@/lib/bot-log";
import { supabaseAdmin } from "@/lib/supabase/server";
import { classifySource } from "@/lib/traffic-source";

// 조회수 기록. 페이지 경로와 브라우저마다 무작위로 만든 방문자 ID만 받아요 (IP·기기 정보는 저장하지 않아요).
const BodySchema = z.object({
  path: z.string().startsWith("/").max(200),
  visitor_id: z.string().uuid(),
  entry: z.literal(true).optional(),
  referrer_host: z.string().max(253).optional(),
  utm_source: z.string().max(100).optional(),
  from: z.string().max(20).optional(),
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
  // 유입 경로: 이 탭에서 처음 연 페이지(entry)에서만 정해요. 사이트 안에서 옮겨 다닌 건 비워둬요.
  const d = parsed.data;
  const source = !d.entry ? null : d.from === "mail" ? "mail" : classifySource(d.utm_source, d.referrer_host, new URL(req.url).hostname);
  const { error } = await supabaseAdmin().from("page_views").insert({ path, visitor_id: d.visitor_id, source });
  if (error) console.error("[view] 조회 기록 실패:", error.message);
  return NextResponse.json({ ok: true });
}
