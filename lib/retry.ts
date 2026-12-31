/** After a failed publish: 3 tries, at least 15 then 30 minutes apart (the next publishing run after that), then it waits for a manual retry. */
export function nextAttempt(attempts: number, now: Date) {
  const n = attempts + 1;
  return n < 3
    ? { status: "scheduled" as const, attempts: n, publish_at: new Date(now.getTime() + n * 15 * 60_000).toISOString() }
    : { status: "failed" as const, attempts: n };
}
