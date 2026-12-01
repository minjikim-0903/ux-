// 본문(간단한 마크다운)을 HTML로 바꿔요. 모든 글자를 먼저 이스케이프하니까 본문에 HTML을 넣어도 그대로 글자로 보여요.
// 쓸 수 있는 것 (한 줄 단위):
//   # 큰 제목                         → 큰 섹션 제목 (h2)
//   ## 소제목                          → 소제목 (h3)
//   - 목록 / - [라벨] 내용             → 목록, 라벨이 있으면 색 라벨이 붙어요
//   [카드] 라벨 | 제목 | #태그 #태그    → 단계 카드 (예: 운동 약 1시간 전 | 부스터)
//   체크: 내용                         → 강조된 체크 문장
//   > 내용                             → 흐린 설명 줄 (출처·기준 등)
//   ![설명](/letter-images/파일.svg)   → 우리 사이트 그림
//   유튜브 주소 한 줄                   → 영상
//   **굵게**                           → 굵은 글자

/** 제목 줄바꿈(Enter)은 글 제목에서만 살리고, 검색결과·메일 제목·미리보기에서는 한 줄로 써요. */
export function oneLine(s: string | null | undefined): string {
  return (s ?? "").replace(/\s*\n\s*/g, " ").trim();
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const inline = (s: string) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

const YT = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#][^\s]*)?$/;

/** 유튜브 주소면 영상 ID(11자), 아니면 null. */
export function youtubeId(text: string): string | null {
  return YT.exec(text.trim())?.[1] ?? null;
}

export type ListItem = { text: string; chip?: string };
export type Block =
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "p"; text: string }
  | { type: "check"; text: string }
  | { type: "caption"; text: string }
  | { type: "ul"; items: ListItem[] }
  | { type: "card"; label: string; title: string; tags: string[] }
  | { type: "video"; id: string }
  | { type: "img"; src: string; alt: string };

// 본문 그림: 안전을 위해 우리 사이트 public/letter-images/ 에 있는 그림만 받아요 (외부 주소는 글자로 보여요).
const IMG = /^!\[([^\]]{1,200})\]\((\/letter-images\/[a-z0-9][a-z0-9-]*\.(?:svg|png|jpe?g|webp))\)$/i;
const CARD = /^\[카드\]\s*(.+)$/;
const CHIP = /^\[([^\]]{1,12})\]\s+(.+)$/;

export function parseBody(body: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: ListItem[] = [];
  const flushPara = () => { if (para.length) blocks.push({ type: "p", text: para.join(" ") }); para = []; };
  const flushList = () => { if (list.length) blocks.push({ type: "ul", items: list }); list = []; };
  const flush = () => { flushPara(); flushList(); };

  for (const raw of body.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    const vid = youtubeId(line);
    const img = line.match(IMG);
    const card = line.match(CARD);
    if (img) { flush(); blocks.push({ type: "img", alt: img[1], src: img[2] }); }
    else if (vid) { flush(); blocks.push({ type: "video", id: vid }); }
    else if (card) {
      flush();
      const [label = "", title = "", tags = ""] = card[1].split("|").map((x) => x.trim());
      blocks.push({ type: "card", label, title, tags: tags.split(/\s+(?=#)/).map((t) => t.trim()).filter(Boolean) });
    }
    else if (line.startsWith("## ")) { flush(); blocks.push({ type: "h3", text: line.replace(/^##\s*/, "") }); }
    else if (line.startsWith("# ")) { flush(); blocks.push({ type: "h2", text: line.replace(/^#\s*/, "") }); }
    else if (line.startsWith("> ")) { flush(); blocks.push({ type: "caption", text: line.slice(2).trim() }); }
    else if (/^체크\s*:/.test(line)) { flush(); blocks.push({ type: "check", text: line }); }
    else if (/^[-*]\s+/.test(line)) {
      flushPara();
      const item = line.replace(/^[-*]\s+/, "");
      const chip = item.match(CHIP);
      list.push(chip ? { chip: chip[1], text: chip[2] } : { text: item });
    } else { flushList(); para.push(line); }
  }
  flush();
  return blocks;
}

type EmailStyle = { h2?: string; h3?: string; p?: string; ul?: string; li?: string; video?: string };

// 목록 라벨 색: 순서대로 돌아가며 써요 (디자인: 운동 전 · 운동 중 · 운동 후).
const CHIP_COLORS = ["#ffd47c", "#ffad04", "#be8000", "#e07a55", "#6aa84f"];

/**
 * 웹·메일 공용 HTML. style을 넘기면 메일용이에요 (메일은 class를 못 써서 스타일을 직접 붙여요).
 * 메일 앱은 영상을 재생하지 못해서, 메일에서는 썸네일을 누르면 유튜브로 가요.
 */
export function bodyToHtml(body: string, style?: EmailStyle): string {
  const attr = (s?: string) => (s ? ` style="${s}"` : "");
  return parseBody(body)
    .map((b) => {
      if (b.type === "h2") return `<h2${attr(style?.h2)}>${inline(b.text)}</h2>`;
      if (b.type === "h3") return `<h3${attr(style?.h3 ?? style?.h2)}>${inline(b.text)}</h3>`;
      if (b.type === "p") return `<p${attr(style?.p)}>${inline(b.text)}</p>`;
      if (b.type === "check") {
        return style
          ? `<p style="font-size:15px;line-height:1.75;margin:0 0 14px;color:#7a5200;font-weight:700;">${inline(b.text)}</p>`
          : `<p class="wl-check">${inline(b.text)}</p>`;
      }
      if (b.type === "caption") {
        return style ? `<p style="font-size:14px;margin:-4px 0 14px;color:#8a7262;">${inline(b.text)}</p>` : `<p class="wl-caption">${inline(b.text)}</p>`;
      }
      if (b.type === "card") {
        const tags = b.tags.map((t) => (style ? `<span style="margin-right:12px;">${escapeHtml(t)}</span>` : `<span>${escapeHtml(t)}</span>`)).join("");
        if (style) {
          return `<div style="background:#fde8d7;border-radius:20px;padding:16px 20px;margin:28px 0 14px;color:#3b2a20;"><span style="display:inline-block;background:#fff;border-radius:8px;padding:4px 8px;font-size:14px;font-weight:700;">${escapeHtml(b.label)}</span><p style="margin:10px 0 6px;font-size:18px;font-weight:700;">${escapeHtml(b.title)}</p>${tags ? `<p style="margin:0;font-size:14px;">${tags}</p>` : ""}</div>`;
        }
        return `<div class="wl-card-step"><span class="wl-card-label">${escapeHtml(b.label)}</span><p class="wl-card-title">${escapeHtml(b.title)}</p>${tags ? `<p class="wl-card-tags">${tags}</p>` : ""}</div>`;
      }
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
      const hasChip = b.items.some((i) => i.chip);
      let n = 0;
      const items = b.items.map((i) => {
        const chip = i.chip ? (() => { const c = CHIP_COLORS[n++ % CHIP_COLORS.length]; return style
          ? `<span style="display:inline-block;background:${c};color:#fff;border-radius:4px;padding:2px 6px;font-size:13px;margin-right:6px;">${escapeHtml(i.chip!)}</span>`
          : `<span class="wl-chip" style="background:${c}">${escapeHtml(i.chip!)}</span>`; })() : "";
        return `<li${attr(style?.li)}>${chip}${inline(i.text)}</li>`;
      }).join("");
      return `<ul${hasChip && !style ? ' class="wl-chip-list"' : attr(style?.ul)}>${items}</ul>`;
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
