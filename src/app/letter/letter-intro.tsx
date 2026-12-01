import { IntroSkip } from "./intro-skip";

// 처음 온 브라우저에서 한 번만: 봉투가 입체로 열리고 편지(글 제목)가 올라오며 글이 펼쳐져요.
// 글을 처음 클릭한 사람, 메일로 처음 들어온 사람 모두 "이 브라우저에 기록이 없으면" 보여줘요.
// - 아래 작은 스크립트가 화면을 그리기 전에 기록을 확인해요. 이미 봤거나 움직임 줄이기를 켠 사람은 바로 숨겨요.
// - 움직임은 CSS 애니메이션이라 자바스크립트가 늦어도 2.8초 뒤엔 저절로 사라져요. 글 내용은 그대로 밑에 있어요(검색엔진도 읽어요).
const SCRIPT = `try{var k='letter-intro-seen',d=document.documentElement;if(localStorage.getItem(k)||matchMedia('(prefers-reduced-motion: reduce)').matches){d.setAttribute('data-intro','off')}else{localStorage.setItem(k,String(Date.now()))}}catch(e){document.documentElement.setAttribute('data-intro','off')}`;

export function LetterIntro({ title, brand }: { title: string; brand: string }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
      <div className="letter-intro" aria-hidden="true">
        <div className="env">
          <div className="env-back" />
          <div className="env-letter">
            <p className="env-brand">{brand}</p>
            <p className="env-title">{title}</p>
            <p className="env-time">오늘 아침 9시에 도착한 쿠키 한 조각</p>
          </div>
          <div className="env-front" />
          <div className="env-flap" />
          <div className="env-seal">{brand.slice(0, 1)}</div>
        </div>
        <IntroSkip />
      </div>
    </>
  );
}
