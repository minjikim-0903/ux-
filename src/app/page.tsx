import type { Metadata } from "next";
import Link from "next/link";
import { formatIssueDate, kstToday } from "@/lib/letter/dates";
import { listPublished, publicStats, type Post, type PublicStats } from "@/lib/letter/repo";
import { BakeryHero, type HeroPost } from "./letter/bakery-hero";
import { oneLine } from "@/lib/letter/body";
import { Cover } from "./letter/cover";
import { BRAND, BRAND_TAGLINE } from "@/lib/letter/brand";

// 메인(/) = 3D 베이커리 히어로(브랜드 소개 + 이메일로 쿠키레터 받기) → 지금까지 구운 쿠키. UX 진단 서비스는 /ux.
export const revalidate = 300;
export const metadata: Metadata = {
  title: BRAND,
  description: BRAND_TAGLINE,
};

/** 팝업에 보여줄 본문 앞부분: 소제목·목록을 빼고 문단 3개까지. */
function excerpt(body: string | null): string[] {
  return (body ?? "")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter((b) => b && !/^(#|- |!\[|\[카드\]|> |체크\s*:)/.test(b))
    .slice(0, 3)
    .map((b) => b.replace(/\*\*/g, ""));
}

function toHeroPost(p: Post, issueNo: number): HeroPost {
  return {
    id: p.id,
    title: oneLine(p.title),
    date: p.publish_date ? formatIssueDate(p.publish_date) : "",
    issue: `${issueNo}호`,
    readTime: `${Math.max(1, Math.round((p.body?.length ?? 0) / 500))}분`,
    paragraphs: excerpt(p.body),
  };
}

export default async function LetterHome() {
  let posts: Post[] = [];
  let loadError = false;
  let stats: PublicStats | null = null;
  try {
    [posts, stats] = await Promise.all([listPublished(), publicStats(kstToday()).catch(() => null)]);
  } catch (e) {
    console.error("[letter]", (e as Error).message);
    loadError = true;
  }
  // 가장 최근 글이 베이커리에서 건네는 "오늘의 쿠키"예요.
  const hero = posts[0] ? toHeroPost(posts[0], posts.length) : null;

  return (
    <>
      <BakeryHero brand={BRAND} post={hero} stats={stats && { ...stats, published: posts.length }} />

      {(loadError || posts.length > 0) && (
      <main className="wl-wrap">
        {loadError ? (
          <p className="wl-empty">글을 불러오지 못했어요. 잠시 후 다시 열어주세요.</p>
        ) : posts.length === 0 ? null : (
          <>
            <h2 className="wl-section-title">지금까지 구운 쿠키</h2>
            <ul className="wl-grid">
              {posts.map((p) => (
                <li key={p.id}>
                  <Link href={`/letter/${p.id}`} className="wl-card">
                    <Cover cover={p.cover} />
                    <div className="wl-card-body">
                      {p.publish_date && <p className="wl-date">{formatIssueDate(p.publish_date)}</p>}
                      <h3>{p.title}</h3>
                      {p.summary && <p className="wl-summary">{p.summary}</p>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
      )}
    </>
  );
}
