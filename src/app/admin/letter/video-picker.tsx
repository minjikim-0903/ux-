"use client";

import { useState } from "react";
import type { VideoRef } from "@/lib/letter/body";

const MAX = 3;

/**
 * 참고 유튜브 영상. 주소를 넣고 '가져오기'를 누르면 제목 · 채널 · 설명을 채워요.
 * 설명은 AI가 읽는 재료라서 직접 고칠 수 있어요. 못 가져오면 직접 붙여넣어요.
 */
export function VideoPicker({ videos, onChange }: { videos: VideoRef[]; onChange: (v: VideoRef[]) => void }) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    if (!url.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/letter/youtube", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        // 정보를 못 가져와도 주소가 맞으면 빈 칸으로 추가해서 설명을 직접 붙여넣게 해요.
        if (res.status === 422 && /직접 붙여넣어/.test(data.error ?? "")) {
          onChange([...videos, { url: url.trim(), title: "", channel: "", description: "" }]);
          setUrl("");
        }
        throw new Error(data.error ?? "영상 정보를 가져오지 못했어요.");
      }
      onChange([...videos, data.video as VideoRef]);
      setUrl("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const update = (i: number, patch: Partial<VideoRef>) => onChange(videos.map((v, j) => (j === i ? { ...v, ...patch } : v)));

  return (
    <div className="wl-field">
      <span className="label">참고 유튜브 영상 (선택 · 최대 {MAX}개)</span>
      {videos.map((v, i) => (
        <div key={v.url + i} className="wl-video-card">
          <div className="wl-video-head">
            <input value={v.title} maxLength={300} onChange={(e) => update(i, { title: e.target.value })} placeholder="영상 제목" aria-label="영상 제목" />
            <button type="button" className="link-btn" onClick={() => onChange(videos.filter((_, j) => j !== i))}>빼기</button>
          </div>
          <input value={v.channel} maxLength={200} onChange={(e) => update(i, { channel: e.target.value })} placeholder="채널 이름" aria-label="채널 이름" />
          <textarea rows={5} value={v.description} maxLength={5000} onChange={(e) => update(i, { description: e.target.value })}
            placeholder="영상 설명(디스크립션)을 붙여넣어요. AI가 이 내용을 재료로 써요." aria-label="영상 설명" />
          <a href={v.url} target="_blank" rel="noopener noreferrer" className="wl-hint">{v.url}</a>
        </div>
      ))}
      {videos.length < MAX && (
        <div className="hero-form wl-video-add">
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://youtu.be/..." aria-label="유튜브 주소"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
          <button type="button" className="btn" onClick={add} disabled={loading || !url.trim()}>{loading ? "가져오는 중…" : "가져오기"}</button>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <span className="wl-hint">영상 설명을 재료로, 아래 &lsquo;내 인사이트&rsquo;를 중심에 두고 AI가 글을 써요. 영상은 출처에 자동으로 붙어요.</span>
    </div>
  );
}
