-- 봇·의심 활동 기록. 관리자 페이지(/admin)에서 봐요.
-- 무엇을 남기나: 봇처럼 보이는 접속(브라우저 이름표가 봇이거나 비어 있음), 횟수 제한에 걸린 요청,
--               차단된 링크 진단 시도, 잘못된 형식의 요청, 관리자 비밀번호 실패.
-- 사람 방문자의 IP는 남기지 않아요. 브라우저 이름표(user agent)는 봇으로 보일 때만 남겨요.
-- 정책이 없어서 서버(service role)만 읽고 써요.
create table public.bot_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('bot_ua', 'rate_limit', 'blocked_url', 'bad_request', 'no_auth', 'admin_login_failed')),
  path text check (char_length(path) <= 200),
  detail text check (char_length(detail) <= 300),
  user_agent text check (char_length(user_agent) <= 300),
  user_id uuid                                              -- 익명 계정이 있으면 (어느 계정이 반복하는지 보려고)
);

create index bot_events_created_idx on public.bot_events (created_at desc);

alter table public.bot_events enable row level security;

-- 관리자 숫자에 봇 관련 항목을 더해요. 익명 계정은 만들었는데 진단은 안 한 계정이 많으면 봇일 가능성이 커요.
create or replace function public.admin_overview()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with kst_today as (select (now() at time zone 'Asia/Seoul')::date as d)
  select jsonb_build_object(
    'views_total',        (select count(*) from page_views),
    'views_today',        (select count(*) from page_views, kst_today where (created_at at time zone 'Asia/Seoul')::date = kst_today.d),
    'visitors_total',     (select count(distinct visitor_id) from page_views),
    'visitors_today',     (select count(distinct visitor_id) from page_views, kst_today where (created_at at time zone 'Asia/Seoul')::date = kst_today.d),
    'diagnoses_total',    (select count(*) from diagnoses),
    'diagnoses_today',    (select count(*) from diagnoses, kst_today where (created_at at time zone 'Asia/Seoul')::date = kst_today.d),
    'diagnosers_total',   (select count(distinct user_id) from diagnoses),
    'feedback_total',     (select count(*) from feedback),
    'accounts_total',     (select count(*) from auth.users where is_anonymous),
    'accounts_today',     (select count(*) from auth.users, kst_today where is_anonymous and (created_at at time zone 'Asia/Seoul')::date = kst_today.d),
    'accounts_unused',    (select count(*) from auth.users u where is_anonymous
                             and not exists (select 1 from diagnosis_attempts a where a.user_id = u.id)),
    'bot_total',          (select count(*) from bot_events),
    'bot_today',          (select count(*) from bot_events, kst_today where (created_at at time zone 'Asia/Seoul')::date = kst_today.d),
    'bot_kinds', coalesce((
      select jsonb_object_agg(kind, c) from (
        select kind, count(*) c from bot_events where created_at >= now() - interval '7 days' group by 1
      ) k
    ), '{}'::jsonb),
    'daily', coalesce((
      select jsonb_agg(row_to_json(t) order by t.day)
      from (
        select g.day::date as day,
          (select count(*) from page_views where (created_at at time zone 'Asia/Seoul')::date = g.day) as views,
          (select count(distinct visitor_id) from page_views where (created_at at time zone 'Asia/Seoul')::date = g.day) as visitors,
          (select count(*) from diagnoses where (created_at at time zone 'Asia/Seoul')::date = g.day) as diagnoses,
          (select count(*) from bot_events where (created_at at time zone 'Asia/Seoul')::date = g.day) as bots
        from kst_today, generate_series(kst_today.d - 13, kst_today.d, interval '1 day') g(day)
      ) t
    ), '[]'::jsonb),
    'principles', coalesce((
      select jsonb_agg(row_to_json(p) order by p.count desc)
      from (select coalesce(principle, '(없음)') as principle, count(*) as count
            from diagnosis_issues group by 1 order by 2 desc limit 10) p
    ), '[]'::jsonb),
    'helpful', coalesce((
      select jsonb_object_agg(coalesce(ux_helpful, 'none'), c)
      from (select ux_helpful, count(*) c from feedback group by 1) h
    ), '{}'::jsonb)
  );
$$;

revoke all on function public.admin_overview() from public, anon, authenticated;
grant execute on function public.admin_overview() to service_role;
