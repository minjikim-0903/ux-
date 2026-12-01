import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/letter/email";
import { listPublished } from "@/lib/letter/repo";

// 검색엔진에 알려주는 페이지 목록: 홈 + 발행된 글. UX 검증은 숨겨둔 상태라 넣지 않아요.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const posts = await listPublished(500).catch(() => []);
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    ...posts.map((p) => ({
      url: `${base}/letter/${p.id}`,
      lastModified: new Date(p.updated_at),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
