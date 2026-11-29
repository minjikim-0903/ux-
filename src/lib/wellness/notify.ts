import "server-only";

// 슬랙 알림. SLACK_WEBHOOK_URL(Incoming Webhook)이 없으면 서버 로그에만 남겨요.
// 알림이 실패해도 발행·발송은 그대로 진행해요.

export async function notifySlack(text: string): Promise<void> {
  const url = process.env.SLACK_WEBHOOK_URL;
  if (!url) {
    console.log("[slack 미설정]", text);
    return;
  }
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) console.error("[slack] 알림 실패:", res.status);
  } catch (e) {
    console.error("[slack] 알림 실패:", (e as Error).message);
  }
}
