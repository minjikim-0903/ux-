import "server-only";
import { bodyToHtml, escapeHtml } from "./body";
import { formatIssueDate } from "./dates";
import type { Post, Subscriber } from "./repo";
import { safeCover } from "./schema";

// 메일은 Resend(https://resend.com) API로 보내요. 패키지 없이 fetch만 써요.
// 필요한 환경 변수: RESEND_API_KEY, NEWSLETTER_FROM("웰니스 레터 <letter@내도메인>"), SITE_URL

export function siteUrl(): string {
  return (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export function emailConfigProblem(): string | null {
  if (!process.env.RESEND_API_KEY) return "RESEND_API_KEY가 없어요.";
  if (!process.env.NEWSLETTER_FROM) return "NEWSLETTER_FROM(보내는 사람 주소)이 없어요.";
  if (!process.env.SITE_URL) return "SITE_URL이 없어요. 메일 속 링크를 만들 수 없어요.";
  return null;
}

const S = {
  h2: "font-size:18px;margin:28px 0 8px;color:#15181e;",
  p: "font-size:15px;line-height:1.75;margin:0 0 14px;color:#2b3038;",
  ul: "margin:0 0 14px;padding-left:20px;",
  li: "font-size:15px;line-height:1.75;margin:0 0 6px;color:#2b3038;",
};

function postHtml(p: Post): string {
  const c = safeCover(p.cover);
  const url = `${siteUrl()}/wellness/${p.id}`;
  return `
<div style="border-radius:16px;padding:28px 24px;background:linear-gradient(135deg,${c.from},${c.to});background-color:${c.from};">
  <div style="font-size:40px;line-height:1;">${escapeHtml(c.emoji)}</div>
  <h1 style="font-size:22px;line-height:1.35;margin:14px 0 6px;color:#15181e;">${escapeHtml(p.title ?? "")}</h1>
  <p style="font-size:14px;line-height:1.6;margin:0;color:#3b424d;">${escapeHtml(p.summary ?? "")}</p>
</div>
<div style="padding:20px 4px 8px;">${bodyToHtml(p.body ?? "", S)}</div>
<p style="margin:0 0 32px;"><a href="${url}" style="font-size:14px;color:#7a5200;">웹에서 보기 →</a></p>`;
}

export function buildEmail(posts: Post[], sub: Subscriber): { subject: string; html: string; unsubscribeUrl: string } {
  const unsubscribeUrl = `${siteUrl()}/wellness/unsubscribe?token=${sub.unsubscribed_token}`;
  const date = posts[0]?.publish_date ? formatIssueDate(posts[0].publish_date) : "";
  const first = posts[0]?.title?.trim() || "오늘의 웰니스 레터";
  const subject = posts.length <= 1 ? first : `${first} 외 ${posts.length - 1}편`;
  const html = `<!doctype html><html lang="ko"><body style="margin:0;background:#f5f6f8;">
<div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;">
  <p style="font-size:12px;color:#5a6270;margin:0 0 12px;">웰니스 레터 · ${escapeHtml(date)}</p>
  ${posts.map(postHtml).join('<hr style="border:0;border-top:1px solid #e1e4e9;margin:8px 0 32px;">')}
  <p style="font-size:12px;line-height:1.6;color:#8a919c;margin:0;border-top:1px solid #e1e4e9;padding-top:16px;">
    이 메일은 웰니스 레터를 구독한 ${escapeHtml(sub.email)}로 보냈어요.<br>
    더 받고 싶지 않으면 <a href="${unsubscribeUrl}" style="color:#5a6270;">구독 해지</a>를 눌러주세요.
  </p>
</div></body></html>`;
  return { subject, html, unsubscribeUrl };
}

const RESEND = "https://api.resend.com";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Resend에 보내요. 요청이 많다(429)거나 서버 오류(5xx)면 기다렸다가 최대 3번 다시 보내요.
 * 같은 idempotencyKey로 다시 보내면 Resend가 24시간 안의 중복을 걸러줘서, 재시도해도 두 번 가지 않아요.
 */
async function resendPost(path: string, body: unknown, idempotencyKey: string): Promise<{ ok: true } | { ok: false; error: string }> {
  let last = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(`${RESEND}${path}`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "content-type": "application/json",
          "idempotency-key": idempotencyKey,
        },
        body: JSON.stringify(body),
      });
      if (res.ok) return { ok: true };
      last = `${res.status} ${(await res.text()).slice(0, 200)}`;
      // 409: 같은 키의 이전 요청을 아직 처리 중이에요. 기다렸다 다시 물어보면 결과를 받아요.
      if (res.status !== 429 && res.status !== 409 && res.status < 500) return { ok: false, error: last };
      const wait = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(wait) && wait > 0 ? wait * 1000 : 1000 * 2 ** attempt);
    } catch (e) {
      last = (e as Error).message;
      await sleep(1000 * 2 ** attempt);
    }
  }
  return { ok: false, error: last };
}

