// 관리자 로그인 쿠키. 비밀번호 자체는 쿠키에 넣지 않고, 비밀번호로 만든 서명(HMAC)만 넣어요.
// 비밀번호(ADMIN_PASSWORD)를 바꾸면 기존 쿠키는 자동으로 무효가 돼요.
// middleware(엣지)와 API(노드) 양쪽에서 쓰려고 Web Crypto만 써요.

export const ADMIN_COOKIE = "admin_session";
export const ADMIN_COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7일

export async function adminToken(password: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode("ux-admin-session-v1"));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** API 요청이 로그인한 관리자에게서 왔는지. middleware는 /admin 화면만 잠그니까 /api/admin/*는 이걸로 확인해요. */
export async function isAdminRequest(req: Request): Promise<boolean> {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return false;
  const cookie = req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${ADMIN_COOKIE}=`))?.slice(ADMIN_COOKIE.length + 1) ?? "";
  return !!cookie && sameText(cookie, await adminToken(password));
}

/** 글자를 끝까지 다 비교해서, 응답 시간으로 값을 추측하지 못하게 해요. */
export function sameText(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
