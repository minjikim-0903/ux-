// 본문(간단한 마크다운)을 HTML로 바꿔요. 소제목(## ), 목록(- ), **굵게**, 문단만 지원해요.
// 모든 글자를 먼저 이스케이프하니까 본문에 HTML을 넣어도 그대로 글자로 보여요.

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const inline = (s: string) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

export type Block = { type: "h2"; text: string } | { type: "p"; text: string } | { type: "ul"; items: string[] };

export function parseBody(body: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flushPara = () => { if (para.length) blocks.push({ type: "p", text: para.join(" ") }); para = []; };
  const flushList = () => { if (list.length) blocks.push({ type: "ul", items: list }); list = []; };

  for (const raw of body.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) { flushPara(); flushList(); continue; }
    if (line.startsWith("## ") || line.startsWith("# ")) {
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

/** 웹·메일 공용 HTML. style은 메일용으로만 넘겨요. */
export function bodyToHtml(body: string, style?: { h2?: string; p?: string; ul?: string; li?: string }): string {
  const attr = (s?: string) => (s ? ` style="${s}"` : "");
  return parseBody(body)
    .map((b) => {
      if (b.type === "h2") return `<h2${attr(style?.h2)}>${inline(b.text)}</h2>`;
      if (b.type === "p") return `<p${attr(style?.p)}>${inline(b.text)}</p>`;
      return `<ul${attr(style?.ul)}>${b.items.map((i) => `<li${attr(style?.li)}>${inline(i)}</li>`).join("")}</ul>`;
    })
    .join("\n");
}
