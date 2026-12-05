import { getSession } from "@/lib/auth";
import { col, getSample, getStudy } from "@/lib/data";
import { adminBucket, storageEmulated } from "@/lib/firebase/admin";

/**
 * Serves a scan only to someone allowed to see it:
 * admins, and raters with an assignment for the sample in a supported study.
 */
export async function GET(req: Request, { params }: { params: Promise<{ sampleId: string }> }) {
  const { sampleId } = await params;
  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });

  const sample = await getSample(sampleId);
  if (!sample?.imagePath) return new Response("Not found", { status: 404 });

  let allowed = session.kind === "staff" && session.user.role === "admin";
  if (!allowed && session.kind === "staff") {
    const a = await col.assignments().where("raterId", "==", session.uid).where("sampleId", "==", sampleId).get();
    const studies = await Promise.all([...new Set(a.docs.map((d) => d.get("studyId") as string))].map(getStudy));
    allowed = studies.some((study) => study !== null);
  }
  if (!allowed) return new Response("Forbidden", { status: 403 });

  // ?size=thumb serves the small preview when one exists (grids), else the full scan.
  // ?size=page serves the whole form page a paragraph was cut from (admins only).
  const size = new URL(req.url).searchParams.get("size");
  const isAdmin = session.kind === "staff" && session.user.role === "admin";
  if (size === "page" && (!isAdmin || !sample.sourcePath)) return new Response("Not found", { status: 404 });
  const path =
    size === "page" ? sample.sourcePath! : size === "thumb" && sample.thumbPath ? sample.thumbPath : sample.imagePath;
  const contentType = path === sample.thumbPath || path === sample.sourcePath ? "image/jpeg" : sample.contentType;

  // In production, hand the browser a short-lived signed URL instead of piping the scan through
  // this function (serverless platforms cap response bodies at ~4.5 MB). The path has no participant code.
  if (!storageEmulated()) {
    const [url] = await adminBucket()
      .file(path)
      .getSignedUrl({ version: "v4", action: "read", expires: Date.now() + 15 * 60 * 1000 });
    return new Response(null, {
      status: 302,
      headers: { location: url, "cache-control": "private, max-age=600" },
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
