import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPost } from "@/lib/letter/repo";
import { releaseStuck } from "@/lib/letter/watchdog";
import { Editor } from "../editor";
import { BRAND } from "@/lib/letter/brand";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `글 · ${BRAND}`, robots: { index: false, follow: false } };

type Props = { params: Promise<{ id: string }> };

export default async function EditLetterPost({ params }: Props) {
  const { id } = await params;
  // 시간 초과로 'AI 작성 중'에 멈춘 글이 있으면 여기서도 '중단됨'으로 풀어줘요. 그래야 다시 예약할 수 있어요.
  await releaseStuck().catch(() => {});
  const post = /^[0-9a-f-]{36}$/i.test(id) ? await getPost(id) : null;
  if (!post) notFound();
  return (
    <main className="wrap narrow-admin">
      <Link href="/admin/letter" className="link-btn back">← 글 목록</Link>
      <h1>{post.title || post.topic || "글"}</h1>
      <p><Link href={`/admin/letter/${post.id}/preview`} className="btn">메일 미리보기 · 테스트 발송 →</Link></p>
      {/* key: 저장 후 새로고침되면 입력칸을 서버 값으로 다시 채워요 */}
      <Editor key={post.updated_at} post={post} />
    </main>
  );
}
