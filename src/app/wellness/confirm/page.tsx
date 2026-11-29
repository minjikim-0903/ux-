import type { Metadata } from "next";
import Link from "next/link";
import { findByConfirmToken } from "@/lib/wellness/repo";
import { TokenAction } from "../token-action";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "구독 확인 · 웰니스 레터", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ token?: string }> };
const UUID = /^[0-9a-f-]{36}$/i;

export default async function Confirm({ searchParams }: Props) {
  const token = (await searchParams).token ?? "";
  const sub = UUID.test(token) ? await findByConfirmToken(token).catch(() => null) : null;

  return (
    <main className="hero">
      <h1>구독 확인</h1>
      {!sub ? (
        <p className="wl-lede">이미 확인했거나, 지난 확인 링크예요. 구독이 안 됐다면 다시 신청해주세요.</p>
      ) : (
        <>
          <p className="wl-lede">{sub.email}로 매일 아침 9시에 웰니스 레터를 받을까요?</p>
          <TokenAction
            token={token}
            endpoint="/api/wellness/confirm"
            label="구독 확인하기"
            busyLabel="확인 중…"
            doneText="구독했어요. 다음 아침 9시에 첫 레터가 도착해요."
          />
        </>
      )}
      <Link href="/wellness" className="link-btn">웰니스 레터로 가기</Link>
    </main>
  );
}
