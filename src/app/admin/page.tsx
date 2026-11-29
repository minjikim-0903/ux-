import type { Metadata } from "next";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/server";
import { LogoutButton } from "./logout-button";

// 관리자 페이지. src/middleware.ts가 로그인 쿠키로 잠가요 (비밀번호 입력은 /admin/login).
// 서버에서만 관리자 키로 읽어서 HTML로 보내요. 브라우저에는 키가 가지 않아요.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "관리자", robots: { index: false, follow: false } };

type Overview = {
  views_total: number; views_today: number;
  visitors_total: number; visitors_today: number;
  diagnoses_total: number; diagnoses_today: number;
  diagnosers_total: number; feedback_total: number;
  accounts_total: number; accounts_today: number; accounts_unused: number;
  bot_total: number; bot_today: number; bot_kinds: Record<string, number>;
  daily: { day: string; views: number; visitors: number; diagnoses: number; bots: number }[];
  principles: { principle: string; count: number }[];
  helpful: Record<string, number>;
};
type Step = { url: string; label?: string };
type Diagnosis = {
  id: string; created_at: string; user_id: string; steps: Step[];
  domain: string | null; audience: string | null; goal: string | null;
  ai_made: boolean | null; ai_tool: string | null;
  report: { verdict_headline?: string } | null;
};
type Issue = {
  diagnosis_id: string; rank: number; step_index: number; step_label: string | null;
  principle: string | null; confidence: string | null; problem: string; suggestion: string;
};
type Feedback = {
  created_at: string; ai_made: boolean; ai_tool: string | null; job_role: string | null;
  ux_helpful: string | null; feedback: string | null; diagnosis_id: string | null;
};

type BotEvent = {
  created_at: string; kind: string; path: string | null; detail: string | null;
  user_agent: string | null; user_id: string | null;
};

const LIMIT = 50;
const BOT_TEXT: Record<string, string> = {
  bot_ua: "봇 접속",
  rate_limit: "횟수 제한 걸림",
  blocked_url: "차단된 링크 진단 시도",
  bad_request: "잘못된 요청",
  no_auth: "계정 없이 진단 요청",
  admin_login_failed: "관리자 비밀번호 틀림",
};
const HELPFUL_TEXT: Record<string, string> = { yes: "네", unsure: "잘 모르겠어요", no: "아니요", none: "답 안 함" };
const CONF_TEXT: Record<string, string> = { high: "높음", mid: "중간", low: "낮음" };

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
const short = (id: string) => id.slice(0, 8);

async function load() {
  const sb = supabaseAdmin();
  const [overview, diagnoses, feedback, bots] = await Promise.all([
    sb.rpc("admin_overview"),
    sb.from("diagnoses")
      .select("id, created_at, user_id, steps, domain, audience, goal, ai_made, ai_tool, report->verdict_headline")
      .order("created_at", { ascending: false }).limit(LIMIT),
    sb.from("feedback")
      .select("created_at, ai_made, ai_tool, job_role, ux_helpful, feedback, diagnosis_id")
      .order("created_at", { ascending: false }).limit(LIMIT),
    sb.from("bot_events")
      .select("created_at, kind, path, detail, user_agent, user_id")
      .order("created_at", { ascending: false }).limit(LIMIT),
  ]);
  const rows = ((diagnoses.data ?? []) as unknown as (Omit<Diagnosis, "report"> & { verdict_headline?: string })[])
    .map((d) => ({ ...d, report: { verdict_headline: d.verdict_headline } }));
  const ids = rows.map((d) => d.id);
  const issues = ids.length
    ? await sb.from("diagnosis_issues")
        .select("diagnosis_id, rank, step_index, step_label, principle, confidence, problem, suggestion")
        .in("diagnosis_id", ids).order("rank")
    : { data: [], error: null };
  const errors = [overview.error, diagnoses.error, feedback.error, issues.error, bots.error].filter(Boolean).map((e) => e!.message);
  return {
    overview: overview.data as Overview | null,
    diagnoses: rows as Diagnosis[],
    issues: (issues.data ?? []) as Issue[],
    feedback: (feedback.data ?? []) as Feedback[],
    bots: (bots.data ?? []) as BotEvent[],
    errors,
  };
}

