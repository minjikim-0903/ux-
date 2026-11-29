import type { Metadata } from "next";

// AI UX 검증 서비스. 메인(/)은 Morph 뉴스레터라서 이 서비스는 /ux에 있어요.
export const metadata: Metadata = {
  title: "UX 검증 리포트",
  description: "AI로 만든 화면의 링크를 넣으면, 유저가 어디서 왜 망설이는지 진단하고 개선안을 제안해요.",
};

export default function UxLayout({ children }: { children: React.ReactNode }) {
  return children;
}
