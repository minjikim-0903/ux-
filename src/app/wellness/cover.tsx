import { safeCover, type Cover as CoverData } from "@/lib/wellness/schema";

/** AI가 고른 이모지와 두 색으로 만든 카드 표지. 이상한 값은 기본 표지로 바꿔요. */
export function Cover({ cover, large }: { cover: CoverData | null; large?: boolean }) {
  const c = safeCover(cover);
  return (
    <div className={`wl-cover${large ? " lg" : ""}`} style={{ background: `linear-gradient(135deg, ${c.from}, ${c.to})` }} aria-hidden="true">
      <span>{c.emoji}</span>
    </div>
  );
}
