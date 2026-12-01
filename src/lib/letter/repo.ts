import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { Source, VideoRef } from "./body";
import type { Cover } from "./schema";

// 뉴스레터 DB는 이 파일로만 읽고 써요.
// 상태가 바뀌는 쓰기는 "지금 상태가 X일 때만" 조건을 붙여서, 동시에 두 곳에서 건드려도 한쪽만 이기게 해요.

export type PostStatus = "draft" | "processing" | "scheduled" | "published" | "failed";
export type SendStatus = "pending" | "sending" | "sent" | "failed";
export type LogEntry = { step: string; ok: boolean; detail?: string; at: string };

export type Post = {
  id: string;
  created_at: string;
  updated_at: string;
  source: "manual" | "auto";
  input_mode: "seed" | "raw";
  status: PostStatus;
  topic: string | null;
  story: string | null;
  body: string | null;
  title: string | null;
  meta_description: string | null;
  key_points: string[];
  summary: string | null;
  cover: Cover | null;
  sources: Source[];
  videos: VideoRef[];
  publish_date: string | null;
  is_scheduled: boolean;
  send_status: SendStatus;
  sent_at: string | null;
  sent_count: number | null;
  attempts: number;
  pipeline_log: LogEntry[];
};

export type PostInput = Partial<Pick<Post,
  "input_mode" | "status" | "topic" | "story" | "body" | "title" | "meta_description" | "key_points" | "summary" | "cover" | "sources" | "videos" |
  "publish_date" | "is_scheduled" | "send_status" | "sent_at" | "sent_count" | "attempts" | "pipeline_log">>;

/** AI 작성·검수(processing)나 발송(sending)이 이 시간보다 오래 멈춰 있으면 죽은 것으로 봐요. */
export const STALE_MINUTES = 15;
const staleBefore = () => new Date(Date.now() - STALE_MINUTES * 60 * 1000).toISOString();
export const isStale = (p: Pick<Post, "updated_at">) => p.updated_at < staleBefore();

const POSTS = "letter_posts";

export class DbError extends Error {
  constructor(message: string, public code?: string) { super(message); }
}

function fail(what: string, error: { message: string; code?: string } | null): never {
  throw new DbError(`${what}: ${error?.message ?? "알 수 없는 오류"}`, error?.code);
}

const now = () => new Date().toISOString();

export async function getPost(id: string): Promise<Post | null> {
  const { data, error } = await supabaseAdmin().from(POSTS).select("*").eq("id", id).maybeSingle();
  if (error) fail("글을 불러오지 못했어요", error);
  return data as Post | null;
}

export async function listPosts(limit = 100): Promise<Post[]> {
  const { data, error } = await supabaseAdmin().from(POSTS).select("*").order("created_at", { ascending: false }).limit(limit);
  if (error) fail("글 목록을 불러오지 못했어요", error);
  return (data ?? []) as Post[];
}

