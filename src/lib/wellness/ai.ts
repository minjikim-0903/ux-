import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { PROMPTS, type PromptKey } from "./prompts";

// 모든 단계가 이 함수 하나로 AI를 불러요. 프롬프트는 prompts.ts에서만 꺼내요.
// WELLNESS_MOCK=true면 AI를 부르지 않고 테스트용 값을 돌려줘요.

const MODEL = "claude-opus-5-5";
export const MOCK = process.env.WELLNESS_MOCK === "true";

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
      return { topic: "점심 뒤 10분 걷기", angle: "오후 졸음을 줄이는 가장 쉬운 방법" };
    case "writeDraft":
    case "reviseDraft":
      return {
        body: [
          "점심을 먹고 자리에 앉으면 눈꺼풀이 무거워져요. 커피를 한 잔 더 마셔도 잘 안 돌아오죠.",
          "## 왜 걷기일까요",
          "가볍게 몸을 움직이면 몸이 다시 깨어나는 느낌을 받기 쉬워요. 거창한 운동이 아니어도 돼요.",
          "## 오늘 해볼 것",
          "- 점심 뒤 10분, 건물 한 바퀴 걷기",
          "- 걷는 동안 휴대폰 대신 하늘 한 번 보기",
          `\n(테스트 본문: ${user.slice(0, 40)})`,
        ].join("\n\n"),
      };
    case "validateDraft":
      return { pass: true, problems: [], fix: "" };
    case "finish":
      return {
        title: "점심 뒤 10분, 오후가 달라져요",
        meta_description: "점심 뒤 10분 걷기로 오후 졸음을 줄이는 방법을 알려드려요.",
        summary: "오후만 되면 졸리다면 점심 뒤 10분만 걸어보세요. 오늘 바로 해볼 수 있는 방법을 모았어요.",
        cover: { emoji: "🚶", from: "#dff3e8", to: "#c7e3f5" },
      };
  }
}
