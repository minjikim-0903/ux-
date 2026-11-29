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
      return { topic: "금요일 10분 업무 기록", angle: "이력서에 쓸 게 쌓이는 가장 작은 습관" };
    case "writeDraft":
    case "reviseDraft":
      return {
        body: [
          "이력서를 열었는데, 지난 1년 동안 뭘 했는지 잘 떠오르지 않아요.",
          "## 기억보다 기록",
          "한 일은 금방 잊혀요. 금요일마다 10분만 적어두면 1년 뒤 쓸 거리가 쌓여 있어요.",
          "## 오늘 해볼 것",
          "- 이번 주에 한 일 3줄 적기",
          "- 그중 하나에 숫자(시간, 사람 수, 결과) 붙여보기",
          `\n(테스트 본문: ${user.slice(0, 40)})`,
        ].join("\n\n"),
      };
    case "validateDraft":
      return { pass: true, problems: [], fix: "" };
    case "finish":
      return {
        title: "금요일 10분, 이력서가 쌓여요",
        meta_description: "금요일 10분 업무 기록으로 커리어 자산을 쌓는 방법을 알려드려요.",
        summary: "한 일은 금방 잊혀요. 금요일마다 10분만 적어두면 1년 뒤 이력서에 쓸 거리가 쌓여 있어요.",
        cover: { emoji: "🧱", from: "#f3ead9", to: "#dfe8f3" },
      };
  }
}