function Stat({ label, today, total }: { label: string; today?: number; total: number }) {
  return (
    <div className="admin-stat">
      <p className="label">{label}</p>
      <p className="admin-stat-num">{total.toLocaleString()}</p>
      {today !== undefined && <p className="hint">오늘 {today.toLocaleString()}</p>}
    </div>
  );
}

export default async function AdminPage() {
  const { overview: o, diagnoses, issues, feedback, bots, errors } = await load();
  const maxViews = Math.max(1, ...(o?.daily ?? []).map((d) => d.views));
  const issuesBy = new Map<string, Issue[]>();
  for (const it of issues) issuesBy.set(it.diagnosis_id, [...(issuesBy.get(it.diagnosis_id) ?? []), it]);
  const helpfulTotal = Object.values(o?.helpful ?? {}).reduce((a, b) => a + b, 0);

  return (
    <main className="wrap admin">
      <header className="admin-head">
        <div className="admin-head-row">
          <h1>관리자</h1>
          <Link href="/admin/wellness" className="link-btn">웰니스 레터 관리</Link>
          <LogoutButton />
        </div>
        <p className="hint">한국 시간 기준 · 새로고침하면 최신 숫자로 바뀌어요</p>
      </header>

      {errors.length > 0 && <div className="error" role="alert">일부 데이터를 불러오지 못했어요: {errors.join(" / ")}</div>}

      {o && (
        <>
          <section className="admin-stats">
            <Stat label="조회수" today={o.views_today} total={o.views_total} />
            <Stat label="방문자" today={o.visitors_today} total={o.visitors_total} />
            <Stat label="진단" today={o.diagnoses_today} total={o.diagnoses_total} />
            <Stat label="진단한 사람" total={o.diagnosers_total} />
            <Stat label="피드백" total={o.feedback_total} />
            <Stat label="익명 계정" today={o.accounts_today} total={o.accounts_total} />
            <Stat label="봇·의심 활동" today={o.bot_today} total={o.bot_total} />
          </section>

          <section className="admin-card">
            <h2>최근 14일</h2>
            <table className="admin-table">
              <thead><tr><th>날짜</th><th>조회수</th><th>방문자</th><th>진단</th><th>봇·의심</th></tr></thead>
              <tbody>
                {[...o.daily].reverse().map((d) => (
                  <tr key={d.day}>
                    <td className="mono">{d.day.slice(5)}</td>
                    <td>
                      <span className="admin-bar" style={{ width: `${(d.views / maxViews) * 100}%` }} aria-hidden="true" />
                      {d.views}
                    </td>
                    <td>{d.visitors}</td>
                    <td>{d.diagnoses}</td>
                    <td className={d.bots ? "admin-warn" : undefined}>{d.bots}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <div className="admin-two">
            <section className="admin-card">
              <h2>자주 나온 문제 (원리)</h2>
              {o.principles.length ? (
                <ol className="admin-rank">
                  {o.principles.map((p) => <li key={p.principle}><span>{p.principle}</span><b>{p.count}</b></li>)}
                </ol>
              ) : <p className="hint">아직 없어요.</p>}
            </section>
            <section className="admin-card">
              <h2>사용성이 개선될 것 같나요?</h2>
              {helpfulTotal ? (
                <ol className="admin-rank">
                  {["yes", "unsure", "no", "none"].filter((k) => o.helpful[k]).map((k) => (
                    <li key={k}><span>{HELPFUL_TEXT[k]}</span><b>{o.helpful[k]} ({Math.round((o.helpful[k] / helpfulTotal) * 100)}%)</b></li>
                  ))}
                </ol>
              ) : <p className="hint">아직 없어요.</p>}
            </section>
          </div>
        </>
      )}

      <section className="admin-card">
        <h2>봇·의심 활동</h2>
        {o && (
          <div className="admin-bot-summary">
            <p>
              <b>진단 안 한 익명 계정</b> {o.accounts_unused.toLocaleString()} / {o.accounts_total.toLocaleString()}
              <span className="hint"> · 계정만 만들고 진단을 안 한 계정이 갑자기 늘면 봇일 수 있어요</span>
            </p>
            {Object.keys(o.bot_kinds).length > 0 && (
              <p className="admin-tags">
                <span className="hint">최근 7일</span>
                {Object.entries(o.bot_kinds).sort((a, b) => b[1] - a[1]).map(([k, c]) => (
                  <em key={k}>{BOT_TEXT[k] ?? k} {c}</em>
                ))}
              </p>
            )}
          </div>
        )}
        <div className="admin-scroll">
          <table className="admin-table">
            <thead><tr><th>시각</th><th>종류</th><th>경로</th><th>내용</th><th>브라우저 이름표</th><th>계정</th></tr></thead>
            <tbody>
              {bots.map((b, i) => (
                <tr key={i}>
                  <td className="mono">{fmt(b.created_at)}</td>
                  <td>{BOT_TEXT[b.kind] ?? b.kind}</td>
                  <td className="mono">{b.path ?? "-"}</td>
                  <td className="admin-text">{b.detail ?? "-"}</td>
                  <td className="mono admin-ua">{b.user_agent ?? "-"}</td>
                  <td className="mono">{b.user_id ? short(b.user_id) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!bots.length && <p className="hint">아직 기록이 없어요.</p>}
        </div>
      </section>

      <section className="admin-card">
        <h2>최근 진단 {diagnoses.length}건</h2>
        <p className="hint">줄을 누르면 단계와 찾은 문제가 펼쳐져요. 최근 {LIMIT}건까지 보여요.</p>
        <div className="admin-list">
          {diagnoses.map((d) => (
            <details key={d.id} className="admin-item">
              <summary>
                <span className="mono">{fmt(d.created_at)}</span>
                <span className="admin-url">{d.steps[0]?.url ?? "-"}</span>
                <span className="admin-tags">
                  {d.domain && <em>{d.domain}</em>}
                  <em>{d.steps.length}단계</em>
                  {d.ai_made && <em>AI{d.ai_tool ? ` · ${d.ai_tool}` : ""}</em>}
                </span>
              </summary>
              <div className="admin-detail">
                {d.report?.verdict_headline && <p><b>요약</b> {d.report.verdict_headline}</p>}
                <p><b>사용자</b> {d.audience || "-"}</p>
                <p><b>페이지 목적</b> {d.goal || "-"}</p>
                <p><b>방문자 ID</b> <span className="mono">{short(d.user_id)}</span></p>
                <ol className="admin-steps">
                  {d.steps.map((s, i) => <li key={i}><span className="mono">{s.url}</span>{s.label ? ` (${s.label})` : ""}</li>)}
                </ol>
                {(issuesBy.get(d.id) ?? []).map((it) => (
                  <div key={it.rank} className="admin-issue">
                    <p className="label">
                      {it.rank}. {it.step_index}단계{it.step_label ? ` ${it.step_label}` : ""} · {it.principle ?? "-"}
                      {it.confidence ? ` · 신뢰도 ${CONF_TEXT[it.confidence] ?? it.confidence}` : ""}
                    </p>
                    <p><b>문제</b> {it.problem}</p>
                    <p><b>제안</b> {it.suggestion}</p>
                  </div>
                ))}
              </div>
            </details>
          ))}
          {!diagnoses.length && <p className="hint">아직 진단이 없어요.</p>}
        </div>
      </section>

      <section className="admin-card">
        <h2>피드백 {feedback.length}건</h2>
        <div className="admin-scroll">
          <table className="admin-table">
            <thead><tr><th>날짜</th><th>AI 제작</th><th>직무</th><th>개선될 것 같나요</th><th>의견</th></tr></thead>
            <tbody>
              {feedback.map((f, i) => (
                <tr key={i}>
                  <td className="mono">{fmt(f.created_at)}</td>
                  <td>{f.ai_made ? `네${f.ai_tool ? ` · ${f.ai_tool}` : ""}` : "아니요"}</td>
                  <td>{f.job_role ?? "-"}</td>
                  <td>{HELPFUL_TEXT[f.ux_helpful ?? "none"]}</td>
                  <td className="admin-text">{f.feedback ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!feedback.length && <p className="hint">아직 피드백이 없어요.</p>}
        </div>
      </section>
    </main>
  );
}
