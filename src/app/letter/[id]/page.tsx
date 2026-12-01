import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bodyToHtml, cleanSources } from "@/lib/letter/body";
import { formatIssueDate } from "@/lib/letter/dates";
import { getPublished } from "@/lib/letter/repo";
import { Cover } from "../cover";
import { SubscribeForm } from "../subscribe-form";
import { Comments } from "../comments";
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
  return { title: `${post.title} · ${BRAND}`, description: post.meta_description ?? post.summary ?? undefined };
}

export default async function LetterIssue({ params }: Props) {
  const post = await load((await params).id);
  if (!post) notFound();
  const sources = cleanSources(post.sources);

  return (
    <main className="wl-wrap narrow">
      <Link href="/" className="link-btn back">← 모든 레터</Link>
      <article className="wl-article">
        <Cover cover={post.cover} large />
        {post.publish_date && <p className="wl-date">{formatIssueDate(post.publish_date)}</p>}
        <h1>{post.title}</h1>
        {post.summary && <p className="wl-article-summary">{post.summary}</p>}
        {/* bodyToHtml은 모든 글자를 이스케이프한 뒤 정해진 태그만 만들어요 */}
        <div className="wl-body" dangerouslySetInnerHTML={{ __html: bodyToHtml(post.body ?? "") }} />
        <p className="wl-signoff">{SIGNOFF}</p>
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
      <Comments postId={post.id} />
      <section className="wl-cta">
        <h2>내일 아침에도 받아보세요</h2>
        <SubscribeForm />
      </section>
    </main>
  );
}
