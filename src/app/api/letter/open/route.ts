import { isUuid, recordEmailEvents } from "@/lib/letter/repo";

// 메일 "열어봄" 기록: 메일 속 보이지 않는 1px 그림이 이 주소를 불러요.
// 메일 앱이 그림을 미리 받아두거나(애플 메일 보호) 그림을 막으면(일부 회사 메일) 정확하지 않을 수 있어요.
const GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const p = q.get("p"), s = q.get("s");
  if (isUuid(p) && isUuid(s)) await recordEmailEvents([{ post_id: p, subscriber_id: s, kind: "open" }]).catch(() => {});
  return new Response(GIF, { headers: { "content-type": "image/gif", "cache-control": "no-store, max-age=0" } });
}
