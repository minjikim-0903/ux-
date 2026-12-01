-- 방문이 어디서 왔는지(유입 경로). AI 검색으로 들어온 사람을 따로 세려고 추가해요.
-- 값 예: chatgpt, perplexity, claude, gemini, copilot, wrtn, search, mail, share, social, other, direct
-- 이전 페이지 주소(리퍼러)의 사이트 이름만 보고 정해요. 전체 주소나 IP는 저장하지 않아요.
alter table public.page_views add column if not exists source text check (char_length(source) <= 20);
create index if not exists page_views_source_idx on public.page_views (source, created_at desc);
