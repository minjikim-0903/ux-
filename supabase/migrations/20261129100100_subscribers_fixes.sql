-- 구독자 테이블 다듬기.
-- 1) 이메일은 꼭 있어야 하고, 같은 이메일은 한 번만 (두 번 들어가면 레터가 두 통 가요)
-- 2) comfirm_token 오타 → confirm_token
-- 3) 메일 링크로 찾는 토큰은 겹치지 않게
alter table public.subscribers alter column email set not null;
alter table public.subscribers alter column is_subscribed set not null;
alter table public.subscribers alter column requested_at set not null;
alter table public.subscribers alter column unsubscribed_token set not null;
alter table public.subscribers add constraint subscribers_email_key unique (email);
alter table public.subscribers add constraint subscribers_email_len check (char_length(email) <= 254);

do $$ begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'subscribers' and column_name = 'comfirm_token') then
    alter table public.subscribers rename column comfirm_token to confirm_token;
  end if;
end $$;

-- 확인 토큰은 신청할 때 코드가 새로 만들고, 확인하면 지워요. 기본값은 필요 없어요.
alter table public.subscribers alter column confirm_token drop default;

create unique index if not exists subscribers_unsubscribed_token_key on public.subscribers (unsubscribed_token);
create unique index if not exists subscribers_confirm_token_key on public.subscribers (confirm_token);
create index if not exists subscribers_active_idx on public.subscribers (id) where is_subscribed;
