import { NextResponse } from "next/server";
import { z } from "zod";
import { logFromRequest } from "@/lib/bot-log";
import { ipOf, previewLimited } from "@/lib/limits";
import { subscribe } from "@/lib/wellness/repo";

// 구독 신청. 수신 동의 체크가 있어야 받고, 바로 구독돼요.
// 이미 구독 중이어도 똑같이 성공으로 답해요. 남의 주소로 구독 여부를 떠볼 수 없게요.
// website 칸은 사람 눈에 안 보이는 봇 함정이에요. 채워져 있으면 성공한 척하고 저장하지 않아요.

const Body = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  consent: z.literal(true),
  website: z.string().optional(),
});

export async function POST(req: Request) {
  if (previewLimited(`subscribe:${ipOf(req)}`)) {
    await logFromRequest(req, "rate_limit", "뉴스레터 구독 요청 너무 많음");
    return NextResponse.json({ error: "요청이 많아요. 잠시 후 다시 시도해주세요." }, { status: 429 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "이메일 주소와 수신 동의를 확인해주세요." }, { status: 400 });
  }
  if (parsed.data.website) return NextResponse.json({ ok: true });
  try {
    await subscribe(parsed.data.email);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[wellness] 구독 실패:", (e as Error).message);
    return NextResponse.json({ error: "구독하지 못했어요. 잠시 후 다시 시도해주세요." }, { status: 500 });
  }
}
