import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getStudyByPublicToken, listAssignments } from "@/lib/data";
import { formSize, isStudyRater, publicLinkOpen, raterLoginOpen, usableStudySamples } from "@/lib/public";
import { isAccountsStudy, surveyPath, type Script } from "@/lib/types";
import { surveyText } from "./i18n";
import { JoinForm } from "./JoinForm";
import { RaterLogin } from "./RaterLogin";
import { Logo } from "@/components/Logo";

/** Public survey page behind /sin/survey/{token} and /tam/survey/{token}. */
export async function SurveyPage({ script, token }: { script: Script; token: string }) {
  const study = await getStudyByPublicToken(token);
  // A link with the wrong language prefix forwards to the right one.
  if (study && study.script !== script) redirect(surveyPath(study.script, token));
  const t = surveyText(study?.script ?? script);
  if (study && isAccountsStudy(study) && raterLoginOpen(study)) {
    // Accounts study: raters sign in; one already signed in goes straight back to where they stopped.
    const session = await getSession();
    if (session && isStudyRater(study, session.uid)) {
      const mine = await listAssignments({ studyId: study.id, raterId: session.uid });
      if (mine.length) redirect(`/rate/next?study=${study.id}`);
    }
    const n = (await usableStudySamples(study)).length;
    const count = n + (study.type === "rubric" ? Math.round(n * Math.min(50, study.repeatPct ?? 0) / 100) : 0);
    return (
      <Shell>
        <RaterLogin
          token={token}
          title={study.title}
          script={study.script}
          instructions={study.instructions}
          count={count}
          signedInAs={session && !session.user.public && !isStudyRater(study, session.uid) ? session.user.displayName || session.user.email : null}
        />
      </Shell>
    );
  }
  if (!publicLinkOpen(study)) {
    return (
      <Shell>
        <h1 className="text-xl font-semibold">{t.closedTitle}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t.closedBody}</p>
      </Shell>
    );
  }
  const session = await getSession();
  if (session) {
    const mine = await listAssignments({ studyId: study.id, raterId: session.uid });
    if (mine.length) redirect(`/rate/next?study=${study.id}`);
  }
  // What one new reader will get: their share of the samples + blinded repeats.
  // Main study: one form of 10 (more can be asked for at the end).
  const usable = await usableStudySamples(study);
  const others = usable.length;
  const perReader = study.type === "rubric" ? formSize(study) : study.perReader;
  const share = perReader ? Math.min(perReader, others) : others;
  const repeats = study.type === "rubric" ? Math.round(share * Math.min(50, study.repeatPct ?? 0) / 100) : 0;
  const count = share + repeats;
  return (
    <Shell>
      <JoinForm
        token={token}
        title={study.title}
        script={study.script}
        type={study.type}
        instructions={study.instructions}
        count={count}
        signedInAs={session && !session.user.public ? session.user.displayName || session.user.email : null}
      />
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-lg px-4 py-10">
      <div className="mb-8">
        <Logo sub="University of Moratuwa" />
      </div>
      {children}
    </main>
  );
}
