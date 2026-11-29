import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 브라우저 바이너리를 번들에 넣지 않도록 서버 외부 패키지로 둬요.
  serverExternalPackages: ["playwright", "playwright-core"],
  // 뉴스레터 주소가 /wellness → /letter로 바뀌었어요. 예전 링크도 열리게 옮겨줘요.
  async redirects() {
    return [
      { source: "/wellness", destination: "/letter", permanent: true },
      { source: "/wellness/:path*", destination: "/letter/:path*", permanent: true },
      { source: "/admin/wellness/:path*", destination: "/admin/letter/:path*", permanent: true },
    ];
  },
};

export default nextConfig;
