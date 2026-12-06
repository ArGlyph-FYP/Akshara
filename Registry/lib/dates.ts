/**
 * Dates shown in the admin pages. The page is rendered once on the server and again in the browser, so the format
 * can't depend on either machine's locale or time zone, or React reports a hydration mismatch (the server printed
 * "12/6/2026", an en-GB browser "06/12/2026"). Fixed to en-GB wording in Sri Lanka time, where the study runs.
 */
const TIME_ZONE = "Asia/Colombo";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TIME_ZONE });
const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TIME_ZONE,
});

/** "6 Dec 2026" */
export const formatDate = (t: number) => dateFormat.format(t);

/** "6 Dec, 14:30" */
export const formatDateTime = (t: number) => dateTimeFormat.format(t);
