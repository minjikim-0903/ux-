import type { Metadata } from "next";
import Link from "next/link";
import { findByToken } from "@/lib/wellness/repo";
import { TokenAction } from "../token-action";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "구독 해지 · 웰니스 레터", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ token?: string }> };
const UUID = /^[0-9a-f-]{36}$/i;

export default async function Unsubscribe({ searchParams }: Props) {
  const token = (await searchParams).token ?? "";
  const sub = UUID.test(token) ? await findByToken(token).catch(() => null) : null;

  return (
    <main className="hero">
      <h1>구독 해지</h1>
      {!sub ? (
        <p className="wl-lede">해지 링크가 올바르지 않아요. 메일 맨 아래 링크로 다시 들어와주세요.</p>
      ) : !sub.is_subscribed ? (
        <p className="wl-lede">이미 해지됐어요. 더 이상 메일을 보내지 않아요.</p>
      ) : (
        <>
          <p className="wl-lede">{sub.email}로 보내던 웰니스 레터를 그만 받을까요?</p>
          <TokenAction
            token={token}
            endpoint="/api/wellness/unsubscribe"
            label="구독 해지하기"
            busyLabel="해지 중…"
            doneText="해지했어요. 이제 메일을 보내지 않아요."
          />
        </>
      )}
      <Link href="/wellness" className="link-btn">웰니스 레터로 가기</Link>
    </main>
  );
}
