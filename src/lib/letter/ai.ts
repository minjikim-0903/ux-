import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { PROMPTS, type PromptKey } from "./prompts";

// 모든 단계가 이 함수 하나로 AI를 불러요. 프롬프트는 prompts.ts에서만 꺼내요.
// LETTER_MOCK=true면 AI를 부르지 않고 테스트용 값을 돌려줘요.

const MODEL = "claude-opus-5-5";
export const MOCK = process.env.LETTER_MOCK === "true";

let client: Anthropic | null = null;

export class AiError extends Error {}

export async function ask<S extends z.ZodType>(key: PromptKey, user: string, schema: S): Promise<z.infer<S>> {
  if (MOCK) return mock(key, user) as z.infer<S>;
  client ??= new Anthropic();
  try {
    const res = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
      system: PROMPTS[key],
      messages: [{ role: "user", content: user }],
    });
    if (res.stop_reason === "refusal") throw new AiError("AI가 작성을 거절했어요.");
    if (!res.parsed_output) throw new AiError(`AI 응답을 끝까지 받지 못했어요 (${res.stop_reason}).`);
    return res.parsed_output as z.infer<S>;
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (e instanceof Anthropic.APIError) throw new AiError(`AI 호출 실패 (${e.status}): ${e.message}`);
    throw new AiError((e as Error).message);
  }
}

function mock(key: PromptKey, user: string): unknown {
  switch (key) {
    case "selectTopic":
      return { topic: "자기 전 30분 휴대폰 내려놓기", angle: "잠이 좋아지는 가장 작은 습관" };
    case "writeDraft":
    case "reviseDraft":
      return {
        body: [
          "분명 일찍 누웠는데, 눈을 뜨니 오히려 더 피곤한 아침이 있어요.",
          "## 화면 대신 조명 낮추기",
          "자기 전 30분만 휴대폰을 멀리 두고 조명을 낮춰도 몸이 쉴 준비를 해요.",
          "## 오늘 해볼 것",
          "- 오늘 밤 휴대폰 충전기를 침대에서 먼 곳에 두기",
          "- 자기 전 물 한 컵 마시고 5분 스트레칭하기",
          `\n(테스트 본문: ${user.slice(0, 40)})`,
        ].join("\n\n"),
      };
    case "validateDraft":
      return { pass: true, problems: [], fix: "" };
    case "finish":
      return {
        title: "자기 전 30분, 휴대폰 내려놓기",
        meta_description: "자기 전 30분 휴대폰을 내려놓고 잠을 챙기는 작은 습관을 알려드려요.",
        key_points: ["자기 전 30분은 휴대폰을 멀리 두는 게 좋아요.", "조명을 낮추면 몸이 쉴 준비를 해요.", "충전기를 침대에서 먼 곳에 두면 지키기 쉬워요."],
        summary: "일찍 누워도 피곤하다면 잠들기 전 30분을 바꿔보세요. 화면 대신 조명을 낮추는 것부터예요.",
        cover: { emoji: "🌙", from: "#efe6f7", to: "#dfeaf3" },
      };
  }
}
