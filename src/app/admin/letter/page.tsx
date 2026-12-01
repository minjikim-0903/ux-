import type { Metadata } from "next";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/server";
import { formatIssueDate } from "@/lib/letter/dates";
import { SEND_TEXT, STATUS_TEXT } from "@/lib/letter/labels";
import { emailStats, engagementStats, listPosts, postViewCount, recentComments, returningVisitors, trafficSources, type Post } from "@/lib/letter/repo";
import { AI_SOURCES, SOURCE_LABEL } from "@/lib/traffic-source";
import { CommentDelete } from "./comment-delete";
import { releaseStuck } from "@/lib/letter/watchdog";
import { BRAND } from "@/lib/letter/brand";

// 뉴스레터 관리: 통계 + 글 목록. src/middleware.ts가 /admin 아래를 잠가요.
// 숫자는 letter_overview() 한 번으로 계산해요 (supabase/migrations/20261129100400_rename_to_letter.sql).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `${BRAND} 관리`, robots: { index: false, follow: false } };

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

export default async function LetterAdmin() {
  const errors: string[] = [];
  await releaseStuck().catch(() => {});
  const [overview, posts, comments, mail, returning, engage, sources] = await Promise.all([
    supabaseAdmin().rpc("letter_overview").then((r) => {
      if (r.error) errors.push(r.error.message);
      return (r.data ?? null) as Overview | null;
    }),
    listPosts().catch((e: Error) => { errors.push(e.message); return [] as Post[]; }),
    recentComments().catch(() => null),
    emailStats().catch(() => null),
    returningVisitors(30),
    engagementStats().catch(() => null),
    trafficSources(30),
  ]);
  const o = overview;
  const maxViews = Math.max(1, ...(o?.daily.map((d) => d.views) ?? [0]));
  // 지난 7일 해지율: 7일 동안 해지한 사람 / (지금 구독 중 + 7일 동안 해지한 사람)
  const churn = o && o.subs_active + o.unsubs_7d > 0 ? Math.round((o.unsubs_7d / (o.subs_active + o.unsubs_7d)) * 1000) / 10 : 0;

  return (
    <main className="wrap admin">
      <div className="wl-admin-top">
        <span />
        <Link href="/" className="link-btn">공개 페이지 보기 ↗</Link>
      </div>
      <div className="wl-admin-head">
        <div>
          <h1>{BRAND}</h1>
          <p className="hint">한국 시간 기준 · 자동 글은 매일 아침 7시에 만들어져 9시에 함께 보내요</p>
        </div>
        <Link href="/admin/letter/new" className="btn primary">새 글 쓰기</Link>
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
                      <span><Link href={`/admin/letter/${p.id}`}>{p.title ?? "(제목 없음)"}</Link>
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
                    <td><Link href={`/admin/letter/${p.id}`}>{p.title || p.topic || "(제목 없음)"}</Link></td>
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

      <section className="admin-card">
        <h2>유입 경로 (30일)</h2>
        <p className="hint">사람이 처음 들어온 곳이에요 (봇 제외). AI 검색은 ChatGPT·Perplexity·Claude·Gemini 등의 답변 속 링크를 눌러 들어온 사람이에요. 기록은 2026-12-01부터 쌓여요.</p>
        {(() => {
          const aiSet = new Set<string>(AI_SOURCES);
          const ai = (sources ?? []).filter((s) => aiSet.has(s.source));
          const aiPeople = ai.reduce((n, s) => n + s.visitors, 0);
          return (
            <>
              <div className="admin-stats">
                <Stat label="AI 검색으로 들어온 사람" value={aiPeople} hint={ai.length ? ai.map((s) => `${SOURCE_LABEL[s.source] ?? s.source} ${s.visitors}`).join(" · ") : "아직 없어요"} />
              </div>
              {!sources || sources.length === 0 ? <p className="hint">아직 기록이 없어요.</p> : (
                <div className="admin-scroll">
                  <table className="admin-table">
                    <thead><tr><th>어디서</th><th>사람</th><th>들어온 횟수</th></tr></thead>
                    <tbody>{sources.map((s) => (
                      <tr key={s.source}>
                        <td>{SOURCE_LABEL[s.source] ?? s.source}{aiSet.has(s.source) && <span className="wl-badge published" style={{ marginLeft: 6 }}>AI</span>}</td>
                        <td className="mono">{s.visitors}</td><td className="mono">{s.visits}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </>
          );
        })()}
      </section>

      <section className="admin-card">
        <h2>반응 · 공유</h2>
        <p className="hint">조회는 브라우저에서 실제로 연 것만 세요 (AI·봇 제외). 공유로 들어옴은 공유 링크(utm_source=share)로 들어온 방문이에요.</p>
        <EngagementTable posts={posts.filter((p) => p.status === "published")} engage={engage} />
      </section>

      <section className="admin-card">
        <h2>메일 성과 · 다시 온 사람</h2>
        <p className="hint">열어봄은 메일 속 보이지 않는 그림으로 세요. 애플 메일은 미리 열어두기도 하고 그림을 막는 메일 앱도 있어서 실제와 조금 다를 수 있어요. 숫자는 모두 중복 없이 사람 기준이에요.</p>
        <div className="admin-stats">
          <Stat label="두 편 이상 열어본 구독자" value={mail?.repeatOpeners ?? 0} hint={`메일을 한 번이라도 연 구독자 ${mail?.openers ?? 0}명 중`} />
          <Stat label="다시 온 방문자 (30일)" value={returning?.returning ?? 0} hint={`서로 다른 날 2번 이상 · 전체 ${returning?.visitors ?? 0}명 중${returning && returning.visitors > 0 ? ` (${Math.round((returning.returning / returning.visitors) * 100)}%)` : ""}`} />
        </div>
        {!mail || mail.posts.length === 0 ? (
          <p className="hint">아직 구독자에게 보낸 메일이 없어요. 9시 발송이 되면 여기에 쌓여요.</p>
        ) : (
          <div className="admin-scroll">
            <table className="admin-table">
              <thead><tr><th>글</th><th>보냄</th><th>열어봄</th><th>열람률</th><th>링크 누름</th><th>클릭률</th></tr></thead>
              <tbody>
                {mail.posts.map((m) => {
                  const p = posts.find((x) => x.id === m.post_id);
                  const rate = (n: number) => (m.sent > 0 ? `${Math.round((n / m.sent) * 100)}%` : "—");
                  return (
                    <tr key={m.post_id}>
                      <td><Link href={`/admin/letter/${m.post_id}`}>{(p?.title ?? "(지운 글)").replace(/\n/g, " ")}</Link></td>
                      <td className="mono">{m.sent}</td><td className="mono">{m.opened}</td><td className="mono">{rate(m.opened)}</td>
                      <td className="mono">{m.clicked}</td><td className="mono">{rate(m.clicked)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin-card">
        <h2>최근 댓글</h2>
        {comments === null ? (
          <p className="hint">댓글을 불러오지 못했어요.</p>
        ) : comments.length === 0 ? (
          <p className="hint">아직 댓글이 없어요.</p>
        ) : (
          <div className="admin-scroll">
            <table className="admin-table">
              <thead>
                <tr><th>언제</th><th>글</th><th>닉네임</th><th>내용</th><th></th></tr>
              </thead>
              <tbody>
                {comments.map((c) => (
                  <tr key={c.id}>
                    <td className="mono">{new Date(c.created_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                    <td><Link href={`/letter/${c.post_id}`} target="_blank">{c.post_title || "(제목 없음)"}</Link></td>
                    <td>{c.nickname}</td>
                    <td className="admin-comment-body">{c.body}</td>
                    <td><CommentDelete id={c.id} /></td>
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

const CHANNEL_TEXT: Record<string, string> = { native: "휴대폰 공유", copy: "링크 복사" };

/** 글별 조회·좋아요·아쉬워요·공유 누름·공유로 들어옴. */
async function EngagementTable({ posts, engage }: { posts: Post[]; engage: Awaited<ReturnType<typeof engagementStats>> | null }) {
  if (!posts.length) return <p className="hint">발행된 글이 없어요.</p>;
  const views = await Promise.all(posts.map((p) => postViewCount(p.id)));
  return (
    <div className="admin-scroll">
      <table className="admin-table">
        <thead><tr><th>글</th><th>조회</th><th>좋아요</th><th>아쉬워요</th><th>공유 누름</th><th>공유로 들어옴</th></tr></thead>
        <tbody>
          {posts.map((p, i) => {
            const e = engage?.find((x) => x.post_id === p.id);
            const ch = e ? Object.entries(e.channels).map(([k, n]) => `${CHANNEL_TEXT[k] ?? k} ${n}`).join(" · ") : "";
            return (
              <tr key={p.id}>
                <td><Link href={`/admin/letter/${p.id}`}>{(p.title ?? "(제목 없음)").replace(/\n/g, " ")}</Link></td>
                <td className="mono">{views[i] ?? "—"}</td>
                <td className="mono">{e?.like ?? 0}</td>
                <td className="mono">{e?.meh ?? 0}</td>
                <td className="mono">{e?.shares ?? 0}</td>
                <td className="mono">{e?.shareVisits ?? 0}{ch ? <span className="hint"> ({ch})</span> : null}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
