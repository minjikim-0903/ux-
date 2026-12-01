// 본문(간단한 마크다운)을 HTML로 바꿔요. 소제목(## ), 목록(- ), **굵게**, 문단, 유튜브 영상만 지원해요.
// 모든 글자를 먼저 이스케이프하니까 본문에 HTML을 넣어도 그대로 글자로 보여요.
// 유튜브 주소가 한 줄에 단독으로 있으면 그 자리에 영상이 들어가요. 영상 ID는 11자 정해진 글자만 받아요.

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const inline = (s: string) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

const YT = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#][^\s]*)?$/;

/** 유튜브 주소면 영상 ID(11자), 아니면 null. */
export function youtubeId(text: string): string | null {
  return YT.exec(text.trim())?.[1] ?? null;
}

export type Block =
  | { type: "h2"; text: string }
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "video"; id: string }
  | { type: "img"; src: string; alt: string };

// 본문 그림: 한 줄에 ![설명](/letter-images/파일.svg) 처럼 써요.
// 안전을 위해 우리 사이트 public/letter-images/ 에 있는 그림만 받아요 (외부 주소는 글자로 보여요).
const IMG = /^!\[([^\]]{1,200})\]\((\/letter-images\/[a-z0-9][a-z0-9-]*\.(?:svg|png|jpe?g|webp))\)$/i;

export function parseBody(body: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flushPara = () => { if (para.length) blocks.push({ type: "p", text: para.join(" ") }); para = []; };
  const flushList = () => { if (list.length) blocks.push({ type: "ul", items: list }); list = []; };

  for (const raw of body.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) { flushPara(); flushList(); continue; }
    const vid = youtubeId(line);
    const img = line.match(IMG);
    if (img) {
      flushPara(); flushList();
      blocks.push({ type: "img", alt: img[1], src: img[2] });
    } else if (vid) {
      flushPara(); flushList();
      blocks.push({ type: "video", id: vid });
    } else if (line.startsWith("## ") || line.startsWith("# ")) {
      flushPara(); flushList();
      blocks.push({ type: "h2", text: line.replace(/^#+\s*/, "") });
    } else if (/^[-*]\s+/.test(line)) {
      flushPara();
      list.push(line.replace(/^[-*]\s+/, ""));
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara(); flushList();
  return blocks;
}

type EmailStyle = { h2?: string; p?: string; ul?: string; li?: string; video?: string };

/**
 * 웹·메일 공용 HTML. style을 넘기면 메일용이에요.
 * 메일 앱은 영상을 재생하지 못해서, 메일에서는 썸네일을 누르면 유튜브로 가요.
 */
export function bodyToHtml(body: string, style?: EmailStyle): string {
  const attr = (s?: string) => (s ? ` style="${s}"` : "");
  return parseBody(body)
    .map((b) => {
      if (b.type === "h2") return `<h2${attr(style?.h2)}>${inline(b.text)}</h2>`;
      if (b.type === "p") return `<p${attr(style?.p)}>${inline(b.text)}</p>`;
      if (b.type === "img") {
        // 메일에서는 사이트 전체 주소가 필요해요.
        const src = style ? `${(process.env.SITE_URL ?? "").replace(/\/$/, "")}${b.src}` : b.src;
        if (style) return `<p${attr(style.p)}><img src="${escapeHtml(src)}" alt="${escapeHtml(b.alt)}" width="560" style="max-width:100%;height:auto;border-radius:12px;"></p>`;
        return `<figure class="wl-figure"><img src="${escapeHtml(src)}" alt="${escapeHtml(b.alt)}" loading="lazy"><figcaption>${escapeHtml(b.alt)}</figcaption></figure>`;
      }
      if (b.type === "video") {
        const watch = `https://www.youtube.com/watch?v=${b.id}`;
        if (style) {
          return `<p${attr(style.p)}><a href="${watch}"><img src="https://img.youtube.com/vi/${b.id}/hqdefault.jpg" alt="유튜브 영상 보기" width="560"${attr(style.video)}></a><br><a href="${watch}" style="font-size:13px;color:#7a5200;">▶ 유튜브에서 영상 보기</a></p>`;
        }
        return `<div class="wl-video"><iframe src="https://www.youtube-nocookie.com/embed/${b.id}" title="유튜브 영상" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`;
      }
      return `<ul${attr(style?.ul)}>${b.items.map((i) => `<li${attr(style?.li)}>${inline(i)}</li>`).join("")}</ul>`;
    })
    .join("\n");
}

// ── 참고 영상 ──

/** 글의 재료로 쓰는 유튜브 영상. 설명(디스크립션)을 AI에게 넘겨요. */
export type VideoRef = { url: string; title: string; channel: string; description: string };

// ── 출처 ──

export type Source = { title: string; url: string };

/** http(s) 주소만 받아요. javascript: 같은 주소는 버려요. */
export function safeUrl(u: string): string | null {
  try {
    const url = new URL(u.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** "제목 | 주소" 또는 주소만 한 줄에 하나씩. 주소만 있으면 사이트 이름을 제목으로 써요. */
export function parseSources(text: string): Source[] {
  const out: Source[] = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const bar = line.lastIndexOf("|");
    const rawUrl = bar >= 0 ? line.slice(bar + 1) : line;
    const url = safeUrl(rawUrl);
    if (!url) continue;
    const title = (bar >= 0 ? line.slice(0, bar).trim() : "") || new URL(url).hostname.replace(/^www\./, "");
    out.push({ title: title.slice(0, 200), url });
  }
  return out.slice(0, 20);
}

export function sourcesToText(sources: Source[] | null | undefined): string {
  return (sources ?? []).map((s) => `${s.title} | ${s.url}`).join("\n");
}

/** 저장된 출처를 다시 걸러요 (DB 값도 믿지 않아요). */
export function cleanSources(sources: unknown): Source[] {
  if (!Array.isArray(sources)) return [];
  return sources.flatMap((s) => {
    const url = typeof s?.url === "string" ? safeUrl(s.url) : null;
    return url ? [{ title: typeof s.title === "string" && s.title.trim() ? s.title.trim() : new URL(url).hostname, url }] : [];
  });
}
