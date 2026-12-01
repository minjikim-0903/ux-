-- 메일 성과 기록: 보냄(sent), 열어봄(open), 링크 누름(click).
-- 누가(구독자 id) 어떤 글을 언제 했는지만 남겨요. IP·기기 정보는 남기지 않아요.
-- 구독자를 지우면 기록의 구독자 칸은 비워요(숫자 통계는 남아요). 글을 지우면 기록도 지워요.
create table public.letter_email_events (
  id bigint generated always as identity primary key,
  post_id uuid not null references public.letter_posts(id) on delete cascade,
  subscriber_id uuid references public.subscribers(id) on delete set null,
  kind text not null check (kind in ('sent', 'open', 'click')),
  created_at timestamptz not null default now()
);
create index letter_email_events_post_idx on public.letter_email_events (post_id, kind);
create index letter_email_events_sub_idx on public.letter_email_events (subscriber_id, kind);
alter table public.letter_email_events enable row level security;
