import "server-only";
import { notifySlack } from "./notify";
import { releaseStaleProcessing, releaseStaleSending } from "./repo";
import { BRAND } from "./brand";

// 시간 초과 등으로 도중에 멈춘 일을 찾아서 정리하고 슬랙으로 알려요.
// 크론마다(7시 생성 · 9시 발송 · 10시 점검) 맨 앞에서 불러요.
//  - 작성 중(processing)에 멈춤 → '중단됨'. 어드민에서 고치거나 다시 예약할 수 있어요.
//  - 발송 중(sending)에 멈춤 → '발송 실패'. 일부가 나갔을 수 있어 자동으로 다시 보내지 않아요.

export async function releaseStuck(): Promise<{ processing: number; sending: number }> {
  const [processing, sending] = await Promise.all([releaseStaleProcessing(), releaseStaleSending()]);
  if (processing.length) {
    await notifySlack(`⚠️ [${BRAND}] AI 작성 도중 멈춘 글을 '중단됨'으로 돌렸어요 (시간 초과 등). 어드민에서 다시 예약해주세요.\n${
      processing.map((p) => `「${p.title || p.topic || "(주제 없음)"}」(${p.source === "auto" ? "자동" : "수동"})`).join(", ")}`);
  }
  if (sending.length) {
    await notifySlack(`⚠️ [${BRAND}] 발송 도중 멈춘 글이 있어요. 일부만 나갔을 수 있어요. 확인 후 어드민에서 '발송 대기로 되돌리기'를 눌러주세요.\n${
      sending.map((p) => `「${p.title}」`).join(", ")}`);
  }
  return { processing: processing.length, sending: sending.length };
}