export async function listPublished(limit = 60): Promise<Post[]> {
  const { data, error } = await supabaseAdmin().from(POSTS).select("*")
    .eq("status", "published").order("publish_date", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
  if (error) fail("발행된 글을 불러오지 못했어요", error);
  return (data ?? []) as Post[];
}

export async function getPublished(id: string): Promise<Post | null> {
  const { data, error } = await supabaseAdmin().from(POSTS).select("*").eq("id", id).eq("status", "published").maybeSingle();
  if (error) fail("글을 불러오지 못했어요", error);
  return data as Post | null;
}

export async function recentTitles(limit = 30): Promise<string[]> {
  const { data } = await supabaseAdmin().from(POSTS).select("title, topic")
    .in("status", ["scheduled", "published"]).order("created_at", { ascending: false }).limit(limit);
  return (data ?? []).map((r) => r.title || r.topic).filter(Boolean) as string[];
}

export async function createPost(source: "manual" | "auto", input: PostInput): Promise<Post> {
  const { data, error } = await supabaseAdmin().from(POSTS).insert({ source, ...input }).select("*").single();
  if (error) fail("글을 저장하지 못했어요", error);
  return data as Post;
}

/**
 * 조건부 저장. `only`에 적은 상태일 때만 바꿔요. 바뀐 글이 없으면 null.
 * 예: updatePostIf(id, { status: ["processing"] }, {...}) → 작성 중일 때만 저장.
 */
export async function updatePostIf(
  id: string,
  only: { status?: PostStatus[]; sendStatus?: SendStatus; notSendStatus?: SendStatus; updatedBefore?: string; updatedAt?: string },
  input: PostInput,
): Promise<Post | null> {
  let q = supabaseAdmin().from(POSTS).update({ ...input, updated_at: now() }).eq("id", id);
  if (only.status) q = q.in("status", only.status);
  if (only.sendStatus) q = q.eq("send_status", only.sendStatus);
  if (only.notSendStatus) q = q.neq("send_status", only.notSendStatus);
  if (only.updatedBefore) q = q.lt("updated_at", only.updatedBefore);
  if (only.updatedAt) q = q.eq("updated_at", only.updatedAt);
  const { data, error } = await q.select("*");
  if (error) fail("글을 저장하지 못했어요", error);
  return ((data ?? [])[0] as Post | undefined) ?? null;
}

export async function updatePost(id: string, input: PostInput): Promise<Post> {
  const post = await updatePostIf(id, {}, input);
  if (!post) throw new DbError("글이 없어요.");
  return post;
}

/** 수동 글을 'AI 작성·검수 중'으로 잡아요. 임시저장·중단 상태이거나, 작성 중인 채로 오래 멈춘 글만 잡혀요. */
export async function claimForProcessing(id: string): Promise<Post | null> {
  return (await updatePostIf(id, { status: ["draft", "failed"] }, { status: "processing" }))
    ?? (await updatePostIf(id, { status: ["processing"], updatedBefore: staleBefore() }, { status: "processing" }));
}

export async function deletePostIf(id: string, status: PostStatus[]): Promise<boolean> {
  const { data, error } = await supabaseAdmin().from(POSTS).delete().eq("id", id).in("status", status).neq("send_status", "sending").select("id");
  if (error) fail("글을 지우지 못했어요", error);
  return (data ?? []).length > 0;
}

export async function getAutoPost(date: string): Promise<Post | null> {
  const { data, error } = await supabaseAdmin().from(POSTS).select("*").eq("source", "auto").eq("publish_date", date).maybeSingle();
  if (error) fail("자동 글을 확인하지 못했어요", error);
  return data as Post | null;
}

/** 발송 중(sending)인 채로 오래 멈춘 글을 '발송 실패'로 돌려요. 메일이 일부 나갔을 수 있으니 자동으로 다시 보내지 않아요. */
export async function releaseStaleSending(): Promise<Post[]> {
  const { data, error } = await supabaseAdmin().from(POSTS)
    .update({ send_status: "failed", updated_at: now() })
    .eq("send_status", "sending").lt("updated_at", staleBefore()).select("*");
  if (error) fail("멈춘 발송을 정리하지 못했어요", error);
  return (data ?? []) as Post[];
}

/** AI 작성·검수(processing) 중에 멈춘 글(시간 초과 등)을 '중단됨'으로 돌려요. 그래야 고치거나 다시 예약할 수 있어요. */
export async function releaseStaleProcessing(): Promise<Post[]> {
  const { data, error } = await supabaseAdmin().from(POSTS)
    .update({ status: "failed", is_scheduled: false, updated_at: now() })
    .eq("status", "processing").lt("updated_at", staleBefore()).select("*");
  if (error) fail("멈춘 작성을 정리하지 못했어요", error);
  return (data ?? []) as Post[];
}

/** 오늘(또는 지난) 발송할 예약 글을 'sending'으로 잡아요. 동시에 두 번 돌아도 한쪽만 가져가요. */
export async function claimDueForSending(today: string): Promise<Post[]> {
  const { data, error } = await supabaseAdmin().from(POSTS)
    .update({ send_status: "sending", updated_at: now() })
    .eq("status", "scheduled").eq("send_status", "pending").lte("publish_date", today)
    .select("*");
  if (error) fail("발송할 글을 찾지 못했어요", error);
  // 자동 글이 먼저, 그다음 수동 예약 글
  return ((data ?? []) as Post[]).sort((a, b) => (a.source === b.source ? 0 : a.source === "auto" ? -1 : 1));
}

// ── 구독자 ──

export type Subscriber = { id: string; email: string; unsubscribed_token: string };

/** 구독 중인 사람 전부. id 순서로 끊어 읽어서, 읽는 중에 누가 해지해도 건너뛰거나 두 번 읽지 않아요. */
export async function activeSubscribers(): Promise<Subscriber[]> {
  const out: Subscriber[] = [];
  let after = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    const { data, error } = await supabaseAdmin().from("subscribers")
      .select("id, email, unsubscribed_token").eq("is_subscribed", true).gt("id", after).order("id").limit(1000);
    if (error) fail("구독자를 불러오지 못했어요", error);
    const rows = (data ?? []) as Subscriber[];
    out.push(...rows);
    if (rows.length < 1000) return out;
    after = rows[rows.length - 1].id;
  }
}