async function keyOf(parts: string[]): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("|")));
  return "wellness-" + Array.from(new Uint8Array(hash).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** 구독자 여러 명에게 보내요. Resend batch(한 번에 100통)로 나눠, 초당 2번을 넘지 않게 천천히 보내요. */
export async function sendBatch(posts: Post[], subs: Subscriber[]): Promise<{ sent: number; failed: number; errors: string[] }> {
  const from = process.env.NEWSLETTER_FROM!;
  const postKey = posts.map((p) => p.id).sort().join(",");
  let sent = 0, failed = 0;
  const errors: string[] = [];

  for (let i = 0; i < subs.length; i += 100) {
    if (i > 0) await sleep(600);
    const chunk = subs.slice(i, i + 100);
    const payload = chunk.map((s) => {
      const m = buildEmail(posts, s);
      return {
        from, to: [s.email], subject: m.subject, html: m.html,
        headers: {
          // 메일 앱의 "구독 해지" 버튼. 원클릭은 POST, 그 외에는 GET으로 해지 화면이 열려요.
          "List-Unsubscribe": `<${siteUrl()}/api/wellness/unsubscribe?token=${s.unsubscribed_token}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      };
    });
    const r = await resendPost("/emails/batch", payload, await keyOf([postKey, ...chunk.map((s) => s.id)]));
    if (r.ok) sent += chunk.length;
    else { failed += chunk.length; errors.push(r.error); }
  }
  return { sent, failed, errors };
}

/** 구독 확인 메일. 이 메일의 버튼을 눌러야 구독돼요. */
export async function sendConfirmEmail(email: string, token: string): Promise<{ ok: boolean; error?: string }> {
  const url = `${siteUrl()}/wellness/confirm?token=${token}`;
  if (emailConfigProblem()) {
    // 로컬 개발: 메일 설정이 없으면 확인 링크를 서버 로그에 남겨요.
    console.log(`[wellness] 메일 설정이 없어 확인 메일을 보내지 않았어요. 확인 링크: ${url}`);
    return { ok: false, error: emailConfigProblem() ?? undefined };
  }
  const html = `<!doctype html><html lang="ko"><body style="margin:0;background:#f5f6f8;">
<div style="max-width:520px;margin:0 auto;padding:32px 16px;font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;">
  <h1 style="font-size:20px;margin:0 0 12px;color:#15181e;">웰니스 레터 구독을 확인해주세요</h1>
  <p style="font-size:15px;line-height:1.7;color:#2b3038;margin:0 0 20px;">아래 버튼을 누르면 매일 아침 9시에 웰니스 레터를 보내드려요.</p>
  <p style="margin:0 0 24px;"><a href="${url}" style="display:inline-block;background:#15181e;color:#ffffff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:600;">구독 확인하기</a></p>
  <p style="font-size:12px;line-height:1.6;color:#8a919c;margin:0;">직접 신청하지 않았다면 이 메일을 무시해주세요. 버튼을 누르지 않으면 레터는 가지 않아요.</p>
</div></body></html>`;
  // 같은 사람이 1시간 안에 여러 번 눌러도 확인 메일은 한 통만.
  const hour = new Date().toISOString().slice(0, 13);
  const r = await resendPost("/emails", {
    from: process.env.NEWSLETTER_FROM, to: [email], subject: "웰니스 레터 구독을 확인해주세요", html,
  }, await keyOf(["confirm", email, hour]));
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}
