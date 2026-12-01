// UX 검증(진단) 서비스 상태. 화면과 API가 같이 봐요.
// 진단을 다시 열 때는 DIAGNOSE_OPEN 을 true 로 바꾸면 돼요.
export const DIAGNOSE_OPEN = false;
export const DIAGNOSE_CLOSED_TEXT = "준비 중이에요";

// UX 검증을 사이트 메뉴(헤더)에 보일지. 2026-12-01부터 숨겨요.
// 이유: 사이트 방향이 뷰티·웰니스 뉴스레터(갓생쿠키)로 바뀌어서 결이 달라요. 기능은 지우지 않고 그대로 둬요.
// /ux, /r/[id] 주소로 직접 들어가면 지금도 열려요. 다시 보이게 하려면 true 로 바꿔요. 기록: docs/PLAN.md 맨 위.
export const UX_IN_MENU = false;