/**
 * 구독 신청. 수신 동의를 받고 바로 구독돼요 (확인 메일 없음).
 * 이미 구독 중이면 그대로 두고, 해지했던 사람이면 다시 켜요. 구독일은 이번에 동의한 시각이에요.
 */
export async function subscribe(email: string): Promise<void> {
  const sb = supabaseAdmin();
  const { data: existing, error } = await sb.from("subscribers").select("is_subscribed").eq("email", email).maybeSingle();
  if (error) fail("구독하지 못했어요", error);
  if (existing?.is_subscribed) return;
  if (existing) {
    const { error: e2 } = await sb.from("subscribers")
      .update({ is_subscribed: true, subscribed_at: now(), requested_at: now(), unsubscribed_at: null }).eq("email", email);
    if (e2) fail("구독하지 못했어요", e2);
    return;
  }
  const { error: e3 } = await sb.from("subscribers").insert({ email, is_subscribed: true, subscribed_at: now() });
  if (e3?.code === "23505") return; // 같은 주소가 동시에 들어온 경우: 이미 구독됨
  if (e3) fail("구독하지 못했어요", e3);
}

export async function findByToken(token: string): Promise<{ email: string; is_subscribed: boolean } | null> {
  const { data } = await supabaseAdmin().from("subscribers").select("email, is_subscribed").eq("unsubscribed_token", token).maybeSingle();
  return data;
}

export async function unsubscribe(token: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin().from("subscribers")
    .update({ is_subscribed: false, unsubscribed_at: now() })
    .eq("unsubscribed_token", token).select("id");
  if (error) fail("구독을 해지하지 못했어요", error);
  return (data ?? []).length > 0;
}

// ── 홈 베이커리 숫자 (공개) ─────────────────────────────────
export type PublicStats = { visitorsToday: number; subscribers: number };

/** 홈 상단 숫자: 오늘(한국 시간) 뉴스레터 화면 순방문자 수, 구독 중인 사람 수. 실패하면 null이라 숫자를 숨겨요. */
export async function publicStats(today: string): Promise<PublicStats | null> {
  const sb = supabaseAdmin();
  const [subs, views] = await Promise.all([
    sb.from("subscribers").select("id", { count: "exact", head: true }).eq("is_subscribed", true),
    sb.from("letter_page_views").select("visitor_id").gte("created_at", `${today}T00:00:00+09:00`).limit(20000),
  ]);
  if (subs.error || views.error) {
    console.error("[letter] stats", subs.error?.message ?? views.error?.message);
    return null;
  }
  const visitors = new Set((views.data ?? []).map((v: { visitor_id: string }) => v.visitor_id));
  return { visitorsToday: visitors.size, subscribers: subs.count ?? 0 };
}

