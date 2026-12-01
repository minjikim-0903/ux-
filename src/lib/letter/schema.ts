import { z } from "zod";

export const TopicSchema = z.object({
  topic: z.string().describe("오늘의 주제. 한 줄. 예: '점심 뒤 10분 걷기가 오후를 바꾸는 이유'"),
  angle: z.string().describe("이 주제를 어떤 관점으로 풀지 한두 문장"),
});

export const DraftSchema = z.object({
  body: z.string().describe("본문 전체. 형식 규칙을 따른 마크다운"),
});

export const ReviewSchema = z.object({
  pass: z.boolean().describe("기준을 모두 지키면 true"),
  problems: z.array(z.string()).describe("어긋난 점. 통과면 빈 배열"),
  fix: z.string().describe("반려일 때 고칠 방법. 통과면 빈 문자열"),
});

const Hex = z.string().describe("#rrggbb 색");

export const FinishSchema = z.object({
  title: z.string(),
  meta_description: z.string(),
  summary: z.string(),
  key_points: z.array(z.string()),
  cover: z.object({ emoji: z.string(), from: Hex, to: Hex }),
});

export type Review = z.infer<typeof ReviewSchema>;
export type Finish = z.infer<typeof FinishSchema>;
export type Cover = Finish["cover"];

const HEX = /^#[0-9a-f]{6}$/i;
export const DEFAULT_COVER: Cover = { emoji: "🌿", from: "#e6f2ea", to: "#e8eef7" };

/** AI가 준 표지 값을 믿지 않고 걸러요. 색은 #rrggbb만, 이모지는 짧은 글자만. 메일 HTML에 그대로 들어가니까요. */
export function safeCover(c: Partial<Cover> | null | undefined): Cover {
  const emoji = typeof c?.emoji === "string" ? Array.from(c.emoji.replace(/[<>"'&\s]/g, "")).slice(0, 4).join("") : "";
  return {
    emoji: emoji || DEFAULT_COVER.emoji,
    from: typeof c?.from === "string" && HEX.test(c.from) ? c.from : DEFAULT_COVER.from,
    to: typeof c?.to === "string" && HEX.test(c.to) ? c.to : DEFAULT_COVER.to,
  };
}

/** 한눈에 요약: 빈 줄을 빼고, 줄 앞 기호를 지우고, 최대 5줄 · 줄당 120자로 맞춰요. */
export function cleanKeyPoints(points: unknown): string[] {
  if (!Array.isArray(points)) return [];
  return points
    .filter((p): p is string => typeof p === "string")
    .map((p) => p.replace(/^[\s\-•·*\d.)]+/, "").trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 5);
}
