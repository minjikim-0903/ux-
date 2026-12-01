"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BRAND } from "@/lib/letter/brand";

/** 개인정보 수집·이용 안내 (펼친 상자와 팝업이 같은 내용을 써요). */
function PrivacyList() {
  return (
    <dl className="wl-privacy" aria-label="개인정보 수집·이용 안내">
      <div><dt>수집 항목</dt><dd>이메일 주소</dd></div>
      <div><dt>이용 목적</dt><dd>{BRAND} 뉴스레터 발송, 메일 열람·클릭 통계</dd></div>
      <div><dt>보관 기간</dt><dd>구독을 해지하면 더는 메일을 보내지 않아요. 해지는 메일함에서 할 수 있어요.</dd></div>
      <div><dt>동의 거부</dt><dd>동의하지 않을 수 있어요. 다만 뉴스레터를 받을 수 없어요.</dd></div>
    </dl>
  );
}

/** "자세히 보기"를 누르면 뜨는 안내 팝업. 닫기 버튼, 바깥 누르기, Esc로 닫혀요. */
function PrivacyDialog({ onClose }: { onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    closeBtn.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="wl-popup-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="wl-popup wl-privacy-pop" role="dialog" aria-modal="true" aria-labelledby="privacy-title">
        <button type="button" className="wl-popup-x" onClick={onClose} aria-label="닫기" ref={closeBtn}><X size={18} /></button>
        <h2 id="privacy-title">개인정보 수집·이용 안내</h2>
        <PrivacyList />
      </div>
    </div>
  );
}

/**
 * 구독 폼. privacy="popup"이면 안내를 "자세히 보기" 링크와 팝업으로 보여줘요 (메인 첫 화면).
 * 기본(inline)은 안내를 폼 아래에 펼쳐서 보여줘요.
 */
export function SubscribeForm({ privacy = "inline" }: { privacy?: "inline" | "popup" }) {
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!consent) { setError("메일 수신에 동의해야 구독할 수 있어요."); return; }
    setState("sending");
    setError(null);
    try {
      const res = await fetch("/api/letter/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, consent, website }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "구독하지 못했어요.");
      setState("done");
      // 구독한 브라우저에는 구독 팝업을 다시 띄우지 않아요.
      try { localStorage.setItem("letter-subscribed", "1"); } catch { /* 저장 막힘 */ }
    } catch (err) {
      setError(err instanceof Error ? err.message : "구독하지 못했어요.");
      setState("idle");
    }
  }

  if (state === "done") {
    return <p className="wl-sub-done" role="status">구독했어요. 매일 아침 9시에 갓 구운 {BRAND}를 보내드릴게요.</p>;
  }

  return (
    <form className="wl-sub" onSubmit={submit}>
      <div className="hero-form">
        <input
          type="email"
          required
          autoComplete="email"
          placeholder="이메일 주소"
          aria-label="이메일 주소"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button type="submit" className="btn primary" disabled={state === "sending"}>
          {state === "sending" ? "신청 중…" : "쿠키레터 받기"}
        </button>
      </div>
      <input
        className="wl-trap"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
      />
      <label className="wl-consent">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          개인정보(이메일) 수집·이용과 매일 아침 {BRAND} 메일 수신에 동의해요.
          {privacy === "popup" && (
            <>
              {" "}
              <button type="button" className="wl-privacy-more" onClick={(e) => { e.preventDefault(); setShowPrivacy(true); }}>자세히 보기</button>
            </>
          )}
        </span>
      </label>
      {privacy === "inline" && <PrivacyList />}
      {/* 3D 가게 같은 다른 요소에 가리지 않게 페이지 맨 위(body)에 띄워요 */}
      {showPrivacy && createPortal(<PrivacyDialog onClose={() => setShowPrivacy(false)} />, document.body)}
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
