-- 진단에서 찾은 UX 문제를 한 줄에 하나씩 쌓아요. "어떤 서비스의 몇 단계에 어떤 문제가 있었고, 어떻게 제안했는지"를
-- 진단 원본(diagnoses.report jsonb)을 열지 않고 바로 모아 보려고 만들어요. (예: 요금제 화면에서 자주 나오는 문제)
-- 원칙: 서버(service role)만 쓴다. 사용자는 자기 기록만 본다.
create table public.diagnosis_issues (
  id uuid primary key default gen_random_uuid(),
  diagnosis_id uuid not null references public.diagnoses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,    -- 방문자 ID (브라우저마다 하나인 익명 계정)
  created_at timestamptz not null default now(),
  service_url text not null,                                              -- 서비스 링크 (1단계 URL)
  domain text,                                                            -- 서비스 분야
  summary text,                                                           -- 진단 요약 (한 문장 결론)
  step_index int not null check (step_index between 1 and 6),             -- 문제가 있는 단계 (1~6)
  step_label text,                                                        -- 단계 이름 (랜딩, 요금제 선택 등)
  step_url text,                                                          -- 그 단계의 URL
  rank int not null,                                                      -- 이 진단 안에서의 순위 (1이 가장 유력)
  principle text,                                                         -- 행동심리 원리 (선택 과부하 등)
  confidence text check (confidence in ('high', 'mid', 'low')),
  problem text not null,                                                  -- 팩트: 화면에서 실제로 확인한 문제
  hypothesis text,                                                        -- 가설: 그래서 유저가 어떻게 망설일 수 있는지
  suggestion text not null,                                               -- 제안: 어떻게 고치라고 했는지
  effect text                                                             -- 기대 효과
);

create index diagnosis_issues_diagnosis_idx on public.diagnosis_issues (diagnosis_id);
create index diagnosis_issues_user_idx on public.diagnosis_issues (user_id, created_at desc);
create index diagnosis_issues_principle_idx on public.diagnosis_issues (principle);

alter table public.diagnosis_issues enable row level security;

create policy "본인 문제 기록만 조회" on public.diagnosis_issues
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- 이미 저장된 진단도 옮겨 담아요.
insert into public.diagnosis_issues (
  diagnosis_id, user_id, created_at, service_url, domain, summary,
  step_index, step_label, step_url, rank, principle, confidence, problem, hypothesis, suggestion, effect
)
select
  d.id, d.user_id, d.created_at,
  coalesce(d.steps -> 0 ->> 'url', ''),
  d.domain,
  d.report ->> 'verdict_headline',
  (r ->> 'step_index')::int,
  r ->> 'step_label',
  d.steps -> ((r ->> 'step_index')::int - 1) ->> 'url',
  (r ->> 'rank')::int,
  r -> 'principles' ->> 0,
  r ->> 'confidence',
  r ->> 'problem',
  r ->> 'hypothesis',
  r ->> 'suggestion',
  r ->> 'effect'
from public.diagnoses d
cross join lateral jsonb_array_elements(d.report -> 'reasons') r
where (r ->> 'step_index')::int between 1 and 6
  and r ->> 'problem' is not null
  and r ->> 'suggestion' is not null;
