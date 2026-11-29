import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bodyToHtml } from "@/lib/wellness/body";
import { formatIssueDate } from "@/lib/wellness/dates";
import { getPublished } from "@/lib/wellness/repo";
import { Cover } from "../cover";
import { SubscribeForm } from "../subscribe-form";

export const revalidate = 300;
type Props = { params: Promise<{ id: string }> };

const UUID = /^[0-9a-f-]{36}$/i;

async function load(id: string) {
  if (!UUID.test(id)) return null;
  return getPublished(id).catch(() => null);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await load((await params).id);
  if (!post) return { title: "웰니스 레터" };
  return { title: `${post.title} · 웰니스 레터`, description: post.meta_description ?? post.summary ?? undefined };
}

export default async function WellnessIssue({ params }: Props) {
  const post = await load((await params).id);
  if (!post) notFound();

  return (
    <main className="wl-wrap narrow">
      <Link href="/wellness" className="link-btn back">← 모든 레터</Link>
      <article className="wl-article">
        <Cover cover={post.cover} large />
        {post.publish_date && <p className="wl-date">{formatIssueDate(post.publish_date)}</p>}
        <h1>{post.title}</h1>
        {post.summary && <p className="wl-article-summary">{post.summary}</p>}
        {/* bodyToHtml은 모든 글자를 이스케이프한 뒤 정해진 태그만 만들어요 */}
        <div className="wl-body" dangerouslySetInnerHTML={{ __html: bodyToHtml(post.body ?? "") }} />
      </article>
      <section className="wl-cta">
        <h2>내일 아침에도 받아보세요</h2>
        <SubscribeForm />
      </section>
    </main>
  );
}
