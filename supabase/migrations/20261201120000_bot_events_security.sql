-- 보안 기록 종류 추가: AI 검색 봇 방문(허용), AI 학습 봇·중국 봇·수집 도구·중국 접속 차단.
-- 나라 코드(country)도 남겨요. 사람 방문자의 IP는 여전히 남기지 않아요.
alter table public.bot_events drop constraint if exists bot_events_kind_check;
alter table public.bot_events add constraint bot_events_kind_check check (kind in (
  'bot_ua', 'rate_limit', 'blocked_url', 'bad_request', 'no_auth', 'admin_login_failed',
  'ai_search', 'ai_train', 'cn_bot', 'scraper', 'geo_block'
));
alter table public.bot_events add column if not exists country text check (char_length(country) <= 2);
create index if not exists bot_events_kind_idx on public.bot_events (kind, created_at desc);
