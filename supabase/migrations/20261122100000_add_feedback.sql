-- 리포트 아래 피드백 팝업의 답. 브라우저(익명 계정)마다 한 줄이에요. 한 번 보내면 다시 묻지 않아요.
-- 원칙: 서버(service role)만 쓴다. 사용자는 자기 기록만 본다 (팝업을 다시 띄울지 확인용).
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade, -- 브라우저마다 하나인 익명 계정
  diagnosis_id uuid references public.diagnoses (id) on delete set null,      -- 어느 리포트를 보고 답했는지
  created_at timestamptz not null default now(),
  ai_made boolean not null,                                                   -- 1. AI로 만든 서비스인가요?
  ai_tool text check (char_length(ai_tool) <= 40),                            --    어떤 도구로 만들었나요?
  job_role text check (char_length(job_role) <= 40),                          -- 2. 직무
  ux_helpful text check (ux_helpful in ('yes', 'no', 'unsure')),              -- 3. 이 진단으로 사용성이 개선될 것 같나요?
  feedback text check (char_length(feedback) <= 1000)                         -- 4. 무엇이 개선되었으면 하나요?
);

alter table public.feedback enable row level security;

create policy "본인 피드백만 조회" on public.feedback
  for select to authenticated
  using ((select auth.uid()) = user_id);
