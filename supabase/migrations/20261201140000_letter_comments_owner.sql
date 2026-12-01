-- 댓글 작성자 확인: 로그인이 없어서, 댓글을 쓸 때 브라우저에 "작성자 열쇠"를 주고 DB에는 그 열쇠의 해시만 저장해요.
-- 열쇠가 있는 브라우저만 그 댓글을 고치거나 지울 수 있어요. 관리자는 열쇠 없이 지울 수 있어요.
alter table public.letter_comments add column if not exists edit_token_hash text;
alter table public.letter_comments add column if not exists updated_at timestamptz;
