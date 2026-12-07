import { redirect } from "next/navigation";
import { requireRater } from "@/lib/auth";
import { getStudy } from "@/lib/data";
import { firstPending, hasItems } from "@/lib/queue";

export default async function NextItem({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const s = await requireRater();
  const study = (await searchParams).study;
  if (study) {
    const [found, next] = await Promise.all([getStudy(study), firstPending(s.uid, study)]);
    if (!found) redirect("/rate");
    if (next) redirect(`/rate/${next.id}`);
    // Main study: a finished form ends on the thank-you screen, where the reader can ask for 10 more.
    if (await hasItems(s.uid, study)) redirect(`/rate/done?study=${study}`);
  }
  redirect("/rate");
}
