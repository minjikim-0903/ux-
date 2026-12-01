-- 글 맨 위 "한눈에 요약" (핵심 요약 3~5줄). 검색엔진과 AI 답변 서비스가 인용하기 좋게 글 위에 보여줘요.
-- 문장 배열(JSON)로 저장해요. 기존 글은 빈 배열이에요.
alter table public.letter_posts
  add column if not exists key_points jsonb not null default '[]'::jsonb
  check (jsonb_typeof(key_points) = 'array' and jsonb_array_length(key_points) <= 6);
