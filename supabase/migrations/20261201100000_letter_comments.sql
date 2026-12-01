-- 글 댓글. 닉네임과 내용만 저장해요 (이메일·IP는 저장하지 않아요).
-- 글이 지워지면 댓글도 같이 지워져요. 관리자가 숨긴 댓글(hidden)은 화면에 보이지 않아요.
-- 정책이 없어서 서버(service role)만 읽고 써요.
create table public.letter_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.letter_posts(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 20),
  body text not null check (char_length(body) between 1 and 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index letter_comments_post_idx on public.letter_comments (post_id, created_at);
create index letter_comments_recent_idx on public.letter_comments (created_at desc);

alter table public.letter_comments enable row level security;
