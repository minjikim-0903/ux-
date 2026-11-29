// 뉴스레터 날짜는 전부 한국 시간 기준이에요.

/** 오늘 한국 날짜 "YYYY-MM-DD". */
export function kstToday(now = new Date()): string {
  return now.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
}

/** 지금 한국 시각의 '시'(0~23). */
export function kstHour(now = new Date()): number {
  return Number(now.toLocaleString("en-US", { timeZone: "Asia/Seoul", hour: "numeric", hourCycle: "h23" }));
}

/** 이 날짜 아침 9시 발송에 아직 맞출 수 있는지. 오늘이면 9시 전까지만 돼요. */
export function canStillSend(date: string, now = new Date()): boolean {
  const today = kstToday(now);
  if (date > today) return true;
  return date === today && kstHour(now) < 9;
}

/** "11월 29일 (토)" */
export function formatIssueDate(date: string): string {
  return new Date(`${date}T00:00:00+09:00`).toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short",
  });
}
