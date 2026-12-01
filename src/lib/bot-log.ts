// 봇·의심 활동 기록 (bot_events 테이블). 관리자 페이지에서 봐요.
// middleware(엣지)에서도 쓰려고 supabase 클라이언트 대신 REST를 fetch로 직접 불러요.
// 기록에 실패해도 원래 요청에는 영향을 주지 않아요.

export type BotKind = "bot_ua" | "rate_limit" | "blocked_url" | "bad_request" | "no_auth" | "admin_login_failed"
  | "ai_search" | "ai_train" | "cn_bot" | "scraper" | "geo_block";

// 브라우저 이름표(user agent)에 이런 말이 있으면 사람이 아닌 프로그램으로 봐요.
const BOT_UA =
  /bot|crawl|spider|slurp|scrapy|curl|wget|python|httpx|aiohttp|go-http|java\/|okhttp|axios|node-fetch|undici|headless|puppeteer|playwright|phantom|selenium|postman|insomnia|libwww|httpclient|ruby|perl|php\//i;

export function isBotUserAgent(ua: string | null): boolean {
  return !ua || BOT_UA.test(ua);
}

const cut = (s: string | null | undefined, n: number) => (s ? s.slice(0, n) : null);

export async function logBotEvent(e: {
  kind: BotKind;
  path?: string;
  detail?: string;
  userAgent?: string | null;
  userId?: string | null;
  country?: string | null;
}): Promise<void> {
  // 내 컴퓨터(npm run dev)에서 테스트한 건 기록하지 않아요. 배포된 사이트에서만 남겨요.
  if (process.env.NODE_ENV !== "production") return;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  try {
    await fetch(`${url}/rest/v1/bot_events`, {
      method: "POST",
      headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json", prefer: "return=minimal" },
      body: JSON.stringify({
        kind: e.kind,
        path: cut(e.path, 200),
        detail: cut(e.detail, 300),
        user_agent: cut(e.userAgent, 300),
        user_id: e.userId ?? null,
        country: cut(e.country, 2),
      }),
    });
  } catch {
    /* 기록 실패는 무시해요 */
  }
}

/** API 라우트에서 쓰는 짧은 버전. 요청에서 경로와, 봇처럼 보일 때만 user agent를 꺼내요. */
export function logFromRequest(req: Request, kind: BotKind, detail?: string, userId?: string | null): Promise<void> {
  const ua = req.headers.get("user-agent");
  return logBotEvent({
    kind,
    path: new URL(req.url).pathname,
    detail,
    userAgent: isBotUserAgent(ua) ? ua ?? "(없음)" : null,
    userId,
  });
}
