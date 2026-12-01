import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buildEmail, emailConfigProblem } from "@/lib/letter/email";
import { getPost } from "@/lib/letter/repo";
import { BRAND } from "@/lib/letter/brand";
import { TestMail } from "./test-mail";

// 관리자: 발송 전에 메일이 어떻게 보일지 미리 보기 + 내 메일로 테스트 보내기.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `메일 미리보기 · ${BRAND}`, robots: { index: false, follow: false } };

type Props = { params: Promise<{ id: string }> };

export default async function MailPreview({ params }: Props) {
  const { id } = await params;
  const post = /^[0-9a-f-]{36}$/i.test(id) ? await getPost(id) : null;
  if (!post) notFound();
  const mail = buildEmail([post], { id: "preview", email: "구독자@example.com", unsubscribed_token: "00000000-0000-0000-0000-000000000000" });
  const problem = emailConfigProblem();
  return (
    <main className="wrap narrow-admin">
      <Link href={`/admin/letter/${post.id}`} className="link-btn back">← 글로 돌아가기</Link>
      <h1>메일 미리보기</h1>
      <p className="hint">구독자에게 이렇게 보내져요. 메일 앱마다 글꼴과 여백이 조금 다를 수 있어요.</p>
      {problem && <p className="hint">⚠️ 실제 발송 설정이 아직 없어요: {problem} 테스트 메일은 Resend 테스트 주소로 보내져요.</p>}
      <section className="mail-preview">
        <p className="mail-subject"><span className="label">메일 제목</span> {mail.subject}</p>
        <div className="mail-frames">
          <figure><figcaption className="label">컴퓨터</figcaption><iframe title="메일 미리보기 (컴퓨터)" srcDoc={mail.html} sandbox="" className="mail-frame desk" /></figure>
          <figure><figcaption className="label">휴대폰</figcaption><iframe title="메일 미리보기 (휴대폰)" srcDoc={mail.html} sandbox="" className="mail-frame mob" /></figure>
        </div>
      </section>
      <TestMail postId={post.id} />
    </main>
  );
}
