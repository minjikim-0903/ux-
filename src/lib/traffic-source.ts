// 유입 경로 판단: 이전 페이지(리퍼러)의 사이트 이름과 utm_source만 보고 정해요.
// AI 검색으로 들어온 "사람"을 따로 세려고 써요 (봇은 조회 기록을 남기지 않아요).

export const AI_SOURCES = ["chatgpt", "perplexity", "claude", "gemini", "copilot", "wrtn", "deepseek", "you", "naver-cue"] as const;
export const SOURCE_LABEL: Record<string, string> = {
  chatgpt: "ChatGPT", perplexity: "Perplexity", claude: "Claude", gemini: "Gemini", copilot: "Copilot", wrtn: "뤼튼",
  deepseek: "DeepSeek", you: "You.com", "naver-cue": "네이버 Cue:", search: "검색 (구글·네이버 등)", mail: "메일", share: "공유 링크",
  social: "SNS", other: "다른 사이트", direct: "직접 방문",
};

const AI_HOSTS: [RegExp, string][] = [
  [/(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/, "chatgpt"],
  [/(^|\.)perplexity\.ai$/, "perplexity"],
  [/(^|\.)claude\.ai$/, "claude"],
  [/(^|\.)gemini\.google\.com$|(^|\.)bard\.google\.com$/, "gemini"],
  [/(^|\.)copilot\.microsoft\.com$/, "copilot"],
  [/(^|\.)wrtn\.ai$/, "wrtn"],
  [/(^|\.)chat\.deepseek\.com$/, "deepseek"],
  [/(^|\.)you\.com$/, "you"],
  [/(^|\.)cue\.search\.naver\.com$/, "naver-cue"],
];
const SEARCH = /(^|\.)(google\.[a-z.]+|naver\.com|daum\.net|bing\.com|duckduckgo\.com|search\.yahoo\.com|zum\.com)$/;
const SOCIAL = /(^|\.)(instagram\.com|facebook\.com|threads\.net|x\.com|twitter\.com|t\.co|kakao\.com|linkedin\.com|youtube\.com|reddit\.com)$/;

/** utm_source 값과 리퍼러 사이트 이름으로 유입 경로를 정해요. 우리 사이트 안에서 옮겨 다닌 건 null(세지 않음). */
export function classifySource(utmSource: string | null | undefined, referrerHost: string | null | undefined, ownHost: string): string | null {
  const utm = (utmSource ?? "").toLowerCase();
  if (utm === "share") return "share";
  if (utm === "mail" || utm === "newsletter") return "mail";
  for (const [re, name] of AI_HOSTS) if (utm && (re.test(utm) || utm === name)) return name; // 예: ChatGPT는 utm_source=chatgpt.com 을 붙여요
  const host = (referrerHost ?? "").toLowerCase();
  if (!host) return "direct";
  if (host === ownHost.toLowerCase()) return null;
  for (const [re, name] of AI_HOSTS) if (re.test(host)) return name;
  if (SEARCH.test(host)) return "search";
  if (SOCIAL.test(host)) return "social";
  return "other";
}
