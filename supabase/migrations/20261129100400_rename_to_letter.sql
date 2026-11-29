-- 웰니스 → 자산쌓기 레터로 주제를 바꾸면서 이름을 브랜드와 상관없는 'letter'로 바꿔요.
-- 글 테이블 wellness_posts → letter_posts, 통계 함수 wellness_overview → letter_overview, 화면 주소 /wellness → /letter
alter table public.wellness_posts rename to letter_posts;
alter index if exists public.wellness_posts_status_date_idx rename to letter_posts_status_date_idx;
alter index if exists public.wellness_posts_published_idx rename to letter_posts_published_idx;
alter index if exists public.wellness_posts_one_auto_per_day rename to letter_posts_one_auto_per_day;
drop function if exists public.wellness_overview();

-- 뉴스레터 관리 화면(/admin/letter) 숫자 한 번에 계산. 서버(service role)만 부를 수 있어요. 날짜는 한국 시간 기준.
-- 조회수는 기존 page_views(경로 + 무작위 방문자 ID)에서 /letter 경로만 세요.
create or replace function public.letter_overview()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with kst as (select (now() at time zone 'Asia/Seoul')::date as d),
  wv as (select created_at, path, visitor_id from page_views where (path = '/letter' or path like '/letter/%') and path not in ('/letter/unsubscribe'))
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

revoke all on function public.letter_overview() from public, anon, authenticated;
grant execute on function public.letter_overview() to service_role;
