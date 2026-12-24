/** Calendar date in India, as YYYY-MM-DD. */
export function istDate(daysAgo = 0, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(now.getTime() - daysAgo * 86400000)
  );
}

/** Streak after completing a task today. */
export function nextStreak(current: number, lastActive: string | null, today: string, yesterday: string) {
  if (lastActive === today) return current;
  return lastActive === yesterday ? current + 1 : 1;
}
