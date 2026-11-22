import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin, userFromRequest } from "@/lib/supabase/server";

// 리포트 아래 피드백 팝업의 답을 저장해요. 브라우저(익명 계정)마다 한 줄이에요.
// 길이·값 제한은 팝업(ai-made-popup.tsx)과 DB check(20261122100000_add_feedback.sql)와 같게 맞춰요.
const BodySchema = z.object({
  ai_made: z.boolean(),
  ai_tool: z.string().max(40).nullable().optional(),
  job_role: z.string().max(40).nullable().optional(),
  ux_helpful: z.enum(["yes", "no", "unsure"]).nullable().optional(),
  feedback: z.string().trim().max(1000).nullable().optional(),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "요청 형식이 올바르지 않아요." }, { status: 400 });
  }
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "임시 계정을 확인하지 못했어요." }, { status: 401 });

  const sb = supabaseAdmin();
  const { ai_made, ai_tool, job_role, ux_helpful, feedback } = parsed.data;
  const tool = ai_made ? ai_tool || null : null;

  // 자기 진단에서만 답할 수 있어요.
  const { data: own } = await sb.from("diagnoses").select("id").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!own) return NextResponse.json({ error: "진단을 찾을 수 없어요." }, { status: 404 });

  // 브라우저마다 한 줄. 이미 있으면 새 답으로 바꿔요.
  const { error } = await sb.from("feedback").upsert(
    {
      user_id: user.id,
      diagnosis_id: id,
      ai_made,
      ai_tool: tool,
      job_role: job_role || null,
      ux_helpful: ux_helpful ?? null,
      feedback: feedback || null,
    },
    { onConflict: "user_id" },
  );
  if (error) return NextResponse.json({ error: "저장하지 못했어요." }, { status: 500 });

  // 진단한 서비스가 AI로 만든 것인지도 그 진단에 함께 남겨요 (도구별 분석용).
  await sb.from("diagnoses").update({ ai_made, ai_tool: tool }).eq("id", id);
  return NextResponse.json({ ok: true });
}
