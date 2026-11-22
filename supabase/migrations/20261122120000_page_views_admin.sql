-- 조회수 기록과 관리자 페이지(/admin)용 집계.
-- 최소 수집: 어떤 페이지를 봤는지 + 브라우저마다 무작위로 만든 방문자 ID만 남겨요. IP, 기기 정보는 남기지 않아요.
-- 정책이 없어서 서버(service role)만 읽고 써요.
create table public.page_views (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  path text not null check (char_length(path) <= 200),
  visitor_id uuid not null
);

create index page_views_created_idx on public.page_views (created_at desc);

alter table public.page_views enable row level security;

-- 관리자 페이지 숫자 한 번에 계산. 서버(service role)만 부를 수 있어요. 날짜는 한국 시간 기준.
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
    'daily', coalesce((
      select jsonb_agg(row_to_json(t) order by t.day)
      from (
        select g.day::date as day,
          (select count(*) from page_views where (created_at at time zone 'Asia/Seoul')::date = g.day) as views,
          (select count(distinct visitor_id) from page_views where (created_at at time zone 'Asia/Seoul')::date = g.day) as visitors,
          (select count(*) from diagnoses where (created_at at time zone 'Asia/Seoul')::date = g.day) as diagnoses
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
