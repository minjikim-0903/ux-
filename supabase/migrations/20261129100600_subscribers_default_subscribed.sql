-- 구독은 확인 메일 없이 바로 돼요. 그래서 새 행의 기본값도 "구독 중"(true)으로 맞춰요.
-- 코드는 항상 is_subscribed: true 를 직접 넣어서 이전에도 동작은 같았어요.
-- 이 기본값은 Supabase 표 편집기에서 직접 행을 추가할 때처럼 값을 빼고 넣는 경우에만 쓰여요.
alter table public.subscribers alter column is_subscribed set default true;
