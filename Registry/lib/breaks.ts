/**
 * Required rest: after every LONG_BREAK_EVERY submitted ratings (any study, repeats and unscorable included),
 * the rater must rest at least LONG_BREAK_MINUTES before the next rating is accepted. The server keeps the count
 * and the end time on the rater's user record (`ratedSinceBreak`, `breakUntil`), so reloading or another tab
 * can't skip it. The short optional prompt every few paragraphs is separate (BREAK_EVERY in MainRatingForm).
 */
export const LONG_BREAK_EVERY = 50;
export const LONG_BREAK_MINUTES = 30;
export const LONG_BREAK_MS = LONG_BREAK_MINUTES * 60 * 1000;

/** "12:05" for the time left, rounded up to the second. */
export function formatLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
