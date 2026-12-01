import type { MetadataRoute } from "next";
import { ROBOTS_AI_AGENTS } from "@/lib/access-block";
import { siteUrl } from "@/lib/letter/email";

// 검색 엔진은 허용하고, AI 학습용 봇과 중국 수집 봇은 전부 거절해요. 관리자·API는 누구도 수집하지 않게 해요.
// robots.txt는 "부탁"이라 안 지키는 봇도 있어요. 그런 봇은 middleware에서 직접 막아요.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: ROBOTS_AI_AGENTS, disallow: "/" },
      { userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
