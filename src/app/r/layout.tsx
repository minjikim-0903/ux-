import type { Metadata } from "next";

// UX 검증 리포트 화면. 메인(/)은 Morph 뉴스레터라서 제목을 따로 정해요.
export const metadata: Metadata = {
  title: "UX 검증 리포트",
  description: "AI로 만든 화면의 링크를 넣으면, 유저가 어디서 왜 망설이는지 진단하고 개선안을 제안해요.",
};

export default function ReportLayout({ children }: { children: React.ReactNode }) {
  return children;
}
