"use client";

import { useState } from "react";

export default function AdminLogin() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "로그인하지 못했어요.");
      // 관리자가 쓰는 브라우저는 앞으로 조회수에 세지 않아요 (view-tracker.tsx).
      try { localStorage.setItem("skip-view-tracking", "1"); } catch { /* 저장이 막혀 있으면 넘어가요 */ }
      window.location.href = "/admin/letter"; // 로그인하면 첫 탭(뉴스레터)으로
    } catch (err) {
      setError(err instanceof Error ? err.message : "로그인하지 못했어요.");
      setSending(false);
    }
  }

  return (
    <main className="hero">
      <h1 className="analyzing-title">관리자</h1>
      <form className="hero-form" onSubmit={submit}>
        <input
          type="password"
          required
          autoFocus
          autoComplete="current-password"
          placeholder="비밀번호"
          aria-label="관리자 비밀번호"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="submit" className="btn primary" disabled={sending}>
          {sending ? "확인 중…" : "들어가기"}
        </button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  );
}
