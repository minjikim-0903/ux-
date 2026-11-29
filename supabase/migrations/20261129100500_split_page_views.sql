-- 메인(/)이 UX 진단에서 MORY 뉴스레터로 바뀌었어요 (UX 진단은 /ux).
-- 조회수를 서비스별로 나눠요. 두 관리자 탭이 서로의 방문을 섞어 세지 않게요.
--  - 뉴스레터: /letter, /letter/*, 그리고 바뀐 날(2026-11-30 한국 시간)부터의 /
--  - UX 진단: 나머지 전부 (바뀌기 전의 /는 UX 진단 홈이었어요)
-- 뷰는 security_invoker라서 page_views의 RLS를 그대로 따르고, 서버(service role)만 읽어요.

create or replace function public.is_letter_view(p text, at timestamptz)
returns boolean language sql immutable as $$
  select p = '/letter' or p like '/letter/%' or (p = '/' and at >= timestamptz '2026-11-30 00:00:00+09')
$$;

create or replace view public.letter_page_views with (security_invoker = true) as
  select * from public.page_views where public.is_letter_view(path, created_at) and path <> '/letter/unsubscribe';
create or replace view public.ux_page_views with (security_invoker = true) as
  select * from public.page_views where not public.is_letter_view(path, created_at);

revoke all on public.letter_page_views, public.ux_page_views from public, anon, authenticated;
grant select on public.letter_page_views, public.ux_page_views to service_role;

create or replace function public.admin_overview()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with kst_today as (select (now() at time zone 'Asia/Seoul')::date as d)
  select jsonb_build_object(
    'views_total',        (select count(*) from ux_page_views),
    'views_today',        (select count(*) from ux_page_views, kst_today where (created_at at time zone 'Asia/Seoul')::date = kst_today.d),
    'visitors_total',     (select count(distinct visitor_id) from ux_page_views),
    'visitors_today',     (select count(distinct visitor_id) from ux_page_views, kst_today where (created_at at time zone 'Asia/Seoul')::date = kst_today.d),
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
          (select count(*) from ux_page_views where (created_at at time zone 'Asia/Seoul')::date = g.day) as views,
          (select count(distinct visitor_id) from ux_page_views where (created_at at time zone 'Asia/Seoul')::date = g.day) as visitors,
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

create or replace function public.letter_overview()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with kst as (select (now() at time zone 'Asia/Seoul')::date as d),
  wv as (select created_at, path, visitor_id from letter_page_views)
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
      ) from letter_posts),
    'daily', coalesce((
      select jsonb_agg(row_to_json(t) order by t.day)
      from (
        select g.day::date as day,
          (select count(*) from subscribers where (subscribed_at at time zone 'Asia/Seoul')::date = g.day) as new_subs,
          (select count(*) from subscribers where (unsubscribed_at at time zone 'Asia/Seoul')::date = g.day) as unsubs,
          (select count(*) from wv where (created_at at time zone 'Asia/Seoul')::date = g.day) as views,
          (select coalesce(sum(sent_count), 0) from letter_posts p
            where p.status = 'published' and p.publish_date = g.day::date
              and p.id = (select id from letter_posts q where q.status = 'published' and q.publish_date = g.day::date order by q.created_at limit 1)) as sent
        from kst, generate_series(kst.d - 13, kst.d, interval '1 day') g(day)
      ) t
    ), '[]'::jsonb),
    'top_posts', coalesce((
      select jsonb_agg(row_to_json(x) order by x.views desc)
      from (
        select p.id, p.title, p.source, p.publish_date, p.sent_count,
          (select count(*) from wv where wv.path = '/letter/' || p.id::text) as views,
          (select count(distinct visitor_id) from wv where wv.path = '/letter/' || p.id::text) as visitors
        from letter_posts p where p.status = 'published'
        order by views desc, p.publish_date desc limit 10
      ) x
    ), '[]'::jsonb)
  );
$$;
