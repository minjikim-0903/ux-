import { z } from "zod";
import { parseSources, youtubeId } from "./body";

const Video = z.object({
  url: z.string().max(500),
  title: z.string().max(300).default(""),
  channel: z.string().max(200).default(""),
  description: z.string().max(5000).default(""),
});

// 어드민 글쓰기 화면에서 받는 값.
export const PostFields = z.object({
  input_mode: z.enum(["seed", "raw"]),
  topic: z.string().max(200).optional().default(""),
  story: z.string().max(5000).optional().default(""),
  body: z.string().max(30000).optional().default(""),
  title: z.string().max(120).optional().default(""),
  sources: z.string().max(5000).optional().default(""),  // 한 줄에 하나: "제목 | 주소"
  videos: z.array(Video).max(3).optional().default([]),  // 참고 유튜브 영상 (글의 재료)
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
    sources: parseSources(f.sources),
    videos: f.videos.flatMap((v) => {
      const id = youtubeId(v.url);
      return id ? [{ url: `https://www.youtube.com/watch?v=${id}`, title: v.title.trim(), channel: v.channel.trim(), description: v.description.trim() }] : [];
    }),
    publish_date: f.publish_date ?? null,
  };
}
