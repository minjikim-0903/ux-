import "server-only";
import { formatIssueDate, kstToday } from "./dates";
import { emailConfigProblem, sendBatch } from "./email";
import { notifySlack } from "./notify";
import { activeSubscribers, claimDueForSending, updatePost } from "./repo";
import { releaseStuck } from "./watchdog";
import { BRAND } from "./brand";

// 매일 아침 9시 발송. 오늘 발행일인 예약 글(자동 매일 + 수동 예약분)을 메일 한 통으로 묶어 보내요.
// 보내고 나면 글은 '발행됨'이 되어 웹 카드 목록에 올라가요.
// 실패해도 자동으로 다시 보내지 않아요 (일부가 이미 나갔을 수 있어서요). 슬랙으로 알리고, 어드민에서 '발송 대기로 되돌리기'를 눌러요.

export async function sendToday(): Promise<{ posts: number; sent: number; failed: number }> {
  const today = kstToday();
  const day = formatIssueDate(today);

  // 도중에 멈춘 작성·발송이 있으면 정리하고 알려요.
  await releaseStuck();

  const posts = await claimDueForSending(today);
  if (!posts.length) {
    await notifySlack(`⚠️ [${BRAND}] ${day} 보낼 글이 없어요. 자동 글 생성이 실패했는지 확인해주세요.`);
    return { posts: 0, sent: 0, failed: 0 };
  }

  const titles = posts.map((p) => `「${p.title}」(${p.source === "auto" ? "자동" : "수동"})`).join(", ");

  // 메일 설정이 아직 없으면 웹에만 발행해요 (구독 기능을 켜기 전 단계). 발송 상태는 '대기'로 두고 메일은 보내지 않아요.
  const configProblem = emailConfigProblem();
  if (configProblem) {
    await Promise.all(posts.map((p) => updatePost(p.id, { status: "published", send_status: "pending", sent_count: null })));
    await notifySlack(`✅ [${BRAND}] ${day} 웹에 발행했어요 (메일은 안 보냄 — ${configProblem})\n${titles}`);
    return { posts: posts.length, sent: 0, failed: 0 };
  }

  let sent = 0, failed = 0, errors: string[] = [];
  let subsCount = 0;
  try {
    const subs = await activeSubscribers();
    subsCount = subs.length;
    ({ sent, failed, errors } = await sendBatch(posts, subs));
  } catch (e) {
    errors = [(e as Error).message];
  }

  // 한 통이라도 나갔거나 구독자가 0명이면 발행됨. 하나도 못 보냈으면 예약 상태로 두고 '발송 실패'로 표시해요.
  const delivered = sent > 0 || (subsCount === 0 && errors.length === 0);
  const now = new Date().toISOString();
  await Promise.all(posts.map((p) => updatePost(p.id, delivered
    ? { status: "published", send_status: failed > 0 ? "failed" : "sent", sent_at: now, sent_count: sent }
    : { send_status: "failed" })));

  if (delivered && failed === 0) {
    await notifySlack(`✅ [${BRAND}] ${day} 발송 완료 — ${sent}명\n${titles}`);
  } else if (delivered) {
    await notifySlack(`⚠️ [${BRAND}] ${day} 일부 발송 실패 — 성공 ${sent}명, 실패 ${failed}명\n${titles}\n${errors.join("\n")}`);
  } else {
    await notifySlack(`❌ [${BRAND}] ${day} 발송 실패 — 한 통도 못 보냈어요. 원인을 고친 뒤 어드민에서 '발송 대기로 되돌리기'를 눌러주세요.\n${titles}\n${errors.join("\n")}`);
  }
  return { posts: posts.length, sent, failed };
}
