import { z } from "zod";

// 어드민 글쓰기 화면에서 받는 값.
export const PostFields = z.object({
  input_mode: z.enum(["seed", "raw"]),
  topic: z.string().max(200).optional().default(""),
  story: z.string().max(5000).optional().default(""),
  body: z.string().max(30000).optional().default(""),
  title: z.string().max(120).optional().default(""),
  publish_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export type PostFieldsInput = z.input<typeof PostFields>;

export function toInput(f: z.infer<typeof PostFields>) {
  return {
    input_mode: f.input_mode,
    topic: f.topic.trim() || null,
    story: f.story.trim() || null,
    body: f.body.trim() || null,
    title: f.title.trim() || null,
    publish_date: f.publish_date ?? null,
  };
}
