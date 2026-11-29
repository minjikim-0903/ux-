// 접속 차단 규칙. middleware(엣지)에서 써요.
// - 나라: Vercel이 붙여주는 x-vercel-ip-country 헤더로 판단해요. VPN을 쓰면 우회될 수 있어요.
// - AI 학습용 수집 봇, 자동 수집 도구: 브라우저 이름표(user agent)로 판단해요.
//   검색 엔진(Google, Naver, Bing)과 링크 미리보기(카카오톡, 슬랙)는 막지 않아요. 막으면 검색·공유가 안 돼요.

/** 접속을 막는 나라 (ISO 국가 코드). CN = 중국 본토. */
export const BLOCKED_COUNTRIES = new Set(["CN"]);

/** AI 학습·답변용 수집 봇 + 중국 검색·수집 봇. */
const AI_AND_CN_BOTS =
  /GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-Web|anthropic-ai|CCBot|Google-Extended|PerplexityBot|Perplexity-User|Bytespider|Amazonbot|meta-externalagent|Meta-ExternalFetcher|FacebookBot|Applebot-Extended|cohere-ai|Diffbot|ImagesiftBot|Omgili|Timpibot|YouBot|AI2Bot|Ai2Bot-Dolma|PanguBot|Kangaroo Bot|Baiduspider|Sogou|360Spider|HaosouSpider|YisouSpider|PetalBot|ChatGLM-Spider/i;

/** 사람이 쓰는 브라우저가 아닌 수집 도구. */
const SCRAPER_TOOLS =
  /scrapy|python-requests|python-urllib|aiohttp|httpx|go-http-client|java\/|okhttp|libwww|wget|curl\/|node-fetch|undici|axios|phantomjs|HeadlessChrome|selenium/i;

export function blockedAgent(ua: string | null): string | null {
  if (!ua) return "이름표 없음";
  const ai = ua.match(AI_AND_CN_BOTS);
  if (ai) return `AI·수집 봇 ${ai[0]}`;
  const tool = ua.match(SCRAPER_TOOLS);
  if (tool) return `수집 도구 ${tool[0]}`;
  return null;
}

/** 막지 않는 경로: 예약 작업(Vercel cron), 구독 해지(법적으로 늘 열려 있어야 해요). */
export function alwaysAllowed(path: string): boolean {
  return path.startsWith("/api/cron/") || path.startsWith("/letter/unsubscribe") || path.startsWith("/api/letter/unsubscribe") || path === "/robots.txt";
}

/** robots.txt 에 적을 AI 봇 이름 (말 잘 듣는 봇은 여기서 먼저 멈춰요). */
export const ROBOTS_AI_AGENTS = [
  "GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "Claude-Web", "anthropic-ai", "CCBot", "Google-Extended",
  "PerplexityBot", "Perplexity-User", "Bytespider", "Amazonbot", "meta-externalagent", "FacebookBot", "Applebot-Extended",
  "cohere-ai", "Diffbot", "ImagesiftBot", "Omgilibot", "Timpibot", "YouBot", "AI2Bot", "PanguBot",
  "Baiduspider", "Sogou web spider", "360Spider", "YisouSpider", "PetalBot",
];
