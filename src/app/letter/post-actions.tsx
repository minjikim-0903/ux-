"use client";

import { Share2, ThumbsDown, ThumbsUp } from "lucide-react";
import { useEffect, useState } from "react";

// 글 아래 반응(좋아요·아쉬워요)과 공유하기.
// - 반응: 브라우저(방문자 ID)마다 하나. 다시 누르면 취소, 다른 걸 누르면 바뀌어요.
// - 공유: 휴대폰은 시스템 공유창(카카오톡 등), 컴퓨터는 링크 복사.
//   공유 링크에는 utm_source=share&utm_medium=(native|copy)&utm_campaign=letter-글ID 를 붙여서,
//   그 링크로 들어온 방문을 따로 셀 수 있어요 (관리자 → 반응·공유).

type Counts = { like: number; meh: number; mine: "like" | "meh" | null };

function visitorId(): string | null {
  try {
    let id = localStorage.getItem("visitor-id");
    if (!id) { id = crypto.randomUUID(); localStorage.setItem("visitor-id", id); }
    return id;
  } catch { return null; }
}

export function PostActions({ postId, title }: { postId: string; title: string }) {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const vid = visitorId();
    fetch(`/api/letter/reactions?post=${postId}${vid ? `&visitor=${vid}` : ""}`).then((r) => r.json()).then((d) => { if (typeof d.like === "number") setCounts(d); }).catch(() => {});
    // 공유 링크로 들어왔으면 한 번 기록 (같은 탭에서 새로고침하면 다시 세지 않아요)
    const q = new URLSearchParams(location.search);
    if (q.get("utm_source") === "share") {
      const key = `share-visit-${postId}`;
      try {
        if (!sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, "1");
          fetch("/api/letter/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ postId, kind: "visit", channel: (q.get("utm_medium") ?? "").replace(/[^a-z0-9_-]/gi, "").slice(0, 20) || null, visitorId: vid }) }).catch(() => {});
        }
      } catch { /* 저장 막힘 */ }
    }
  }, [postId]);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 1800); return () => clearTimeout(t); }, [toast]);

  async function react(kind: "like" | "meh") {
    const vid = visitorId();
    if (!vid || !counts || busy) return;
    setBusy(true);
    const next = counts.mine === kind ? null : kind;
    try {
      const res = await fetch("/api/letter/reactions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ postId, visitorId: vid, kind: next }) });
      const d = await res.json();
      if (res.ok) setCounts(d); else setToast(d.error ?? "반응을 남기지 못했어요.");
    } catch { setToast("반응을 남기지 못했어요."); } finally { setBusy(false); }
  }

  async function share() {
    const native = typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;
    const channel = native ? "native" : "copy";
    const url = `${location.origin}/letter/${postId}?utm_source=share&utm_medium=${channel}&utm_campaign=letter-${postId.slice(0, 8)}`;
    let done = false;
    try {
      if (native) { await navigator.share({ title, url }); done = true; }
      else { await navigator.clipboard.writeText(url); done = true; setToast("링크를 복사했어요. 원하는 곳에 붙여넣어 공유해보세요."); }
    } catch { /* 공유창을 닫았거나 복사가 막힘 */ }
    if (!done && !native) setToast("복사하지 못했어요. 주소창의 링크를 복사해주세요.");
    if (done) fetch("/api/letter/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ postId, kind: "share", channel, visitorId: visitorId() }) }).catch(() => {});
  }

  return (
    <section className="wl-actions-bar" aria-label="이 글에 반응하기">
      <p className="wl-actions-q">이 글, 어떠셨어요?</p>
      <div className="wl-actions-row">
        <button type="button" className={`wl-react${counts?.mine === "like" ? " on" : ""}`} onClick={() => react("like")} disabled={!counts || busy} aria-pressed={counts?.mine === "like"}>
          <ThumbsUp size={18} aria-hidden="true" /> 좋아요 <b>{counts?.like ?? "·"}</b>
        </button>
        <button type="button" className={`wl-react${counts?.mine === "meh" ? " on" : ""}`} onClick={() => react("meh")} disabled={!counts || busy} aria-pressed={counts?.mine === "meh"}>
          <ThumbsDown size={18} aria-hidden="true" /> 아쉬워요 <b>{counts?.meh ?? "·"}</b>
        </button>
        <button type="button" className="wl-react wl-share" onClick={share}>
          <Share2 size={18} aria-hidden="true" /> 공유하기
        </button>
      </div>
      {toast && <p className="wl-actions-toast" role="status">{toast}</p>}
    </section>
  );
}
