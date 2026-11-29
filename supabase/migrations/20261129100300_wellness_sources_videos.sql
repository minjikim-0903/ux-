-- 웰니스 글에 출처와 유튜브 영상.
-- sources: [{ title, url }] 어드민에서 사람이 넣은 출처. AI가 지어내지 않게, 사람이 넣은 것만 보여줘요.
-- videos:  ["https://youtu.be/..."] 'AI가 쓰기' 모드에서 본문에 넣을 영상 주소. 본문에는 주소 한 줄로 들어가요.
alter table public.wellness_posts
  add column sources jsonb not null default '[]',
  add column videos jsonb not null default '[]';
