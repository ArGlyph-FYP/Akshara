import { getSession } from "@/lib/auth";
import { col, getSample, getStudy } from "@/lib/data";
import { adminBucket, storageEmulated } from "@/lib/firebase/admin";

/** Signed URLs start on a 3-hour boundary and last two windows (3–6 hours from when they are handed out). */
const SIGN_WINDOW_MS = 3 * 60 * 60 * 1000;

/**
 * Serves a scan only to someone allowed to see it:
 * admins, and raters with an assignment for the sample in a supported study.
 */
export async function GET(req: Request, { params }: { params: Promise<{ sampleId: string }> }) {
  const { sampleId } = await params;
  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });

  const isAdmin = session.kind === "staff" && session.user.role === "admin";
  // A rater's access check runs alongside the sample lookup (each scan request waits on both).
  const [sample, allowed] = await Promise.all([
    getSample(sampleId),
    isAdmin
      ? true
      : col
          .assignments()
          .where("raterId", "==", session.uid)
          .where("sampleId", "==", sampleId)
          .get()
          .then(async (a) => {
            const studies = await Promise.all([...new Set(a.docs.map((d) => d.get("studyId") as string))].map(getStudy));
            return studies.some((study) => study !== null);
          }),
  ]);
  if (!sample?.imagePath) return new Response("Not found", { status: 404 });
  if (!allowed) return new Response("Forbidden", { status: 403 });

  // ?size=thumb serves the small preview when one exists (grids), else the full scan.
  // ?size=page serves the whole form page a paragraph was cut from (admins only).
  const size = new URL(req.url).searchParams.get("size");
  if (size === "page" && (!isAdmin || !sample.sourcePath)) return new Response("Not found", { status: 404 });
  const path =
    size === "page" ? sample.sourcePath! : size === "thumb" && sample.thumbPath ? sample.thumbPath : sample.imagePath;
  const contentType = path === sample.thumbPath || path === sample.sourcePath ? "image/jpeg" : sample.contentType;

  // In production, hand the browser a signed URL instead of piping the scan through this function
  // (serverless platforms cap response bodies at ~4.5 MB). The path has no participant code.
  // URLs are signed for fixed time windows, so the same scan gets the same URL all window long: the browser
  // can then reuse the image it already downloaded, and keep this redirect, instead of fetching both again.
  if (!storageEmulated()) {
    const now = Date.now();
    const from = Math.floor(now / SIGN_WINDOW_MS) * SIGN_WINDOW_MS;
    const expires = from + 2 * SIGN_WINDOW_MS;
    const [url] = await adminBucket()
      .file(path)
      .getSignedUrl({ version: "v4", action: "read", accessibleAt: from, expires });
    // Kept at least 5 minutes short of the URL's expiry (always 3 h+ left), so a remembered redirect still works.
    const maxAge = Math.floor((expires - now) / 1000) - 300;
    return new Response(null, {
      status: 302,
      headers: { location: url, "cache-control": `private, max-age=${maxAge}` },
    });
  }

  const [buf] = await adminBucket().file(path).download();
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": contentType,
      "cache-control": "private, max-age=1800",
      "x-content-type-options": "nosniff",
    },
  });
}
