import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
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
  summary: string | null;
  cover: Cover | null;
  publish_date: string | null;
  is_scheduled: boolean;
  send_status: SendStatus;
  sent_at: string | null;
  sent_count: number | null;
  attempts: number;
  pipeline_log: LogEntry[];
};

export type PostInput = Partial<Pick<Post,
  "input_mode" | "status" | "topic" | "story" | "body" | "title" | "meta_description" | "summary" | "cover" |
  "publish_date" | "is_scheduled" | "send_status" | "sent_at" | "sent_count" | "attempts" | "pipeline_log">>;

/** AI 작성·검수(processing)나 발송(sending)이 이 시간보다 오래 멈춰 있으면 죽은 것으로 봐요. */
export const STALE_MINUTES = 15;
const staleBefore = () => new Date(Date.now() - STALE_MINUTES * 60 * 1000).toISOString();
export const isStale = (p: Pick<Post, "updated_at">) => p.updated_at < staleBefore();

const POSTS = "wellness_posts";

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
 * 구독 신청. 바로 구독되지 않고, 확인 메일에서 버튼을 눌러야 구독돼요 (이중 확인).
 * 남의 주소를 넣어도 그 사람이 누르지 않으면 레터가 가지 않아요.
 * 확인 메일을 보내야 하면 token을, 이미 구독 중이면 null을 돌려줘요.
 */
export async function requestSubscription(email: string): Promise<{ token: string } | null> {
  const sb = supabaseAdmin();
  const { data: existing, error } = await sb.from("subscribers")
    .select("is_subscribed").eq("email", email).maybeSingle();
  if (error) fail("구독하지 못했어요", error);
  if (existing?.is_subscribed) return null;
  // 확인 토큰은 신청할 때마다 새로 만들어요. 예전 메일 속 링크로는 확인되지 않게요.
  const token = crypto.randomUUID();
  if (existing) {
    const { error: e2 } = await sb.from("subscribers").update({ requested_at: now(), confirm_token: token }).eq("email", email);
    if (e2) fail("구독하지 못했어요", e2);
    return { token };
  }
  const { error: e3 } = await sb.from("subscribers").insert({ email, confirm_token: token });
  if (e3?.code === "23505") return requestSubscription(email); // 같은 주소가 동시에 들어온 경우
  if (e3) fail("구독하지 못했어요", e3);
  return { token };
}

/** 확인 메일의 버튼. 구독을 켜고 구독일(수신 동의 시각)을 남겨요. 확인 토큰은 한 번 쓰면 지워요. */
export async function confirmSubscription(token: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin().from("subscribers")
    .update({ is_subscribed: true, subscribed_at: now(), unsubscribed_at: null, confirm_token: null })
    .eq("confirm_token", token).select("id");
  if (error) fail("구독을 확인하지 못했어요", error);
  return (data ?? []).length > 0;
}

export async function findByConfirmToken(token: string): Promise<{ email: string } | null> {
  const { data } = await supabaseAdmin().from("subscribers").select("email").eq("confirm_token", token).maybeSingle();
  return data;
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