// ── 댓글 ───────────────────────────────────────────────────
const COMMENTS = "letter_comments";
export type Comment = { id: string; post_id: string; nickname: string; body: string; hidden: boolean; created_at: string; updated_at?: string | null };
export type PublicComment = Pick<Comment, "id" | "nickname" | "body" | "created_at" | "updated_at">;

/** 작성자 열쇠의 해시 (DB에는 열쇠 자체를 저장하지 않아요). */
async function hashToken(token: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** 글에 달린 보이는 댓글 (오래된 순). */
export async function listComments(postId: string): Promise<PublicComment[]> {
  const { data, error } = await supabaseAdmin().from(COMMENTS).select("id, nickname, body, created_at, updated_at")
    .eq("post_id", postId).eq("hidden", false).order("created_at").limit(300);
  if (error) fail("댓글을 불러오지 못했어요", error);
  return data ?? [];
}

/** 댓글을 남기고, 작성자 열쇠(token)를 돌려줘요. 열쇠는 그 브라우저에만 저장돼요. */
export async function addComment(postId: string, nickname: string, body: string): Promise<{ comment: PublicComment; token: string }> {
  const token = `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
  const { data, error } = await supabaseAdmin().from(COMMENTS).insert({ post_id: postId, nickname, body, edit_token_hash: await hashToken(token) })
    .select("id, nickname, body, created_at, updated_at").single();
  if (error) fail("댓글을 남기지 못했어요", error);
  return { comment: data, token };
}

/** 작성자 열쇠가 맞을 때만 고쳐요. 맞지 않으면 null. */
export async function editOwnComment(id: string, token: string, body: string): Promise<PublicComment | null> {
  const { data, error } = await supabaseAdmin().from(COMMENTS).update({ body, updated_at: new Date().toISOString() })
    .eq("id", id).eq("edit_token_hash", await hashToken(token)).select("id, nickname, body, created_at, updated_at").maybeSingle();
  if (error) fail("댓글을 고치지 못했어요", error);
  return data;
}

/** 작성자 열쇠가 맞을 때만 지워요. */
export async function deleteOwnComment(id: string, token: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin().from(COMMENTS).delete()
    .eq("id", id).eq("edit_token_hash", await hashToken(token)).select("id");
  if (error) fail("댓글을 지우지 못했어요", error);
  return (data ?? []).length > 0;
}

/** 관리자: 최근 댓글 (숨긴 것 포함) + 글 제목. */
export async function recentComments(limit = 50): Promise<(Comment & { post_title: string | null })[]> {
  const { data, error } = await supabaseAdmin().from(COMMENTS)
    .select("id, post_id, nickname, body, hidden, created_at, letter_posts(title)")
    .order("created_at", { ascending: false }).limit(limit);
  if (error) fail("댓글을 불러오지 못했어요", error);
  return (data ?? []).map((c) => {
    const rel = c.letter_posts as unknown as { title: string | null } | { title: string | null }[] | null;
    const title = Array.isArray(rel) ? rel[0]?.title ?? null : rel?.title ?? null;
    return { id: c.id, post_id: c.post_id, nickname: c.nickname, body: c.body, hidden: c.hidden, created_at: c.created_at, post_title: title };
  });
}

export async function deleteComment(id: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin().from(COMMENTS).delete().eq("id", id).select("id");
  if (error) fail("댓글을 지우지 못했어요", error);
  return (data ?? []).length > 0;
}

// ── 메일 성과 · 다시 온 사람 · 조회수 ─────────────────────────
const EVENTS = "letter_email_events";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string | null | undefined): s is string => !!s && UUID_RE.test(s);
export type EmailEventKind = "sent" | "open" | "click";

/** 메일 기록 남기기. 실패해도 발송·열람에는 영향 없어요. */
export async function recordEmailEvents(rows: { post_id: string; subscriber_id: string | null; kind: EmailEventKind }[]): Promise<void> {
  if (!rows.length) return;
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabaseAdmin().from(EVENTS).insert(rows.slice(i, i + 500));
    if (error) console.error("[letter] 메일 기록 실패:", error.message);
  }
}

export type PostEmailStat = { post_id: string; sent: number; opened: number; clicked: number };
export type EmailStats = { posts: PostEmailStat[]; repeatOpeners: number; openers: number };

/** 글별로 보낸 사람·열어본 사람·누른 사람(중복 없이)과, 두 편 이상 열어본 구독자 수. */
export async function emailStats(): Promise<EmailStats> {
  const { data, error } = await supabaseAdmin().from(EVENTS).select("post_id, subscriber_id, kind").limit(100000);
  if (error) fail("메일 기록을 불러오지 못했어요", error);
  const per = new Map<string, { sent: Set<string>; open: Set<string>; click: Set<string> }>();
  const openedPosts = new Map<string, Set<string>>();
  for (const r of (data ?? []) as { post_id: string; subscriber_id: string | null; kind: EmailEventKind }[]) {
    const who = r.subscriber_id ?? "?";
    const cur = per.get(r.post_id) ?? { sent: new Set(), open: new Set(), click: new Set() };
    cur[r.kind].add(who);
    per.set(r.post_id, cur);
    if (r.kind === "open" && r.subscriber_id) {
      const s = openedPosts.get(r.subscriber_id) ?? new Set<string>();
      s.add(r.post_id); openedPosts.set(r.subscriber_id, s);
    }
  }
  return {
    posts: [...per.entries()].map(([post_id, v]) => ({ post_id, sent: v.sent.size, opened: v.open.size, clicked: v.click.size })),
    openers: openedPosts.size,
    repeatOpeners: [...openedPosts.values()].filter((s) => s.size >= 2).length,
  };
}

/** 글 조회수. 브라우저에서 실제로 연 것만 세요 (AI·봇은 조회 기록을 안 남겨요). */
export async function postViewCount(postId: string): Promise<number | null> {
  const { count, error } = await supabaseAdmin().from("page_views").select("id", { count: "exact", head: true }).eq("path", `/letter/${postId}`);
  if (error) { console.error("[letter] 조회수 실패:", error.message); return null; }
  return count ?? 0;
}

/** 최근 N일 뉴스레터 방문자 중 서로 다른 날 2번 이상 온 사람(다시 온 사람). */
export async function returningVisitors(days = 30): Promise<{ visitors: number; returning: number } | null> {
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const { data, error } = await supabaseAdmin().from("letter_page_views").select("visitor_id, created_at").gte("created_at", since).limit(100000);
  if (error) { console.error("[letter] 방문 기록 실패:", error.message); return null; }
  const daysBy = new Map<string, Set<string>>();
  for (const r of (data ?? []) as { visitor_id: string; created_at: string }[]) {
    const d = new Date(r.created_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });
    const s = daysBy.get(r.visitor_id) ?? new Set<string>(); s.add(d); daysBy.set(r.visitor_id, s);
  }
  return { visitors: daysBy.size, returning: [...daysBy.values()].filter((s) => s.size >= 2).length };
}

// ── 반응(좋아요·아쉬워요) · 공유 ───────────────────────────
export type ReactionKind = "like" | "meh";
export type ReactionCounts = { like: number; meh: number; mine: ReactionKind | null };

export async function reactionCounts(postId: string, visitorId: string | null): Promise<ReactionCounts> {
  const { data, error } = await supabaseAdmin().from("letter_reactions").select("kind, visitor_id").eq("post_id", postId).limit(100000);
  if (error) fail("반응을 불러오지 못했어요", error);
  const rows = (data ?? []) as { kind: ReactionKind; visitor_id: string }[];
  return {
    like: rows.filter((r) => r.kind === "like").length,
    meh: rows.filter((r) => r.kind === "meh").length,
    mine: rows.find((r) => r.visitor_id === visitorId)?.kind ?? null,
  };
}

/** 반응 남기기·바꾸기(kind) 또는 취소(null). */
export async function setReaction(postId: string, visitorId: string, kind: ReactionKind | null): Promise<void> {
  const sb = supabaseAdmin().from("letter_reactions");
  const { error } = kind
    ? await sb.upsert({ post_id: postId, visitor_id: visitorId, kind, created_at: new Date().toISOString() }, { onConflict: "post_id,visitor_id" })
    : await sb.delete().eq("post_id", postId).eq("visitor_id", visitorId);
  if (error) fail("반응을 저장하지 못했어요", error);
}

export async function recordShare(row: { post_id: string; kind: "share" | "visit"; channel: string | null; visitor_id: string | null }): Promise<void> {
  const { error } = await supabaseAdmin().from("letter_share_events").insert(row);
  if (error) console.error("[letter] 공유 기록 실패:", error.message);
}

export type EngagementStat = { post_id: string; like: number; meh: number; shares: number; shareVisits: number; channels: Record<string, number> };

/** 관리자: 글별 좋아요·아쉬워요·공유 누름·공유로 들어온 방문(채널별). */
export async function engagementStats(): Promise<EngagementStat[]> {
  const [r, s] = await Promise.all([
    supabaseAdmin().from("letter_reactions").select("post_id, kind").limit(100000),
    supabaseAdmin().from("letter_share_events").select("post_id, kind, channel").limit(100000),
  ]);
  if (r.error) fail("반응을 불러오지 못했어요", r.error);
  if (s.error) fail("공유 기록을 불러오지 못했어요", s.error);
  const per = new Map<string, EngagementStat>();
  const get = (id: string) => per.get(id) ?? (per.set(id, { post_id: id, like: 0, meh: 0, shares: 0, shareVisits: 0, channels: {} }), per.get(id)!);
  for (const x of (r.data ?? []) as { post_id: string; kind: ReactionKind }[]) get(x.post_id)[x.kind]++;
  for (const x of (s.data ?? []) as { post_id: string; kind: "share" | "visit"; channel: string | null }[]) {
    const g = get(x.post_id);
    if (x.kind === "share") g.shares++;
    else { g.shareVisits++; const c = x.channel ?? "기타"; g.channels[c] = (g.channels[c] ?? 0) + 1; }
  }
  return [...per.values()];
}

/** 최근 N일 유입 경로별 방문자(중복 없이)와 들어온 횟수. 뉴스레터 화면만 (UX 진단 제외). */
export async function trafficSources(days = 30): Promise<{ source: string; visitors: number; visits: number }[] | null> {
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const { data, error } = await supabaseAdmin().from("page_views").select("source, visitor_id, path")
    .not("source", "is", null).gte("created_at", since).limit(100000);
  if (error) { console.error("[letter] 유입 경로 실패:", error.message); return null; }
  const per = new Map<string, { v: Set<string>; n: number }>();
  for (const r of (data ?? []) as { source: string; visitor_id: string; path: string }[]) {
    if (r.path.startsWith("/ux") || r.path.startsWith("/r/")) continue;
    const cur = per.get(r.source) ?? { v: new Set<string>(), n: 0 };
    cur.v.add(r.visitor_id); cur.n++; per.set(r.source, cur);
  }
  return [...per.entries()].map(([source, x]) => ({ source, visitors: x.v.size, visits: x.n })).sort((a, b) => b.visitors - a.visitors);
}
