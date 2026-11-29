import type { Metadata } from "next";
import Link from "next/link";
import { formatIssueDate } from "@/lib/wellness/dates";
import { listPublished, type Post } from "@/lib/wellness/repo";
import { Cover } from "./cover";
import { SubscribeForm } from "./subscribe-form";

// 웰니스 레터 카드 목록. 9시에 발송된 글만 보여요.
export const revalidate = 300;
export const metadata: Metadata = {
  title: "웰니스 레터",
  description: "매일 아침 9시, 5분 안에 읽고 오늘 바로 해볼 수 있는 웰니스 이야기를 보내드려요.",
};

export default async function WellnessHome() {
  let posts: Post[] = [];
  let loadError = false;
  try {
    posts = await listPublished();
  } catch (e) {
    console.error("[wellness]", (e as Error).message);
    loadError = true;
  }

  return (
    <main className="wl-wrap">
      <header className="wl-head">
        <p className="label">매일 아침 9시</p>
        <h1>웰니스 레터</h1>
        <p className="wl-lede">5분 안에 읽고, 오늘 바로 해볼 수 있는 것 하나를 보내드려요.</p>
        <SubscribeForm />
      </header>

      {loadError ? (
        <p className="wl-empty">글을 불러오지 못했어요. 잠시 후 다시 열어주세요.</p>
      ) : posts.length === 0 ? (
        <p className="wl-empty">첫 레터를 준비하고 있어요. 구독하면 나오는 날 아침에 받아볼 수 있어요.</p>
      ) : (
        <ul className="wl-grid">
          {posts.map((p) => (
            <li key={p.id}>
              <Link href={`/wellness/${p.id}`} className="wl-card">
                <Cover cover={p.cover} />
                <div className="wl-card-body">
                  {p.publish_date && <p className="wl-date">{formatIssueDate(p.publish_date)}</p>}
                  <h2>{p.title}</h2>
                  {p.summary && <p className="wl-summary">{p.summary}</p>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
