// 미니홈피 BGM. 곡 파일을 public/bgm/ 에 넣고 아래 목록에 적으면 플레이어가 나타나요.
// 목록이 비어 있으면 플레이어는 보이지 않아요.
//
// 예) public/bgm/morning-cookie.mp3 를 넣었다면
//   { src: "/bgm/morning-cookie.mp3", title: "Morning Dough", artist: "갓생쿠키" },
//
// 파일은 mp3 권장, 곡당 5MB 이하가 좋아요 (첫 재생이 빨라요).

export type Track = { src: string; title: string; artist?: string };

export const BGM: Track[] = [];

/** 플레이어가 보이는 화면: 뉴스레터(메인, 글 상세). UX 진단 · 관리자 화면에서는 숨겨요. */
export const showBgmOn = (path: string) => path === "/" || path.startsWith("/letter");
