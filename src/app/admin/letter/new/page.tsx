import type { Metadata } from "next";
import Link from "next/link";
import { Editor } from "../editor";
import { BRAND } from "@/lib/letter/brand";

export const metadata: Metadata = { title: `새 글 · ${BRAND}`, robots: { index: false, follow: false } };

export default function NewLetterPost() {
  return (
    <main className="wrap narrow-admin">
      <Link href="/admin/letter" className="link-btn back">← 글 목록</Link>
      <h1>새 글 쓰기</h1>
      <Editor post={null} />
    </main>
  );
}
