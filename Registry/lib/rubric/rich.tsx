import { BOLD } from "./bold";

/** Rubric help text with its **bold** phrases in bold (see bold.ts). */
export function RichText({ text }: { text: string }) {
  // split() keeps the captured phrases at odd positions.
  return text.split(BOLD).map((p, i) =>
    i % 2 ? (
      <strong key={i} className="font-semibold text-foreground">
        {p}
      </strong>
    ) : (
      p
    ),
  );
}
