-- 글 반응(좋아요·아쉬워요)과 공유 기록.
-- 반응은 브라우저(방문자 ID)마다 글 하나에 하나만. 다시 누르면 취소, 다른 걸 누르면 바뀌어요.
create table public.letter_reactions (
  post_id uuid not null references public.letter_posts(id) on delete cascade,
  visitor_id uuid not null,
  kind text not null check (kind in ('like', 'meh')),
  created_at timestamptz not null default now(),
  primary key (post_id, visitor_id)
);
alter table public.letter_reactions enable row level security;

-- 공유: share = 공유 버튼을 누름, visit = 공유된 링크(utm_source=share)로 누가 들어옴. channel = utm_medium (copy, native 등).
create table public.letter_share_events (
  id bigint generated always as identity primary key,
  post_id uuid not null references public.letter_posts(id) on delete cascade,
  kind text not null check (kind in ('share', 'visit')),
  channel text check (char_length(channel) <= 20),
  visitor_id uuid,
  created_at timestamptz not null default now()
);
create index letter_share_events_post_idx on public.letter_share_events (post_id, kind);
alter table public.letter_share_events enable row level security;
