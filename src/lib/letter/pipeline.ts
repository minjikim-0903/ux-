import "server-only";
import { ask } from "./ai";
import { canStillSend, formatIssueDate } from "./dates";
import { notifySlack } from "./notify";
import {
  DbError, claimForProcessing, createPost, getAutoPost, isStale, recentTitles, updatePostIf, type LogEntry, type Post,
} from "./repo";
import type { Source, VideoRef } from "./body";
import { DraftSchema, FinishSchema, ReviewSchema, TopicSchema, cleanKeyPoints, safeCover, type Finish } from "./schema";
import { BRAND } from "./brand";

// 공통 발행 파이프라인. 수동(어드민)과 자동(크론)이 모두 이 함수 하나를 써요.
//
//   1. 주제 선택      자동만. 수동은 어드민에서 넣은 주제를 써요
//   2. 본문 작성      원문(raw)은 건너뜀
//   3. 검수           원문은 건너뜀. 반려되면 반려 분석 → 다시 쓰기, 최대 3회 재시도 → 그래도 안 되면 중단
//   4~7. 제목 · 표지 · 메타 설명 · 요약
//   8. 저장 (예약)    publish_date 아침 9시 발송 대기
//   9. 알림           결과를 슬랙으로
//
// 실제 메일 발송은 9시 크론(send.ts)이 따로 해요.

export const MAX_RETRIES = 3;

export type PipelineResult =
  | { ok: true; post: Post }
  | { ok: false; step: string; error: string; post: Post | null };

/** 참고 영상은 출처 목록에도 자동으로 붙여요 (같은 주소는 한 번만). */
function withVideoSources(sources: Source[], videos: VideoRef[]): Source[] {
  const seen = new Set(sources.map((x) => x.url));
  const fromVideos = videos
    .filter((v) => !seen.has(v.url))
    .map((v) => ({ title: `${v.title || "유튜브 영상"}${v.channel ? ` (${v.channel}, 유튜브)` : " (유튜브)"}`, url: v.url }));
  return [...sources, ...fromVideos];
}

class StepError extends Error {
  constructor(public step: string, message: string) { super(message); }
}

const LABEL = {
  selectTopic: "주제 선택",
  writeDraft: "본문 작성",
  validateDraft: "검수",
  reviseDraft: "반려 분석·다시 쓰기",
  finish: "제목·표지·메타·요약",
  save: "저장",
} as const;

/**
 * 수동 글: 어드민에서 만든 글(id)을 발행일에 맞춰 예약해요.
 * 먼저 글을 'AI 작성·검수 중'으로 잡아서, 두 번 눌러도 한 번만 돌고 그동안은 고치거나 지울 수 없게 해요.
 */
export async function publishManual(postId: string, publishDate: string): Promise<PipelineResult | { ok: false; busy: true }> {
  const post = await claimForProcessing(postId);
  if (!post) return { ok: false, busy: true };
  return runPublishPipeline(post, publishDate);
}

/** 자동 글: 오늘 아침 자동 글 한 편. 이미 예약·발행됐거나 지금 만드는 중이면 아무것도 하지 않아요. */
export async function publishAuto(publishDate: string): Promise<PipelineResult | { ok: true; skipped: string }> {
  const existing = await getAutoPost(publishDate);
  let post: Post | null;
  if (existing) {
    if (existing.status === "scheduled" || existing.status === "published") return { ok: true, skipped: "오늘 자동 글이 이미 있어요." };
    if (existing.status === "processing" && !isStale(existing)) return { ok: true, skipped: "지금 만드는 중이에요." };
    // 중단됐거나 도중에 멈춘 글이면 같은 자리에서 다시 만들어요.
    // 읽은 뒤로 안 바뀐 경우에만 잡아요 (updated_at이 그대로인지 확인).
    post = await updatePostIf(existing.id, { status: [existing.status], updatedAt: existing.updated_at },
      { status: "processing", pipeline_log: [] });
    if (!post) return { ok: true, skipped: "다른 실행이 먼저 잡았어요." };
  } else {
    try {
      // 먼저 자리를 잡아요. 크론이 겹쳐 돌면 하루 한 편 제한(unique)에 걸려서 두 번째는 여기서 멈춰요.
      post = await createPost("auto", { input_mode: "seed", status: "processing", publish_date: publishDate });
    } catch (e) {
      if (e instanceof DbError && e.code === "23505") return { ok: true, skipped: "다른 실행이 먼저 만들고 있어요." };
      await notifySlack(`❌ [${BRAND} 자동] 글을 시작하지 못했어요 — ${(e as Error).message}`);
      throw e;
    }
  }
  return runPublishPipeline(post, publishDate);
}

