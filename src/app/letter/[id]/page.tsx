import type { Metadata } from "next";
import Link from "next/link";
import { ListOrdered } from "lucide-react";
import { notFound } from "next/navigation";
import { bodyToHtml, cleanSources, oneLine } from "@/lib/letter/body";
import { formatIssueDate } from "@/lib/letter/dates";
import { getPublished, postViewCount } from "@/lib/letter/repo";
import { ADMIN_PROFILE } from "@/lib/letter/bakery-config";
import { cleanKeyPoints } from "@/lib/letter/schema";
import { siteUrl } from "@/lib/letter/email";
import { Cover } from "../cover";
import { SubscribeForm } from "../subscribe-form";
import { Comments } from "../comments";
import { SubscribePopup } from "../subscribe-popup";
import { LetterIntro } from "../letter-intro";
import { PostActions } from "../post-actions";
import { BRAND, SIGNOFF } from "@/lib/letter/brand";

export const revalidate = 300;
type Props = { params: Promise<{ id: string }> };

const UUID = /^[0-9a-f-]{36}$/i;

async function load(id: string) {
  if (!UUID.test(id)) return null;
  return getPublished(id).catch(() => null);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await load((await params).id);
  if (!post) return { title: BRAND };
  const description = post.meta_description ?? post.summary ?? undefined;
  return {
    title: `${oneLine(post.title)} · ${BRAND}`,
    description,
    alternates: { canonical: `/letter/${post.id}` },
    openGraph: { type: "article", siteName: BRAND, locale: "ko_KR", title: oneLine(post.title) || BRAND, description, publishedTime: post.publish_date ?? undefined },
    twitter: { card: "summary", title: oneLine(post.title) || BRAND, description },
  };
}

export default async function LetterIssue({ params }: Props) {
  const post = await load((await params).id);
  if (!post) notFound();
  const sources = cleanSources(post.sources);
  const keyPoints = cleanKeyPoints(post.key_points);
  // 조회수: 브라우저에서 실제로 연 것만 (AI·봇은 조회 기록을 안 남겨요). 5분마다 새로 세요.
  const views = await postViewCount(post.id);
  // 검색엔진·AI 답변 서비스가 읽는 글 정보 (구조화 데이터). 화면에는 안 보여요.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: oneLine(post.title),
    description: post.meta_description ?? post.summary ?? undefined,
    abstract: keyPoints.length ? keyPoints.join(" ") : post.summary ?? undefined,
    datePublished: post.publish_date ?? undefined,
    dateModified: post.updated_at,
    inLanguage: "ko-KR",
    mainEntityOfPage: `${siteUrl()}/letter/${post.id}`,
    author: { "@type": "Organization", name: BRAND },
    publisher: { "@type": "Organization", name: BRAND },
    citation: sources.map((s) => ({ "@type": "CreativeWork", name: s.title, url: s.url })),
  };

  return (
    <main className="wl-wrap narrow">
      <LetterIntro title={oneLine(post.title)} brand={BRAND} />
      {/* "<" 를 바꿔서 글 내용이 스크립트를 끝내지 못하게 해요 */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Link href="/" className="link-btn back">← 모든 레터</Link>
      <article className="wl-article">
        <h1>{post.title}</h1>
        <div className="wl-article-meta">
          {post.publish_date && <p className="wl-date">{formatIssueDate(post.publish_date)}{views !== null && <span className="wl-views"> · 조회 {views.toLocaleString()}</span>}</p>}
          {/* AI가 쓴 글(자동 글, 주제만 넣은 글)에만 밝혀요. 직접 쓴 원문 글에는 붙지 않아요. */}
          {(post.source === "auto" || post.input_mode === "seed") && <p className="wl-ai-note">AI 쿠키가 작성</p>}
        </div>
        <Cover cover={post.cover} large />
        {keyPoints.length > 0 ? (
          <section className="wl-keypoints" aria-labelledby="keypoints-title">
            <h2 id="keypoints-title"><ListOrdered size={20} aria-hidden="true" />3줄 요약</h2>
            <ol>{keyPoints.map((k, i) => <li key={i}><span className="wl-kp-num" aria-hidden="true">{i + 1}</span><span>{k}</span></li>)}</ol>
          </section>
        ) : (
          post.summary && <p className="wl-article-summary">{post.summary}</p>
        )}
        {/* bodyToHtml은 모든 글자를 이스케이프한 뒤 정해진 태그만 만들어요 */}
        <div className="wl-body" dangerouslySetInnerHTML={{ __html: bodyToHtml(post.body ?? "") }} />
        <p className="wl-signoff">{SIGNOFF}</p>
        <p className="wl-byline">AI 에이전트 {ADMIN_PROFILE.name}가 작성했어요.</p>
        {sources.length > 0 && (
          <section className="wl-sources">
            <h2 className="label">출처</h2>
            <ol>
              {sources.map((s, i) => (
                <li key={i}><a href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title}</a></li>
              ))}
            </ol>
          </section>
        )}
      </article>
      <PostActions postId={post.id} title={oneLine(post.title)} />
      <Comments postId={post.id} />
      <SubscribePopup />
      <section className="wl-cta">
        <h2>내일 아침에도 받아보세요</h2>
        <SubscribeForm privacy="popup" />
      </section>
    </main>
  );
}
