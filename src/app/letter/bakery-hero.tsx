"use client";

import { useEffect, useRef } from "react";
import { ADMIN_PROFILE } from "@/lib/letter/bakery-config";
import { BRAND_MEANING } from "@/lib/letter/brand";
import { SubscribeForm } from "./subscribe-form";
import "./bakery-hero.css";

// 홈 첫 화면: 에이전트들이 글을 굽는 3D 베이커리.
// 글자와 버튼은 서버에서 바로 그려지고, 3D 장면(three.js)은 그 뒤에 따로 불러와요. 그래서 첫 화면이 늦지 않아요.
// 장면 코드는 bakery-scene.js 에 있어요.

export type HeroPost = { id: string; title: string; date: string; issue: string; readTime: string; paragraphs: string[] };
export type HeroStats = { visitorsToday: number; subscribers: number; published: number } | null;

const SEEN_KEY = "bakery-seen";

export function BakeryHero({ brand, post, stats }: { brand: string; post: HeroPost | null; stats: HeroStats }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const hero = ref.current;
    if (!hero) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    let seen = false;
    try { seen = !!post && localStorage.getItem(SEEN_KEY) === post.id; } catch { /* 저장 막힘 */ }
    // 3D 간판 글자를 Pretendard로 그리려고 글꼴부터 받아요 (늦으면 2초 뒤 그냥 진행).
    const fontReady = Promise.race([document.fonts.load("bold 70px \"Pretendard Variable\"").catch(() => null), new Promise((ok) => setTimeout(ok, 2000))]);
    Promise.all([import("./bakery-scene"), fontReady])
      .then(([{ mountBakery }]) => {
        if (cancelled) return;
        cleanup = mountBakery(hero, {
          brand,
          post: post ? { ...post, url: `/letter/${post.id}` } : null,
          admin: ADMIN_PROFILE,
          seen,
          onSeen: () => { try { if (post) localStorage.setItem(SEEN_KEY, post.id); } catch { /* 저장 막힘 */ } },
        });
        hero.classList.add("ready");
      })
      .catch((e) => console.error("[bakery]", e)); // WebGL이 안 되면 글자만 보여요.
    return () => { cancelled = true; cleanup?.(); };
  }, [brand, post]);

  return (
    <section className="bh" ref={ref} aria-label={`${brand} 베이커리`}>
      <div className="copy" id="subscribe">
        <div className="eyebrow">매일 아침 9시</div>
        <h1>{brand}</h1>
        <p className="formula">{BRAND_MEANING.formula}</p>
        <p className="line">{BRAND_MEANING.line}</p>
        <p>5분이면 다 먹는 뷰티·웰니스 쿠키 한 조각, 매일 아침 구워 보내드려요.</p>
        <SubscribeForm privacy="popup" />
      </div>

      <div className="hud">
        {post && <button type="button" className="chip cookie-chip" data-bh="cookieChip"><span className="mini-cookie" />오늘의 쿠키</button>}
        {stats && (
          <>
            <div className="chip">오늘 방문자<b>{stats.visitorsToday.toLocaleString()}</b></div>
            <div className="chip">구독자<b>{stats.subscribers.toLocaleString()}</b></div>
            <div className="chip">구운 쿠키<b>{stats.published.toLocaleString()}</b></div>
          </>
        )}
      </div>

      <aside className="crew" data-bh="crew"><div className="crew-title">BAKERY CREW</div></aside>
      <div className="profile" data-bh="profile">
        <button type="button" className="x" data-bh="pClose" aria-label="닫기">×</button>
        <div data-bh="pBody" />
      </div>
      <div className="toast" data-bh="toast" role="status" />
      <div className="hint">캐릭터나 오른쪽 프로필을 눌러보세요</div>

      <div className="modal-bg" data-bh="cookieBg">
        <div className="pop" role="dialog" aria-modal="true" aria-label="오늘의 쿠키">
          <div className="cookie-wrap" data-bh="cookieWrap">
            <div className="half l" /><div className="half r" />
            {[[-46, -30], [44, -34], [-38, 26], [40, 30], [-8, 44], [10, -48], [-56, 2], [58, -4]].map(([dx, dy], i) => (
              <i key={i} className="crumb" style={{ ["--dx" as string]: `${dx}px`, ["--dy" as string]: `${dy}px` }} />
            ))}
            <span className="crunch">빠삭!</span>
          </div>
          <div className="sub">관리자 {ADMIN_PROFILE.name}가 쿠키를 건넸어요</div>
          {post ? (
            <h3>오늘의 쿠키를<br />읽으시겠어요?</h3>
          ) : (
            <h3>첫 쿠키는 곧 나와요.<br />구독하고 매일 아침 지식 채워요</h3>
          )}
          <div className="btns">
            <button type="button" className="no" data-bh="noBtn">{post ? "아니요" : "나중에"}</button>
            <button type="button" className="yes" data-bh="yesBtn">{post ? "네" : "쿠키레터 받기"}</button>
          </div>
        </div>
      </div>

      {post && (
        <div className="modal-bg" data-bh="articleBg">
          <article className="post" role="dialog" aria-modal="true" aria-labelledby="bh-article-title">
            <button type="button" className="x" data-bh="aClose" aria-label="닫기">×</button>
            <div className="eyebrow"><span className="mini-cookie" />오늘의 쿠키 · <span data-bh="aDate" /></div>
            <h2 id="bh-article-title" data-bh="aTitle" />
            <div className="meta" data-bh="aMeta" />
            <div className="body" data-bh="aBody" />
            <div className="actions">
              <a className="full" href={`/letter/${post.id}`}>전체 글 보기</a>
              <button type="button" className="sub" data-bh="aSub">쿠키레터 받기</button>
            </div>
          </article>
        </div>
      )}
    </section>
  );
}
