"use client";

import { useState } from "react";

/** 관리자: 이 글을 한 주소로 테스트 발송해요. 글의 발송 상태는 바뀌지 않아요. */
export function TestMail({ postId }: { postId: string }) {
  const [to, setTo] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" | "ok" | "error"; text?: string }>({ kind: "idle" });
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState({ kind: "sending" });
    const res = await fetch(`/api/admin/letter/posts/${postId}/test-mail`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to }) });
    const d = await res.json().catch(() => ({}));
    setState(res.ok ? { kind: "ok", text: `보냈어요. (보낸 사람: ${d.from}) 메일함과 스팸함을 확인해보세요.` } : { kind: "error", text: d.error ?? "보내지 못했어요." });
  }
  return (
    <form className="admin-card test-mail" onSubmit={send}>
      <h2>테스트 메일 보내기</h2>
      <p className="hint">입력한 주소 한 곳에만 제목 앞에 [테스트]를 붙여 보내요. 구독자에게는 가지 않아요.</p>
      <div className="hero-form">
        <input type="email" required value={to} onChange={(e) => setTo(e.target.value)} placeholder="받을 이메일 주소" aria-label="받을 이메일 주소" />
        <button type="submit" className="btn primary" disabled={state.kind === "sending"}>{state.kind === "sending" ? "보내는 중…" : "테스트 보내기"}</button>
      </div>
      {state.text && <p className={state.kind === "ok" ? "wl-ok" : "error"} role="status">{state.text}</p>}
    </form>
  );
}
