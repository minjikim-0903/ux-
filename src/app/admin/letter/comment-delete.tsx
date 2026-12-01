"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** 관리자: 댓글 삭제 버튼. 지우고 나면 목록을 새로 불러와요. */
export function CommentDelete({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function remove() {
    if (!confirm("이 댓글을 지울까요? 되돌릴 수 없어요.")) return;
    setBusy(true);
    const res = await fetch(`/api/admin/letter/comments/${id}`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) return alert((await res.json().catch(() => ({}))).error ?? "지우지 못했어요.");
    router.refresh();
  }
  return <button type="button" className="link-btn" onClick={remove} disabled={busy}>{busy ? "지우는 중…" : "삭제"}</button>;
}
