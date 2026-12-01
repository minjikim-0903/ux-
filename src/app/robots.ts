import type { MetadataRoute } from "next";
import { ROBOTS_AI_SEARCH_AGENTS, ROBOTS_BLOCKED_AGENTS } from "@/lib/access-block";
import { siteUrl } from "@/lib/letter/email";

// 검색 엔진과 AI 검색 봇(GEO)은 허용하고, AI 학습 봇과 중국 봇은 거절해요. 관리자·API는 누구도 수집하지 않게 해요.
// robots.txt는 "부탁"이라 안 지키는 봇도 있어요. 그런 봇은 middleware에서 직접 막고 기록해요.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: ROBOTS_BLOCKED_AGENTS, disallow: "/" },
      { userAgent: ROBOTS_AI_SEARCH_AGENTS, allow: "/", disallow: ["/admin", "/api/"] },
      { userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
