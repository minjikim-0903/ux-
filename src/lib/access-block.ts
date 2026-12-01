// 접속 규칙. middleware(엣지)에서 써요. 막든 허용하든 AI·의심 접속은 모두 bot_events에 기록해요 (관리자 → 보안 탭).
// - 나라: Vercel이 붙여주는 x-vercel-ip-country 헤더로 판단해요. VPN을 쓰면 우회될 수 있어요.
// - 봇 종류: 브라우저 이름표(user agent)로 판단해요.
// GEO(AI 검색 노출)를 위해 "AI 검색 봇"은 허용하고 기록만 해요. AI 학습 봇은 막아요.
// 검색 엔진(Google, Naver, Bing)과 링크 미리보기(카카오톡, 슬랙)는 막지도 기록하지도 않아요.

/** 접속을 막는 나라 (ISO 국가 코드). CN = 중국 본토. */
export const BLOCKED_COUNTRIES = new Set(["CN"]);

/** AI 검색·답변 봇: 질문에 답하려고 글을 읽고 링크를 걸어줘요 → 허용 + 기록. */
const AI_SEARCH = /OAI-SearchBot|ChatGPT-User|PerplexityBot|Perplexity-User|Claude-SearchBot|Claude-User|DuckAssistBot|MistralAI-User/i;

/** AI 학습용 수집 봇: 글을 모아 AI 학습에 써요 → 차단 + 기록. */
const AI_TRAIN = /GPTBot|ClaudeBot|Claude-Web|anthropic-ai|CCBot|Amazonbot|meta-externalagent|Meta-ExternalFetcher|FacebookBot|Applebot-Extended|cohere-ai|cohere-training-data-crawler|Diffbot|ImagesiftBot|Omgili|Timpibot|YouBot|AI2Bot|Ai2Bot-Dolma|Kangaroo Bot|img2dataset|Scrapy|FirecrawlAgent/i;

/** 중국 검색·수집 봇 → 차단 + 기록. */
const CN_BOTS = /Bytespider|Baiduspider|Sogou|360Spider|HaosouSpider|YisouSpider|PetalBot|PanguBot|ChatGLM-Spider|SemrushBot-BA/i;

/** 사람이 쓰는 브라우저가 아닌 수집 도구 → 차단 + 기록. */
const SCRAPER_TOOLS =
  /python-requests|python-urllib|aiohttp|httpx|go-http-client|java\/|okhttp|libwww|wget|curl\/|node-fetch|undici|axios|phantomjs|HeadlessChrome|selenium|puppeteer|playwright/i;

export type Verdict =
  | { action: "block"; kind: "geo_block" | "ai_train" | "cn_bot" | "scraper"; detail: string }
  | { action: "log"; kind: "ai_search"; detail: string }
  | { action: "pass" };

/** 이 접속을 막을지, 기록만 할지, 그냥 둘지. */
export function judge(ua: string | null, country: string | null): Verdict {
  if (country && BLOCKED_COUNTRIES.has(country)) return { action: "block", kind: "geo_block", detail: `중국 접속 차단 (${country})` };
  if (!ua) return { action: "block", kind: "scraper", detail: "이름표 없음" };
  const cn = ua.match(CN_BOTS);
  if (cn) return { action: "block", kind: "cn_bot", detail: `중국 봇 ${cn[0]}` };
  const train = ua.match(AI_TRAIN);
  if (train) return { action: "block", kind: "ai_train", detail: `AI 학습 봇 ${train[0]}` };
  const search = ua.match(AI_SEARCH);
  if (search) return { action: "log", kind: "ai_search", detail: `AI 검색 봇 ${search[0]}` };
  const tool = ua.match(SCRAPER_TOOLS);
  if (tool) return { action: "block", kind: "scraper", detail: `수집 도구 ${tool[0]}` };
  return { action: "pass" };
}

/** 막지 않는 경로: 예약 작업(Vercel cron), 구독 해지(법적으로 늘 열려 있어야 해요), robots·llms 안내. */
export function alwaysAllowed(path: string): boolean {
  return path.startsWith("/api/cron/") || path.startsWith("/letter/unsubscribe") || path.startsWith("/api/letter/unsubscribe") || path === "/robots.txt" || path === "/llms.txt" || path === "/api/letter/open" || path === "/api/letter/click";
}

/** robots.txt 에서 거절할 봇 (말 잘 듣는 봇은 여기서 먼저 멈춰요). AI 검색 봇은 넣지 않아요 (GEO). */
export const ROBOTS_BLOCKED_AGENTS = [
  "GPTBot", "ClaudeBot", "Claude-Web", "anthropic-ai", "CCBot", "Google-Extended", "Applebot-Extended",
  "Amazonbot", "meta-externalagent", "FacebookBot", "cohere-ai", "Diffbot", "ImagesiftBot", "Omgilibot", "Timpibot", "YouBot", "AI2Bot",
  "Bytespider", "Baiduspider", "Sogou web spider", "360Spider", "YisouSpider", "PetalBot", "PanguBot",
];
/** robots.txt 에서 명시적으로 허용하는 AI 검색 봇. */
export const ROBOTS_AI_SEARCH_AGENTS = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Perplexity-User", "Claude-SearchBot", "Claude-User"];
