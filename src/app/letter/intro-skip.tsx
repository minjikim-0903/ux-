"use client";

/** 편지 열기 장면 건너뛰기. */
export function IntroSkip() {
  return (
    <button type="button" className="env-skip" onClick={() => document.documentElement.setAttribute("data-intro", "off")}>
      바로 읽기
    </button>
  );
}
