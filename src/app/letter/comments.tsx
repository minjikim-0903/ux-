"use client";

import { useEffect, useState } from "react";

// 글 아래 댓글. 목록은 열 때마다 새로 불러와서, 방금 남긴 댓글도 바로 보여요.
// 닉네임은 비워두면 "익명"이에요. 링크는 넣을 수 없어요.

type Item = { id: string; nickname: string; body: string; created_at: string };

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });

export function Comments({ postId }: { postId: string }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [nickname, setNickname] = useState("");
  const [body, setBody] = useState("");
  const [website, setWebsite] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/letter/comments?post=${postId}`)
      .then((r) => r.json())
      .then((d) => setItems(d.comments ?? []))
      .catch(() => setItems([]));
  }, [postId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return setError("내용을 적어주세요.");
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/letter/comments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ postId, nickname, body, website }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? "댓글을 남기지 못했어요.");
      if (d.comment) setItems((prev) => [...(prev ?? []), d.comment]);
      setBody("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "댓글을 남기지 못했어요.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="wl-comments" aria-labelledby="comments-title">
      <form className="wl-comment-form" onSubmit={submit}>
        {/* Figma: 닉네임 칸 왼쪽, "댓글 남기기" 버튼 오른쪽 */}
        <div className="wl-comment-top">
          <input
            className="wl-comment-nick"
            value={nickname}
            maxLength={20}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="닉네임"
            aria-label="닉네임 (비우면 익명)"
          />
          <button type="submit" className="btn primary" disabled={sending}>{sending ? "남기는 중…" : "댓글 남기기"}</button>
        </div>
        <textarea
          value={body}
          maxLength={500}
          rows={3}
          onChange={(e) => { setBody(e.target.value); setError(null); }}
          placeholder="생각이나 나만의 루틴을 자유롭게 남겨주세요."
          aria-label="댓글 내용"
          required
        />
        <input className="wl-trap" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} />
        <p className="wl-comment-count">{body.length}/500 · 링크는 넣을 수 없어요</p>
        {error && <p className="error" role="alert">{error}</p>}
      </form>

      <h2 id="comments-title">댓글 {items ? items.length : ""}</h2>

      {items === null ? (
        <p className="hint">댓글을 불러오고 있어요.</p>
      ) : items.length === 0 ? (
        <p className="hint">첫 댓글을 남겨주세요.</p>
      ) : (
        <ul className="wl-comment-list">
          {items.map((c) => (
            <li key={c.id}>
              <p className="wl-comment-meta"><b>{c.nickname}</b> · {fmt(c.created_at)}</p>
              <p className="wl-comment-body">{c.body}</p>
            </li>
          ))}
        </ul>
      )}

    </section>
  );
}
