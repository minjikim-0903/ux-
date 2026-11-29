-- 웰니스 레터 글(수동·자동 한 테이블)과 관리 화면 통계.
-- 정책이 없어서 서버(service role)만 읽고 써요. 공개 화면도 서버에서 읽어서 그려요.

create table public.wellness_posts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  source text not null check (source in ('manual', 'auto')),          -- 수동 / 자동
  input_mode text not null default 'seed' check (input_mode in ('seed', 'raw')),
                                                                      -- seed: 주제·스토리로 AI가 작성 / raw: 원문 본문 그대로 (검수 건너뜀)
  status text not null default 'draft'
    check (status in ('draft', 'processing', 'scheduled', 'published', 'failed')),
                                                                      -- 임시저장 / AI 작성·검수 중 / 예약됨 / 발행됨 / 중단(재시도 3회 넘김 등)

  topic text check (char_length(topic) <= 200),                       -- 주제 씨앗
  story text check (char_length(story) <= 5000),                      -- 스토리 메모 (seed일 때)
  body text check (char_length(body) <= 30000),                       -- 본문 (raw는 입력 그대로, seed·auto는 AI가 쓴 것)

  title text check (char_length(title) <= 120),
  meta_description text check (char_length(meta_description) <= 300),
  summary text check (char_length(summary) <= 600),
  cover jsonb,                                                        -- { emoji, from, to } 카드 표지

  publish_date date,                                                  -- 발행일(한국 날짜). 이날 아침 9시에 보내요
  is_scheduled boolean not null default false,                        -- 예약 여부
  send_status text not null default 'pending'
    check (send_status in ('pending', 'sending', 'sent', 'failed')),  -- 발송 상태
  sent_at timestamptz,
  sent_count int,

  attempts int not null default 0,                                    -- 검수 시도 횟수
  pipeline_log jsonb not null default '[]'                            -- 단계별 기록 [{ step, ok, detail, at }]
);

create index wellness_posts_status_date_idx on public.wellness_posts (status, publish_date);
create index wellness_posts_published_idx on public.wellness_posts (publish_date desc) where status = 'published';
-- 크론이 두 번 돌아도 자동 글은 하루 한 편만.
create unique index wellness_posts_one_auto_per_day on public.wellness_posts (publish_date) where source = 'auto';

alter table public.wellness_posts enable row level security;

-- 웰니스 관리 화면(/admin/wellness) 숫자 한 번에 계산. 서버(service role)만 부를 수 있어요. 날짜는 한국 시간 기준.
-- 조회수는 기존 page_views(경로 + 무작위 방문자 ID)에서 /wellness 경로만 세요.
create or replace function public.wellness_overview()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with kst as (select (now() at time zone 'Asia/Seoul')::date as d),
  wv as (select created_at, path, visitor_id from page_views where (path = '/wellness' or path like '/wellness/%') and path not in ('/wellness/unsubscribe', '/wellness/confirm'))
  select jsonb_build_object(
    'subs_active',   (select count(*) from subscribers where is_subscribed),
    'subs_total',    (select count(*) from subscribers where subscribed_at is not null),
    'subs_pending',  (select count(*) from subscribers where subscribed_at is null),
    'subs_new_today',(select count(*) from subscribers, kst where (subscribed_at at time zone 'Asia/Seoul')::date = kst.d),
    'subs_new_7d',   (select count(*) from subscribers where subscribed_at >= now() - interval '7 days'),
    'unsubs_7d',     (select count(*) from subscribers where unsubscribed_at >= now() - interval '7 days'),
    'views_7d',      (select count(*) from wv where created_at >= now() - interval '7 days'),
    'visitors_7d',   (select count(distinct visitor_id) from wv where created_at >= now() - interval '7 days'),
    'posts', (select jsonb_build_object(
        'draft',     count(*) filter (where status = 'draft'),
        'scheduled', count(*) filter (where status = 'scheduled'),
        'send_failed', count(*) filter (where status = 'scheduled' and send_status = 'failed'),
        'published', count(*) filter (where status = 'published'),
        'failed',    count(*) filter (where status = 'failed'),
        'auto_published',   count(*) filter (where status = 'published' and source = 'auto'),
        'manual_published', count(*) filter (where status = 'published' and source = 'manual'),
        'auto_failed_30d',  count(*) filter (where status = 'failed' and source = 'auto' and created_at >= now() - interval '30 days')
      ) from wellness_posts),
    'daily', coalesce((
      select jsonb_agg(row_to_json(t) order by t.day)
      from (
        select g.day::date as day,
          (select count(*) from subscribers where (subscribed_at at time zone 'Asia/Seoul')::date = g.day) as new_subs,
          (select count(*) from subscribers where (unsubscribed_at at time zone 'Asia/Seoul')::date = g.day) as unsubs,
          (select count(*) from wv where (created_at at time zone 'Asia/Seoul')::date = g.day) as views,
          (select coalesce(sum(sent_count), 0) from wellness_posts p
            where p.status = 'published' and p.publish_date = g.day::date
              and p.id = (select id from wellness_posts q where q.status = 'published' and q.publish_date = g.day::date order by q.created_at limit 1)) as sent
        from kst, generate_series(kst.d - 13, kst.d, interval '1 day') g(day)
      ) t
    ), '[]'::jsonb),
    'top_posts', coalesce((
      select jsonb_agg(row_to_json(x) order by x.views desc)
      from (
        select p.id, p.title, p.source, p.publish_date, p.sent_count,
          (select count(*) from wv where wv.path = '/wellness/' || p.id::text) as views,
          (select count(distinct visitor_id) from wv where wv.path = '/wellness/' || p.id::text) as visitors
        from wellness_posts p where p.status = 'published'
        order by views desc, p.publish_date desc limit 10
      ) x
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.wellness_overview() from public, anon, authenticated;
grant execute on function public.wellness_overview() to service_role;
