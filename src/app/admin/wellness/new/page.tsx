import type { Metadata } from "next";
import Link from "next/link";
import { Editor } from "../editor";

export const metadata: Metadata = { title: "새 글 · 웰니스 레터", robots: { index: false, follow: false } };

export default function NewWellnessPost() {
  return (
    <main className="wrap narrow-admin">
      <Link href="/admin/wellness" className="link-btn back">← 글 목록</Link>
      <h1>새 글 쓰기</h1>
      <Editor post={null} />
    </main>
  );
}
