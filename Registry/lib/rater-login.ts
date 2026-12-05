/**
 * Rater logins: a plain username and password. Firebase Auth needs an email, so each username maps to an address on
 * a reserved domain that can never receive mail (RFC 2606 ".invalid"). Raters never see it; the login pages turn the
 * username into this address before signing in.
 */
export const RATER_EMAIL_DOMAIN = "raters.akshara.invalid";

export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{1,29}$/;

/** Lower-cases and trims what was typed; returns null if it isn't a valid username (2–30 of a–z, 0–9, . _ -). */
export function cleanUsername(raw: string): string | null {
  const u = String(raw ?? "").trim().toLowerCase();
  return USERNAME_RE.test(u) ? u : null;
}

export const raterEmail = (username: string) => `${username}@${RATER_EMAIL_DOMAIN}`;

/** What to pass to Firebase for what someone typed in a login box: an email as it is, a username as its rater address. */
export const loginEmail = (typed: string) => {
  const t = typed.trim();
  return t.includes("@") ? t : raterEmail(t.toLowerCase());
};

/** A username suggested from a name: its first Latin word ("Nimal Perera" → "nimal"), or "rater" for other scripts. */
export function usernameFromName(name: string): string {
  const word = String(name ?? "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .split(/\s+/)[0];
  return word && word.length >= 2 ? word.slice(0, 24) : "rater";
}
