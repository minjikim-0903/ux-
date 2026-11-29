import type { PostStatus, SendStatus } from "./repo";

export const STATUS_TEXT: Record<PostStatus, string> = {
  draft: "임시저장", processing: "AI 작성 중", scheduled: "예약됨", published: "발행됨", failed: "중단됨",
};

export const SEND_TEXT: Record<SendStatus, string> = {
  pending: "대기", sending: "보내는 중", sent: "보냄", failed: "일부 실패",
};
