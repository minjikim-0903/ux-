"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BRAND } from "@/lib/letter/brand";
import { SubscribeForm } from "./subscribe-form";

// 글을 반쯤 읽었을 때 뜨는 구독 팝업.
// 안 띄우는 경우: 메일로 들어온 사람(?from=mail), 이 브라우저에서 이미 구독한 사람,
// 최근 14일 안에 팝업을 닫은 사람. 닫기 버튼, 바깥 누르기, Esc로 닫혀요.

const SUBSCRIBED = "letter-subscribed";
const DISMISSED = "letter-popup-dismissed";
const QUIET_DAYS = 14;

function shouldSkip(): boolean {
  try {
    if (new URLSearchParams(location.search).get("from") === "mail") return true;
    if (localStorage.getItem(SUBSCRIBED) === "1") return true;
    const at = Number(localStorage.getItem(DISMISSED) ?? 0);
    return at > 0 && Date.now() - at < QUIET_DAYS * 86400_000;
  } catch {
    return false;
  }
}

export function SubscribePopup() {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (shouldSkip()) return;
    const article = document.querySelector(".wl-article");
    if (!article) return;
    const onScroll = () => {
      const r = article.getBoundingClientRect();
      // 글 높이의 절반이 화면 아래쪽을 지나가면 "반쯤 읽음"
      const read = (window.innerHeight - r.top) / r.height;
      if (read >= 0.5) { setOpen(true); window.removeEventListener("scroll", onScroll); }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    setTimeout(() => dialog.current?.querySelector<HTMLInputElement>('input[type="email"]')?.focus(), 50);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function close() {
    setOpen(false);
    try { if (localStorage.getItem(SUBSCRIBED) !== "1") localStorage.setItem(DISMISSED, String(Date.now())); } catch { /* 저장 막힘 */ }
  }

  if (!open) return null;
  return (
    <div className="wl-popup-bg" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="wl-popup" role="dialog" aria-modal="true" aria-labelledby="popup-title" ref={dialog}>
        <button type="button" className="wl-popup-x" onClick={close} aria-label="닫기"><X size={18} /></button>
        <p className="wl-popup-eyebrow">매일 아침 9시</p>
        <h2 id="popup-title">이 글, 도움이 됐나요?</h2>
        <p className="wl-popup-lede">{BRAND}이 매일 아침 이런 글을 한 스쿱씩 보내드려요. 이메일만 있으면 돼요.</p>
        <SubscribeForm />
      </div>
    </div>
  );
}
