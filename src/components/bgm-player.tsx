"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BGM, showBgmOn } from "@/lib/bgm";

// 미니홈피처럼 페이지를 옮겨도 이어지는 BGM 플레이어.
// layout.tsx에 한 번만 둬서, 화면이 바뀌어도 <audio>가 그대로 남아 음악이 끊기지 않아요.
// 브라우저는 소리 나는 자동재생을 막아서, 처음엔 ▶를 눌러야 재생돼요.
// 한 번 켠 사람은 다음 방문 때 화면을 처음 누르는 순간 이어서 재생돼요. 끈 사람은 계속 꺼져 있어요.

const PREF_KEY = "bgm-on";
const VOL_KEY = "bgm-volume";

function readPref(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writePref(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* 저장이 막혀 있으면 넘어가요 */ }
}

export function BgmPlayer() {
  const path = usePathname() ?? "/";
  const audio = useRef<HTMLAudioElement>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.4);
  const [open, setOpen] = useState(false);
  const visible = BGM.length > 0 && showBgmOn(path);
  const track = BGM[index % Math.max(BGM.length, 1)];

  // 저장된 볼륨 불러오기
  useEffect(() => {
    const v = Number(readPref(VOL_KEY));
    if (v >= 0 && v <= 1 && readPref(VOL_KEY) !== null) setVolume(v);
  }, []);
  useEffect(() => { if (audio.current) audio.current.volume = volume; }, [volume]);

  // 예전에 켜둔 사람: 화면을 처음 누르면 이어서 재생
  useEffect(() => {
    if (!BGM.length || readPref(PREF_KEY) !== "1") return;
    const resume = () => { if (showBgmOn(window.location.pathname)) audio.current?.play().catch(() => {}); };
    window.addEventListener("pointerdown", resume, { once: true });
    window.addEventListener("keydown", resume, { once: true });
    return () => { window.removeEventListener("pointerdown", resume); window.removeEventListener("keydown", resume); };
  }, []);

  // 플레이어가 안 보이는 화면(UX 진단 등)으로 가면 멈추고, 뉴스레터로 돌아오면 이어서 틀어요.
  const pausedByRoute = useRef(false);
  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    if (!visible && !el.paused) { pausedByRoute.current = true; el.pause(); }
    if (visible && pausedByRoute.current) { pausedByRoute.current = false; el.play().catch(() => {}); }
  }, [visible]);

  if (!BGM.length) return null;

  function toggle() {
    const el = audio.current;
    if (!el) return;
    pausedByRoute.current = false;
    if (el.paused) { el.play().catch(() => {}); writePref(PREF_KEY, "1"); }
    else { el.pause(); writePref(PREF_KEY, "0"); }
  }

  function next() {
    setIndex((i) => (i + 1) % BGM.length);
    // 곡이 바뀐 뒤 재생 중이었으면 이어서 재생
    requestAnimationFrame(() => { if (playing) audio.current?.play().catch(() => {}); });
  }

  return (
    <>
      <audio
        ref={audio}
        src={track.src}
        preload="none"
        loop={BGM.length === 1}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => BGM.length > 1 && next()}
      />
      {visible && (
        <div className={`bgm${open ? " open" : ""}`} role="region" aria-label="배경음악">
          <button type="button" className="bgm-play" onClick={toggle} aria-label={playing ? "배경음악 멈추기" : "배경음악 틀기"}>
            {playing ? (
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="1.5" width="3" height="9" rx="1" fill="currentColor" /><rect x="7" y="1.5" width="3" height="9" rx="1" fill="currentColor" /></svg>
            ) : (
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.8v8.4a.6.6 0 0 0 .9.5l6.9-4.2a.6.6 0 0 0 0-1L3.9 1.3a.6.6 0 0 0-.9.5z" fill="currentColor" /></svg>
            )}
          </button>
          <button type="button" className="bgm-title" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            <span className={`bgm-eq${playing ? " on" : ""}`} aria-hidden="true"><i /><i /><i /></span>
            <span className="bgm-name">{track.title}{track.artist ? ` · ${track.artist}` : ""}</span>
          </button>
          {open && (
            <div className="bgm-more">
              <label className="bgm-vol">
                <span>볼륨</span>
                <input type="range" min={0} max={1} step={0.05} value={volume}
                  onChange={(e) => { const v = Number(e.target.value); setVolume(v); writePref(VOL_KEY, String(v)); }} />
              </label>
              {BGM.length > 1 && <button type="button" className="link-btn" onClick={next}>다음 곡 ▸</button>}
            </div>
          )}
        </div>
      )}
    </>
  );
}
