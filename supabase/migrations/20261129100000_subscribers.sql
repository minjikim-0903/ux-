-- 웰니스 레터 구독자. Supabase 대시보드에서 직접 만든 테이블을 그대로 옮겨 적었어요.
-- 이미 있는 DB에서는 아무것도 하지 않아요 (if not exists). 새 DB를 만들 때 같은 모양이 되게 하려는 기록이에요.
create table if not exists public.subscribers (
  id uuid primary key default gen_random_uuid(),
  email text,
  is_subscribed boolean default false,
  subscribed_at timestamptz,
  requested_at timestamptz default now(),
  unsubscribed_at timestamptz,
  unsubscribed_token uuid default gen_random_uuid(),
  comfirm_token uuid default gen_random_uuid()
);

alter table public.subscribers enable row level security;
