import { sameText } from "@/lib/admin-session";

// Vercel Cron은 CRON_SECRET이 있으면 "Authorization: Bearer <CRON_SECRET>"를 붙여서 불러요.
// CRON_SECRET이 없으면 크론 주소는 아예 열리지 않아요.
export function isCronRequest(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return sameText(req.headers.get("authorization") ?? "", `Bearer ${secret}`);
}
