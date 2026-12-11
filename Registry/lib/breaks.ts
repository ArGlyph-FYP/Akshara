/**
 * Required rest: after every LONG_BREAK_EVERY submitted ratings (any study, unscorable included),
 * the rater must rest at least LONG_BREAK_MINUTES before the next rating is accepted. A gap of at least that long
 * between two ratings (the rater left and came back) counts as the break, so the count starts again: 40, a long
 * pause, then 10 more is no break. The server keeps the count, the last rating time and the end time on the rater's
 * user record (`ratedSinceBreak`, `lastRatedAt`, `breakUntil`), so reloading or another tab can't skip it. The short
 * optional prompt every few paragraphs is separate (BREAK_EVERY in MainRatingForm).
 */
export const LONG_BREAK_EVERY = 100;
export const LONG_BREAK_MINUTES = 30;
export const LONG_BREAK_MS = LONG_BREAK_MINUTES * 60 * 1000;

/** The parts of a rater's own user record the break uses. */
export interface BreakState {
  ratedSinceBreak?: number;
  lastRatedAt?: number | null;
  breakUntil?: number | null;
}

/** End of this rater's running break, or null when they may rate now. */
export function breakRunning(user: BreakState, now: number): number | null {
  return (user.breakUntil ?? 0) > now ? user.breakUntil! : null;
}

/**
 * What to write to this rater's record after one more rating, and the end of the break it starts (if any).
 * It reads and writes only the record it is given, so one rater's count never touches another's.
 */
export function afterRating(
  user: BreakState,
  now: number,
): { update: BreakState; breakUntil: number | null; sinceBreak: number } {
  // Away for at least a break's length since the last rating: they have rested, so this rating starts a new count.
  const rested = user.lastRatedAt != null && now - user.lastRatedAt >= LONG_BREAK_MS;
  const since = (rested ? 0 : (user.ratedSinceBreak ?? 0)) + 1;
  if (since < LONG_BREAK_EVERY) return { update: { ratedSinceBreak: since, lastRatedAt: now }, breakUntil: null, sinceBreak: since };
  const until = now + LONG_BREAK_MS;
  return { update: { ratedSinceBreak: 0, lastRatedAt: now, breakUntil: until }, breakUntil: until, sinceBreak: since };
}

/** "12:05" for the time left, rounded up to the second. */
export function formatLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
