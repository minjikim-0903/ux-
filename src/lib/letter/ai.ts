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
      return { topic: "월급날 자동이체 3개로 저축 시작하기", angle: "의지 대신 시스템으로 모으는 법" };
    case "writeDraft":
    case "reviseDraft":
      return {
        body: [
          "월급날 통장을 보면 든든한데, 일주일만 지나면 어디로 갔는지 모르겠어요.",
          "## 의지보다 순서",
          "쓰고 남은 돈을 모으면 남는 게 없어요. 월급이 들어오자마자 먼저 옮겨두는 순서를 만들면 돼요.",
          "## 오늘 해볼 것",
          "- 월급날 다음 날로 적금 자동이체 하나 만들기",
          "- 안 쓰는 구독 하나 해지하기",
          `\n(테스트 본문: ${user.slice(0, 40)})`,
        ].join("\n\n"),
      };
    case "validateDraft":
      return { pass: true, problems: [], fix: "" };
    case "finish":
      return {
        title: "월급날, 먼저 옮겨두는 습관",
        meta_description: "월급날 자동이체 하나로 의지 없이 저축을 시작하는 방법을 알려드려요.",
        summary: "쓰고 남은 돈을 모으면 남는 게 없어요. 월급이 들어오자마자 먼저 옮겨두는 순서를 만들어봐요.",
        cover: { emoji: "🧱", from: "#f3ead9", to: "#dfe8f3" },
      };
  }
}
