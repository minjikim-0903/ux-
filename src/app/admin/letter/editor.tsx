"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Post } from "@/lib/letter/repo";
import { bodyToHtml, cleanSources, sourcesToText } from "@/lib/letter/body";
import { STATUS_TEXT } from "@/lib/letter/labels";
import type { VideoRef } from "@/lib/letter/body";
import { VideoPicker } from "./video-picker";

type Mode = "seed" | "raw";

function tomorrowKst(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return d.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
}

export function Editor({ post }: { post: Post | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(post?.input_mode ?? "seed");
  const [topic, setTopic] = useState(post?.topic ?? "");
  const [story, setStory] = useState(post?.story ?? "");
  const [title, setTitle] = useState(post?.input_mode === "raw" ? post?.title ?? "" : "");
  const [body, setBody] = useState(post?.input_mode === "raw" ? post?.body ?? "" : "");
  const [sources, setSources] = useState(sourcesToText(post?.sources));
  const [videos, setVideos] = useState<VideoRef[]>(post?.videos ?? []);
  const [date, setDate] = useState(post?.publish_date ?? tomorrowKst());
  const [busy, setBusy] = useState<null | "save" | "schedule" | "cancel" | "delete" | "requeue">(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const locked = post?.status === "scheduled" || post?.status === "published" || post?.status === "processing" || post?.source === "auto";
  const fields = () => ({ input_mode: mode, topic, story, title, body, sources, videos: mode === "seed" ? videos : [], publish_date: date || null });

  async function call(url: string, method: string, payload?: unknown) {
    const res = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? "요청에 실패했어요.");
    return data as { post?: Post };
  }

  /** 임시저장. 새 글이면 만들고 id를 돌려줘요. */
  async function save(): Promise<string> {
    if (post) {
      await call(`/api/admin/letter/posts/${post.id}`, "PUT", fields());
      return post.id;
    }
    const { post: created } = await call("/api/admin/letter/posts", "POST", fields());
    return created!.id;
  }

  async function onSave() {
    setBusy("save"); setMessage(null);
    try {
      const id = await save();
      setMessage({ kind: "ok", text: "임시저장했어요." });
      if (!post) router.replace(`/admin/letter/${id}`);
      else router.refresh();
    } catch (e) {
      setMessage({ kind: "error", text: (e as Error).message });
    } finally { setBusy(null); }
  }

  async function onSchedule() {
    if (mode === "seed" && !topic.trim() && !videos.length) { setMessage({ kind: "error", text: "주제나 참고 영상을 넣어주세요." }); return; }
    if (mode === "raw" && !body.trim()) { setMessage({ kind: "error", text: "본문을 넣어주세요." }); return; }
    if (!date) { setMessage({ kind: "error", text: "발행일을 골라주세요." }); return; }
    setBusy("schedule"); setMessage(null);
    let id: string | null = post?.id ?? null;
    try {
      id = await save();
      await call(`/api/admin/letter/posts/${id}/schedule`, "POST", { publish_date: date });
      setMessage({ kind: "ok", text: "예약했어요. 발행일 아침 9시에 구독자에게 보내요." });
    } catch (e) {
      setMessage({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(null);
      if (id && !post) router.replace(`/admin/letter/${id}`);
      else router.refresh();
    }
  }

  async function onCancel() {
    if (!post) return;
    setBusy("cancel"); setMessage(null);
    try {
      await call(`/api/admin/letter/posts/${post.id}`, "PUT", fields());
      setMessage({ kind: "ok", text: "예약을 취소했어요. 고친 뒤 다시 예약하면 검수부터 다시 해요." });
      router.refresh();
    } catch (e) {
      setMessage({ kind: "error", text: (e as Error).message });
    } finally { setBusy(null); }
  }

  async function onRequeue() {
    if (!post) return;
    setBusy("requeue"); setMessage(null);
    try {
      await call(`/api/admin/letter/posts/${post.id}`, "PATCH", { action: "requeue" });
      setMessage({ kind: "ok", text: "발송 대기로 돌렸어요. 다음 아침 9시에 보내요." });
      router.refresh();
    } catch (e) {
      setMessage({ kind: "error", text: (e as Error).message });
    } finally { setBusy(null); }
  }

  async function onDelete() {
    if (!post || !confirm("이 글을 지울까요? 되돌릴 수 없어요.")) return;
    setBusy("delete"); setMessage(null);
    try {
      await call(`/api/admin/letter/posts/${post.id}`, "DELETE");
      router.replace("/admin/letter");
      router.refresh();
    } catch (e) {
      setMessage({ kind: "error", text: (e as Error).message });
      setBusy(null);
    }
  }

  return (
    <div className="wl-editor">
      {post && (
        <p className="wl-editor-status">
          <span className={`wl-badge ${post.status}`}>{STATUS_TEXT[post.status]}</span>
          {post.source === "auto" ? " 자동 글" : " 수동 글"}
          {post.status === "scheduled" && post.send_status === "pending" && post.publish_date && ` · ${post.publish_date} 아침 9시 발송 예정`}
          {post.status === "scheduled" && post.send_status === "failed" && " · 발송 실패. 원인을 고친 뒤 발송 대기로 되돌려주세요"}
          {post.status === "processing" && " · AI가 쓰고 검수하는 중이에요. 잠시 후 새로고침해주세요 (15분 넘게 멈추면 자동으로 중단됨이 돼요)"}
        </p>
      )}

      {!locked && (
        <>
          <fieldset className="wl-mode">
            <legend className="label">어떻게 쓸까요</legend>
            <label><input type="radio" name="mode" checked={mode === "seed"} onChange={() => setMode("seed")} /> 영상·주제와 내 인사이트를 주면 AI가 써요</label>
            <label><input type="radio" name="mode" checked={mode === "raw"} onChange={() => setMode("raw")} /> 다 쓴 본문을 그대로 넣어요 (검수 건너뜀)</label>
          </fieldset>

          {mode === "seed" ? (
            <>
              <VideoPicker videos={videos} onChange={setVideos} />
              <label className="wl-field">
                <span className="label">주제{videos.length ? " (선택 · 비우면 영상 제목)" : ""}</span>
                <input value={topic} maxLength={200} onChange={(e) => setTopic(e.target.value)} placeholder="예: 겨울철 건조한 피부, 세안 습관부터 바꾸기" />
              </label>
              <label className="wl-field">
                <span className="label">내 인사이트</span>
                <textarea rows={6} value={story} maxLength={5000} onChange={(e) => setStory(e.target.value)}
                  placeholder="내 경험, 내 생각, 영상에 덧붙이고 싶은 관점을 자유롭게 적어요. AI가 이걸 글의 중심에 둬요." />
              </label>
            </>
          ) : (
            <>
              <label className="wl-field">
                <span className="label">제목 (선택 · 비우면 AI가 지어요)</span>
                <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <label className="wl-field">
                <span className="label">본문</span>
                <textarea rows={16} value={body} maxLength={30000} onChange={(e) => setBody(e.target.value)}
                  placeholder={"소제목은 ## 로, 목록은 - 로 시작해요.\n\n## 오늘 해볼 것\n- 이번 주에 한 일 3줄 적기"} />
              </label>
            </>
          )}

          <label className="wl-field">
            <span className="label">출처 (선택 · 한 줄에 하나)</span>
            <textarea rows={3} value={sources} maxLength={5000} onChange={(e) => setSources(e.target.value)}
              placeholder={"제목 | https://주소\n자외선 차단제 바르는 양 | https://..."} />
            <span className="wl-hint">글 아래 출처 목록으로 붙어요. {mode === "seed" ? "AI는 여기 있는 출처 안에서만 숫자나 연구를 인용해요." : "주소만 적으면 사이트 이름이 제목이 돼요."}</span>
          </label>

          <label className="wl-field short">
            <span className="label">발행일 (그날 아침 9시 발송)</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </>
      )}

      {message && <p className={message.kind === "error" ? "error" : "wl-ok"} role={message.kind === "error" ? "alert" : "status"}>{message.text}</p>}
      {busy === "schedule" && <p className="wl-lede">{mode === "raw" ? "제목·요약을 만드는 중이에요…" : "AI가 쓰고 검수하는 중이에요. 1~3분 걸릴 수 있어요…"}</p>}

      <div className="wl-actions">
        {!locked && (
          <>
            <button type="button" className="btn" onClick={onSave} disabled={!!busy}>{busy === "save" ? "저장 중…" : "임시저장"}</button>
            <button type="button" className="btn primary" onClick={onSchedule} disabled={!!busy}>{busy === "schedule" ? "예약 중…" : "검수하고 예약하기"}</button>
          </>
        )}
        {post?.status === "scheduled" && post.send_status === "failed" && (
          <button type="button" className="btn primary" onClick={onRequeue} disabled={!!busy}>{busy === "requeue" ? "되돌리는 중…" : "발송 대기로 되돌리기"}</button>
        )}
        {post?.status === "scheduled" && post.source === "manual" && post.send_status !== "sending" && (
          <button type="button" className="btn" onClick={onCancel} disabled={!!busy}>{busy === "cancel" ? "취소 중…" : "예약 취소하고 고치기"}</button>
        )}
        {post && post.status !== "published" && post.status !== "processing" && (
          <button type="button" className="btn ghost" onClick={onDelete} disabled={!!busy}>삭제</button>
        )}
      </div>

      {post && (post.title || post.body) && (post.status !== "draft") && (
        <section className="wl-preview">
          <h2 className="label">발행될 내용</h2>
          <h3>{post.title}</h3>
          {post.summary && <p className="wl-summary">{post.summary}</p>}
          {post.key_points?.length > 0 && (
            <ul className="wl-meta">{post.key_points.map((k, i) => <li key={i}>한눈에 요약: {k}</li>)}</ul>
          )}
          {post.meta_description && <p className="wl-meta">메타 설명: {post.meta_description}</p>}
          <div className="wl-body" dangerouslySetInnerHTML={{ __html: bodyToHtml(post.body ?? "") }} />
          {cleanSources(post.sources).length > 0 && (
            <div className="wl-sources">
              <p className="label">출처</p>
              <ol>{cleanSources(post.sources).map((s, i) => <li key={i}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>)}</ol>
            </div>
          )}
        </section>
      )}

      {post && post.pipeline_log.length > 0 && (
        <section className="wl-log">
          <h2 className="label">단계별 기록 (검수 {post.attempts}회)</h2>
          <ol>
            {post.pipeline_log.map((l, i) => (
              <li key={i} className={l.ok ? "ok" : "bad"}>
                <strong>{l.ok ? "✓" : "✕"} {l.step}</strong>{l.detail && <span> — {l.detail}</span>}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
