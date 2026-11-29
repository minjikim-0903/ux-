import type { Metadata } from "next";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/server";
import { formatIssueDate } from "@/lib/wellness/dates";
import { SEND_TEXT, STATUS_TEXT } from "@/lib/wellness/labels";
import { listPosts, type Post } from "@/lib/wellness/repo";
import { releaseStuck } from "@/lib/wellness/watchdog";

// 웰니스 레터 관리: 통계 + 글 목록. src/middleware.ts가 /admin 아래를 잠가요.
// 숫자는 wellness_overview() 한 번으로 계산해요 (supabase/migrations/20261129100000_wellness_newsletter.sql).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "웰니스 레터 관리", robots: { index: false, follow: false } };

type Overview = {
  subs_active: number; subs_total: number; subs_pending: number; subs_new_today: number; subs_new_7d: number; unsubs_7d: number;
  views_7d: number; visitors_7d: number;
  posts: { draft: number; scheduled: number; send_failed: number; published: number; failed: number;
    auto_published: number; manual_published: number; auto_failed_30d: number };
  daily: { day: string; new_subs: number; unsubs: number; views: number; sent: number }[];
  top_posts: { id: string; title: string | null; source: "manual" | "auto"; publish_date: string | null;
    sent_count: number | null; views: number; visitors: number }[];
};

function Stat({ label, value, hint, warn }: { label: string; value: number | string; hint?: string; warn?: boolean }) {
  return (
    <div className="admin-stat">
      <p className="label">{label}</p>
      <p className={`admin-stat-num${warn ? " admin-warn" : ""}`}>{typeof value === "number" ? value.toLocaleString() : value}</p>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export default async function WellnessAdmin() {
  const errors: string[] = [];
  await releaseStuck().catch(() => {});
  const [overview, posts] = await Promise.all([
    supabaseAdmin().rpc("wellness_overview").then((r) => {
      if (r.error) errors.push(r.error.message);
      return (r.data ?? null) as Overview | null;
    }),
    listPosts().catch((e: Error) => { errors.push(e.message); return [] as Post[]; }),
  ]);
  const o = overview;
  const maxViews = Math.max(1, ...(o?.daily.map((d) => d.views) ?? [0]));
  // 지난 7일 해지율: 7일 동안 해지한 사람 / (지금 구독 중 + 7일 동안 해지한 사람)
  const churn = o && o.subs_active + o.unsubs_7d > 0 ? Math.round((o.unsubs_7d / (o.subs_active + o.unsubs_7d)) * 1000) / 10 : 0;

  return (
    <main className="wrap admin">
      <div className="wl-admin-top">
        <Link href="/admin" className="link-btn back">← 관리자</Link>
        <Link href="/wellness" className="link-btn">공개 페이지 보기</Link>
      </div>
      <div className="wl-admin-head">
        <div>
          <h1>웰니스 레터</h1>
          <p className="hint">한국 시간 기준 · 자동 글은 매일 아침 7시에 만들어져 9시에 함께 보내요</p>
        </div>
        <Link href="/admin/wellness/new" className="btn primary">새 글 쓰기</Link>
      </div>

      {errors.length > 0 && <div className="error" role="alert">일부 데이터를 불러오지 못했어요: {errors.join(" / ")}</div>}

      {o && (
        <>
          <section className="admin-stats">
            <Stat label="구독 중" value={o.subs_active} hint={`오늘 +${o.subs_new_today} · 7일 +${o.subs_new_7d}`} />
            <Stat label="7일 해지" value={o.unsubs_7d} hint={`해지율 ${churn}%`} warn={churn >= 5} />
            <Stat label="누적 구독" value={o.subs_total} hint={`해지 포함 · 확인 대기 ${o.subs_pending}`} />
            <Stat label="7일 조회수" value={o.views_7d} hint={`방문자 ${o.visitors_7d.toLocaleString()}명`} />
            <Stat label="발행된 글" value={o.posts.published} hint={`자동 ${o.posts.auto_published} · 수동 ${o.posts.manual_published}`} />
            <Stat label="예약 · 임시저장" value={`${o.posts.scheduled} · ${o.posts.draft}`} />
            <Stat label="발송 실패 (확인 필요)" value={o.posts.send_failed} hint="글을 열어 발송 대기로 되돌려요" warn={o.posts.send_failed > 0} />
            <Stat label="자동 글 중단 (30일)" value={o.posts.auto_failed_30d} hint="검수 3회 재시도 실패 등" warn={o.posts.auto_failed_30d > 0} />
          </section>

          <div className="admin-two">
            <section className="admin-card">
              <h2>최근 14일</h2>
              <table className="admin-table">
                <thead><tr><th>날짜</th><th>조회수</th><th>보낸 메일</th><th>새 구독</th><th>해지</th></tr></thead>
                <tbody>
                  {[...o.daily].reverse().map((d) => (
                    <tr key={d.day}>
                      <td className="mono">{d.day.slice(5)}</td>
                      <td>
                        <span className="admin-bar" style={{ width: `${(d.views / maxViews) * 100}%` }} aria-hidden="true" />
                        {d.views}
                      </td>
                      <td>{d.sent || "—"}</td>
                      <td>{d.new_subs ? `+${d.new_subs}` : 0}</td>
                      <td className={d.unsubs ? "admin-warn" : undefined}>{d.unsubs}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="admin-card">
              <h2>많이 읽은 글</h2>
              {o.top_posts.length ? (
                <ol className="admin-rank">
                  {o.top_posts.map((p) => (
                    <li key={p.id}>
                      <span><Link href={`/admin/wellness/${p.id}`}>{p.title ?? "(제목 없음)"}</Link>
                        <span className="hint"> · {p.source === "auto" ? "자동" : "수동"}{p.publish_date ? ` · ${p.publish_date.slice(5)}` : ""}</span>
                      </span>
                      <b>{p.views} <span className="hint">({p.visitors}명)</span></b>
                    </li>
                  ))}
                </ol>
              ) : <p className="hint">아직 발행된 글이 없어요.</p>}
              <p className="hint wl-stat-note">웹에서 본 횟수예요. 메일 열람·클릭은 아직 세지 않아요.</p>
            </section>
          </div>
        </>
      )}

      <section className="admin-card">
        <h2>글 목록</h2>
        {posts.length === 0 ? (
          <p className="hint">아직 글이 없어요.</p>
        ) : (
          <div className="admin-scroll">
            <table className="admin-table">
              <thead>
                <tr><th>발행일</th><th>구분</th><th>제목 / 주제</th><th>상태</th><th>발송</th></tr>
              </thead>
              <tbody>
                {posts.map((p) => (
                  <tr key={p.id}>
                    <td className="mono">{p.publish_date ? formatIssueDate(p.publish_date) : "—"}</td>
                    <td>{p.source === "auto" ? "자동" : p.input_mode === "raw" ? "수동·원문" : "수동"}</td>
                    <td><Link href={`/admin/wellness/${p.id}`}>{p.title || p.topic || "(제목 없음)"}</Link></td>
                    <td><span className={`wl-badge ${p.status}`}>{STATUS_TEXT[p.status]}</span></td>
                    <td>{p.status === "published" && p.send_status === "pending" ? "웹에만 발행"
                      : p.status === "published" || p.send_status !== "pending" ? `${SEND_TEXT[p.send_status]}${p.sent_count != null ? ` · ${p.sent_count}명` : ""}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
