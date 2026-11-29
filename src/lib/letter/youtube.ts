import "server-only";
import { youtubeId, type VideoRef } from "./body";

// 유튜브 영상의 제목 · 채널 · 설명(디스크립션)을 가져와요. 글의 재료로 써요.
// 1) YOUTUBE_API_KEY가 있으면 공식 API (가장 안정적)
// 2) 없으면 영상 페이지에서 읽기 (서버 위치에 따라 유튜브가 막을 수 있어요)
// 둘 다 실패하면 어드민에서 설명을 직접 붙여넣어요.

export type { VideoRef };

export class VideoError extends Error {}

const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export async function fetchVideo(input: string): Promise<VideoRef> {
  const id = youtubeId(input);
  if (!id) throw new VideoError("유튜브 영상 주소가 아니에요.");
  const key = process.env.YOUTUBE_API_KEY;
  if (key) {
    try {
      return await fromApi(id, key);
    } catch (e) {
      console.error("[letter] 유튜브 API 실패, 페이지에서 다시 시도:", (e as Error).message);
    }
  }
  return fromPage(id);
}

async function fromApi(id: string, key: string): Promise<VideoRef> {
  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${id}&key=${encodeURIComponent(key)}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`API ${res.status}`);
  const s = (await res.json()).items?.[0]?.snippet;
  if (!s) throw new VideoError("영상을 찾지 못했어요. 비공개거나 삭제된 영상일 수 있어요.");
  return { url: watchUrl(id), title: s.title ?? "", channel: s.channelTitle ?? "", description: clip(s.description ?? "") };
}

async function fromPage(id: string): Promise<VideoRef> {
  let html: string;
  try {
    const res = await fetch(watchUrl(id), {
      headers: {
        "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36",
        "accept-language": "ko-KR,ko;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(String(res.status));
    html = await res.text();
  } catch (e) {
    throw new VideoError(`유튜브에서 영상 정보를 받지 못했어요 (${(e as Error).message}). 설명을 직접 붙여넣어 주세요.`);
  }
  const desc = jsonString(html, "shortDescription");
  // 페이지 안에 "title"이 여러 개라서, 영상 제목은 <meta name="title">을 먼저 봐요.
  const title = metaContent(html, "title") ?? jsonString(html, "title");
  const channel = jsonString(html, "ownerChannelName") ?? jsonString(html, "author");
  if (!title && desc === null) {
    throw new VideoError("영상 정보를 읽지 못했어요. 유튜브가 요청을 막았을 수 있어요. 설명을 직접 붙여넣어 주세요.");
  }
  return { url: watchUrl(id), title: title ?? "", channel: channel ?? "", description: clip(desc ?? "") };
}

/** 페이지 안 JSON에서 "key":"값"을 찾아 JSON 문자열로 풀어요. */
function jsonString(html: string, key: string): string | null {
  const m = new RegExp(`"${key}":("(?:[^"\\\\]|\\\\.)*")`).exec(html);
  if (!m) return null;
  try { return JSON.parse(m[1]) as string; } catch { return null; }
}

function metaContent(html: string, name: string): string | null {
  const m = new RegExp(`<meta name="${name}" content="([^"]*)"`).exec(html);
  return m ? m[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'") : null;
}

const clip = (s: string) => s.slice(0, 5000);
