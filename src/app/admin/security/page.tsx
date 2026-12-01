import type { Metadata } from "next";
import { supabaseAdmin } from "@/lib/supabase/server";

// 관리자 → 보안: AI·의심 접속 기록 (지난 7일). 기록 규칙은 src/lib/access-block.ts, 기록은 bot_events 표.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "보안 · 관리", robots: { index: false, follow: false } };

type Ev = { kind: string; path: string | null; detail: string | null; user_agent: string | null; country: string | null; created_at: string };

const KIND: Record<string, { label: string; blocked: boolean; hint: string }> = {
  geo_block: { label: "중국 접속 차단", blocked: true, hint: "중국(CN)에서 들어온 접속" },
  cn_bot: { label: "중국 봇 차단", blocked: true, hint: "Bytespider, Baidu 등" },
  ai_train: { label: "AI 학습 봇 방문", blocked: false, hint: "GPTBot, ClaudeBot, CCBot 등 (허용)" },
  scraper: { label: "수집 도구 차단", blocked: true, hint: "python, curl, 헤드리스 브라우저 등" },
  ai_search: { label: "AI 검색 봇 방문", blocked: false, hint: "ChatGPT·Perplexity·Claude 검색 (허용, GEO)" },
  rate_limit: { label: "횟수 제한 걸림", blocked: true, hint: "구독·댓글을 너무 자주 보냄" },
  admin_login_failed: { label: "관리자 로그인 실패", blocked: true, hint: "비밀번호 틀림" },
  bot_ua: { label: "기타 봇 방문", blocked: false, hint: "검색 엔진, 링크 미리보기 등" },
  bad_request: { label: "잘못된 요청", blocked: true, hint: "형식이 틀린 요청" },
  blocked_url: { label: "막힌 링크 진단", blocked: true, hint: "UX 진단" },
  no_auth: { label: "인증 없음", blocked: true, hint: "UX 진단" },
};
const SHOW_FIRST = ["geo_block", "cn_bot", "ai_train", "scraper", "ai_search", "rate_limit", "admin_login_failed"];

const fmt = (iso: string) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
const day = (iso: string) => new Date(iso).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" });

export default async function SecurityAdmin() {
  const since = new Date(Date.now() - 7 * 86400_000).toISOString();
  const { data, error } = await supabaseAdmin().from("bot_events")
    .select("kind, path, detail, user_agent, country, created_at")
    .gte("created_at", since).order("created_at", { ascending: false }).limit(5000);
  const events = (data ?? []) as Ev[];

  const byKind = new Map<string, number>();
  const byAgent = new Map<string, { n: number; kind: string }>();
  const byDay = new Map<string, { blocked: number; aiSearch: number }>();
  for (const e of events) {
    byKind.set(e.kind, (byKind.get(e.kind) ?? 0) + 1);
    if (e.kind !== "bot_ua" && e.detail) {
      const cur = byAgent.get(e.detail) ?? { n: 0, kind: e.kind };
      cur.n++; byAgent.set(e.detail, cur);
    }
    const d = day(e.created_at);
    const cur = byDay.get(d) ?? { blocked: 0, aiSearch: 0 };
    if (e.kind === "ai_search") cur.aiSearch++; else if (KIND[e.kind]?.blocked) cur.blocked++;
    byDay.set(d, cur);
  }
  const kinds = [...SHOW_FIRST, ...[...byKind.keys()].filter((k) => !SHOW_FIRST.includes(k))];
  const topAgents = [...byAgent.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 15);
  const days = [...byDay.entries()].reverse();
  const maxDay = Math.max(1, ...days.map(([, v]) => v.blocked + v.aiSearch));
  const recent = events.filter((e) => e.kind !== "bot_ua").slice(0, 60);

  return (
    <main className="wrap admin">
      <div className="wl-admin-head">
        <div>
          <h1>보안</h1>
          <p className="hint">지난 7일 동안의 AI·의심 접속이에요. 중국 접속, 중국 봇, 수집 도구는 막고, AI 검색·학습 봇은 GEO를 위해 허용하면서 기록해요.</p>
        </div>
      </div>
      {error && <p className="error">기록을 불러오지 못했어요: {error.message}</p>}

      <section className="admin-stats">
        {kinds.map((k) => (
          <div className="admin-stat" key={k}>
            <p className="label">{KIND[k]?.label ?? k} {KIND[k] && <span className={`wl-badge ${KIND[k].blocked ? "failed" : "published"}`}>{KIND[k].blocked ? "차단" : "허용"}</span>}</p>
            <p className="admin-stat-num">{(byKind.get(k) ?? 0).toLocaleString()}</p>
            <p className="hint">{KIND[k]?.hint ?? ""}</p>
          </div>
        ))}
      </section>

      <section className="admin-card">
        <h2>날짜별</h2>
        {days.length === 0 ? <p className="hint">지난 7일 동안 기록이 없어요.</p> : (
          <div className="sec-days">
            {days.map(([d, v]) => (
              <div className="sec-day" key={d}>
                <span className="mono">{d}</span>
                <span className="sec-bar">
                  <i className="b" style={{ width: `${(v.blocked / maxDay) * 100}%` }} />
                  <i className="s" style={{ width: `${(v.aiSearch / maxDay) * 100}%` }} />
                </span>
                <span className="hint">차단 {v.blocked} · AI 검색 {v.aiSearch}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="admin-card">
        <h2>많이 들어온 봇·접속</h2>
        {topAgents.length === 0 ? <p className="hint">아직 없어요.</p> : (
          <div className="admin-scroll">
            <table className="admin-table">
              <thead><tr><th>무엇</th><th>종류</th><th>횟수</th></tr></thead>
              <tbody>{topAgents.map(([name, v]) => (
                <tr key={name}><td>{name}</td><td>{KIND[v.kind]?.label ?? v.kind}</td><td className="mono">{v.n.toLocaleString()}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin-card">
        <h2>최근 기록</h2>
        {recent.length === 0 ? <p className="hint">아직 없어요.</p> : (
          <div className="admin-scroll">
            <table className="admin-table">
              <thead><tr><th>언제</th><th>종류</th><th>내용</th><th>나라</th><th>경로</th></tr></thead>
              <tbody>{recent.map((e, i) => (
                <tr key={i}>
                  <td className="mono">{fmt(e.created_at)}</td>
                  <td>{KIND[e.kind]?.label ?? e.kind}</td>
                  <td title={e.user_agent ?? ""}>{e.detail ?? "—"}</td>
                  <td>{e.country ?? "—"}</td>
                  <td className="mono">{e.path ?? "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