async function runPublishPipeline(start: Post, publishDate: string): Promise<PipelineResult> {
  const log: LogEntry[] = [];
  const mark = (step: string, ok: boolean, detail?: string) => log.push({ step, ok, detail, at: new Date().toISOString() });
  const kind = start.source === "auto" ? "자동" : "수동";
  let post = start;

  async function step<T>(name: string, fn: () => Promise<T>, detail?: (r: T) => string): Promise<T> {
    try {
      const r = await fn();
      mark(name, true, detail?.(r));
      return r;
    } catch (e) {
      if (e instanceof StepError) throw e;
      mark(name, false, (e as Error).message);
      throw new StepError(name, (e as Error).message);
    }
  }

  try {
    // 1. 주제 선택
    let topic = post.topic?.trim() ?? "";
    let angle = "";
    if (post.source === "auto") {
      const recent = await recentTitles();
      const picked = await step(LABEL.selectTopic, () => ask("selectTopic",
        `오늘: ${formatIssueDate(publishDate)}\n최근에 보낸 주제:\n${recent.map((t) => `- ${t}`).join("\n") || "(없음)"}`,
        TopicSchema), (r) => r.topic);
      topic = picked.topic;
      angle = picked.angle;
    }
    if (!topic && post.videos?.length) topic = post.videos[0].title;
    if (!topic && post.input_mode === "seed") throw new StepError(LABEL.selectTopic, "주제가 비어 있어요.");

    let body = post.body?.trim() ?? "";
    const videos = post.videos ?? [];
    const sourceList = (post.sources ?? []).map((s, i) => `${i + 1}. ${s.title} (${s.url})`).join("\n");
    const brief = [
      `주제: ${topic}`,
      angle && `관점: ${angle}`,
      post.story?.trim() && `작성자의 인사이트 (글의 중심):\n${post.story.trim()}`,
      ...videos.map((v, i) => `참고 영상 ${i + 1}: 「${v.title}」 · ${v.channel || "채널 미상"}\n영상 설명:\n${v.description || "(설명 없음)"}`),
      sourceList ? `출처 목록 (이 안에서만 인용):\n${sourceList}` : "출처 목록: 없음",
    ].filter(Boolean).join("\n\n");
    let attempts = 0;

    if (post.input_mode === "raw") {
      if (!body) throw new StepError(LABEL.writeDraft, "원문 본문이 비어 있어요.");
      mark(LABEL.writeDraft, true, "원문 그대로 사용");
      mark(LABEL.validateDraft, true, "원문이라 건너뜀");
    } else {
      // 2. 본문 작성
      body = (await step(LABEL.writeDraft, () => ask("writeDraft", brief, DraftSchema), (r) => `${r.body.length}자`)).body;

      // 3. 검수 (+ 반려 분석·다시 쓰기, 최대 3회)
      for (;;) {
        attempts++;
        const review = await step(`${LABEL.validateDraft} ${attempts}회차`,
          () => ask("validateDraft", `${brief}\n\n본문:\n${body}`, ReviewSchema),
          (r) => (r.pass ? "통과" : `반려: ${r.problems.join(" / ")}`));
        if (review.pass) break;
        if (attempts > MAX_RETRIES) {
          throw new StepError(LABEL.validateDraft,
            `재시도 ${MAX_RETRIES}회 후에도 반려됐어요. 마지막 사유: ${review.problems.join(" / ") || review.fix}`);
        }
        body = (await step(`${LABEL.reviseDraft} ${attempts}회차`, () => ask("reviseDraft",
          `${brief}\n\n반려 사유:\n${review.problems.map((p) => `- ${p}`).join("\n")}\n\n고칠 방법:\n${review.fix}\n\n본문:\n${body}`,
          DraftSchema))).body;
      }
    }

    // 4~7. 제목 · 표지 · 메타 설명 · 요약
    const finish: Finish = await step(LABEL.finish, () => ask("finish",
      `주제: ${topic || "(본문 참고)"}${post.title ? `\n작성자가 정한 제목(그대로 써요): ${post.title}` : ""}\n\n본문:\n${body}`,
      FinishSchema), (r) => r.title);

    // 8. 저장 (예약). AI가 도는 1~3분 사이에 9시가 지났으면, 오늘 발송은 이미 끝났으니 예약하지 않아요.
    if (!canStillSend(publishDate)) {
      throw new StepError(LABEL.save, `작성하는 동안 ${formatIssueDate(publishDate)} 9시가 지났어요. 다른 날짜로 다시 예약해주세요.`);
    }
    mark(LABEL.save, true, `${publishDate} 9시 발송 예약`);
    const saved = await updatePostIf(post.id, { status: ["processing"] }, {
      topic: topic || null,
      body,
      title: post.title?.trim() || finish.title.trim() || topic,
      meta_description: finish.meta_description,
      summary: finish.summary,
      key_points: cleanKeyPoints(finish.key_points),
      cover: safeCover(finish.cover),
      sources: withVideoSources(post.sources ?? [], post.videos ?? []),
      publish_date: publishDate,
      is_scheduled: true,
      status: "scheduled",
      send_status: "pending",
      attempts,
      pipeline_log: log,
    });
    if (!saved) throw new StepError(LABEL.save, "작성하는 동안 글 상태가 바뀌었어요 (삭제 등). 저장하지 않았어요.");
    post = saved;

    // 9. 알림
    await notifySlack(`✅ [${BRAND} ${kind}] 발행 예약 완료\n「${post.title}」 → ${formatIssueDate(publishDate)} 아침 9시 발송`);
    return { ok: true, post };
  } catch (e) {
    const stepName = e instanceof StepError ? e.step : "알 수 없음";
    const message = (e as Error).message;
    if (e instanceof StepError && log.at(-1)?.ok !== false) mark(stepName, false, message);
    let saved: Post | null = null;
    try {
      saved = await updatePostIf(post.id, { status: ["processing"] }, { status: "failed", is_scheduled: false, pipeline_log: log });
    } catch { /* 저장 실패는 슬랙 알림으로만 알려요 */ }
    await notifySlack(`❌ [${BRAND} ${kind}] 발행 중단 — ${stepName} 단계\n${message}${post.topic ? `\n주제: ${post.topic}` : ""}`);
    return { ok: false, step: stepName, error: message, post: saved };
  }
}
