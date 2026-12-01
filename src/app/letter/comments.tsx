"use client";

import { useEffect, useState } from "react";

// 글 아래 댓글. 목록은 열 때마다 새로 불러와서, 방금 남긴 댓글도 바로 보여요.
// 닉네임은 비워두면 "익명"이에요. 링크는 넣을 수 없어요.
// 댓글을 쓰면 이 브라우저에 "작성자 열쇠"가 저장돼요. 열쇠가 있는 댓글만 고치기·지우기 버튼이 보여요.

type Item = { id: string; nickname: string; body: string; created_at: string; updated_at?: string | null };

const TOKENS = "letter-comment-tokens";
function readTokens(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(TOKENS) ?? "{}"); } catch { return {}; }
}
function saveToken(id: string, token: string | null) {
  try {
    const all = readTokens();
    if (token) all[id] = token; else delete all[id];
    localStorage.setItem(TOKENS, JSON.stringify(all));
  } catch { /* 저장 막힘: 이번 방문 동안만 고칠 수 있어요 */ }
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });

export function Comments({ postId }: { postId: string }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [nickname, setNickname] = useState("");
  const [body, setBody] = useState("");
  const [website, setWebsite] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null);

  useEffect(() => { setMine(readTokens()); }, []);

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
      if (d.comment && d.token) { saveToken(d.comment.id, d.token); setMine((m) => ({ ...m, [d.comment.id]: d.token })); }
      setBody("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "댓글을 남기지 못했어요.");
    } finally {
      setSending(false);
    }
  }

  async function saveEdit(id: string) {
    if (!editing) return;
    setRowError(null);
    const res = await fetch(`/api/letter/comments/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: mine[id], body: editing.text }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setRowError({ id, text: d.error ?? "고치지 못했어요." });
    setItems((prev) => (prev ?? []).map((c) => (c.id === id ? d.comment : c)));
    setEditing(null);
  }

  async function remove(id: string) {
    if (!confirm("이 댓글을 지울까요? 되돌릴 수 없어요.")) return;
    setRowError(null);
    const res = await fetch(`/api/letter/comments/${id}`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: mine[id] }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setRowError({ id, text: d.error ?? "지우지 못했어요." });
    setItems((prev) => (prev ?? []).filter((c) => c.id !== id));
    saveToken(id, null);
    setMine((m) => { const n = { ...m }; delete n[id]; return n; });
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
              <p className="wl-comment-meta">
                <b>{c.nickname}</b> · {fmt(c.created_at)}{c.updated_at ? " · 수정됨" : ""}
                {mine[c.id] && editing?.id !== c.id && (
                  <span className="wl-comment-own">
                    <button type="button" className="link-btn" onClick={() => { setEditing({ id: c.id, text: c.body }); setRowError(null); }}>수정</button>
                    <button type="button" className="link-btn" onClick={() => remove(c.id)}>삭제</button>
                  </span>
                )}
              </p>
              {editing?.id === c.id ? (
                <div className="wl-comment-edit">
                  <textarea value={editing.text} maxLength={500} rows={3} onChange={(e) => setEditing({ id: c.id, text: e.target.value })} aria-label="댓글 고치기" />
                  <div className="wl-comment-edit-actions">
                    <button type="button" className="btn" onClick={() => setEditing(null)}>취소</button>
                    <button type="button" className="btn primary" onClick={() => saveEdit(c.id)}>저장</button>
                  </div>
                </div>
              ) : (
                <p className="wl-comment-body">{c.body}</p>
              )}
              {rowError?.id === c.id && <p className="error" role="alert">{rowError.text}</p>}
            </li>
          ))}
        </ul>
      )}

    </section>
  );
}
