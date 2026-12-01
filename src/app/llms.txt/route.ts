import { BRAND, BRAND_MEANING, BRAND_TAGLINE } from "@/lib/letter/brand";
import { oneLine } from "@/lib/letter/body";
import { siteUrl } from "@/lib/letter/email";
import { listPublished } from "@/lib/letter/repo";

// llms.txt: AI 검색·답변 서비스에게 사이트를 소개하는 안내문 (GEO). https://llmstxt.org 형식.
export const revalidate = 3600;

export async function GET() {
  const base = siteUrl();
  const posts = await listPublished(200).catch(() => []);
  const lines = [
    `# ${BRAND}`,
    "",
    `> ${BRAND_TAGLINE}. ${BRAND_MEANING.line} 뷰티·웰니스 습관을 매일 아침 짧게 정리하는 한국어 뉴스레터예요. 숫자와 기준은 출처(논문, 공식 입장문)를 함께 밝혀요.`,
    "",
    "## 글",
    "",
    ...posts.map((p) => `- [${oneLine(p.title)}](${base}/letter/${p.id}): ${(p.key_points?.length ? p.key_points.join(" ") : p.summary ?? "").replace(/\s+/g, " ")}`),
    "",
    "## 안내",
    "",
    `- [홈](${base}/): 최신 글과 구독`,
    `- [사이트맵](${base}/sitemap.xml)`,
  ];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
