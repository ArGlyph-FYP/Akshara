import type { Criterion, Script } from "../types";
import { plainText } from "./bold";
import { COUNT_NAMES_EN, LEVEL_NAMES_EN, CRITERIA as SI_CRITERIA, RUBRIC_VERSION as SI_RUBRIC_VERSION } from "./si";
import { CRITERIA as TA_CRITERIA, RUBRIC_VERSION as TA_RUBRIC_VERSION } from "./ta";

/**
 * The main-study criteria are fixed in code, not in the database, so every survey and export uses the same set.
 * Sinhala: rubric Sinhala version v2 with the app changes of 5 Dec 2026 and the 7 Dec pilot changes (stored as version 15):
 * A1–A5, A7, A8a, A8b on five levels (1 = Very weak … 5 = Excellent) and A6a–A6c on four place counts (0 None … 3 Many).
 * Tamil: rubric v0.5.2.2 (9 Dec 2026; same stored answers as v0.5.1.5, version 5): C1, C2, C3, C8, C6,
 * D1, D2 on five levels and C4, C5, C7 on four (until v0.5.2.2, C7 came from the lines and affected line gaps the rater wrote).
 * IDs are the keys (a1…a7, a6a…a6c, a8a, a8b, c1…c8, d1, d2), which is also how ratings store criterion scores.
 */
export const RUBRIC_VERSIONS: Record<Script, number> = { si: SI_RUBRIC_VERSION, ta: TA_RUBRIC_VERSION };
export const rubricVersionFor = (script: Script) => RUBRIC_VERSIONS[script];

/** Level names from the lowest stored value up. */
const LEVELS_LOW_FIRST = [...LEVEL_NAMES_EN].reverse();

export function rubricCriteria(script: Script): Criterion[] {
  const base = { script, rubricVersion: RUBRIC_VERSIONS[script], level: "paragraph" as const, active: true };
  if (script === "ta") {
    return TA_CRITERIA.map((c, i) => {
      const count = c.kind !== "level";
      return {
        ...base,
        id: c.key,
        key: c.key,
        labelEn: `${c.code} ${c.labelEn}`,
        labelLocal: c.label,
        description: plainText(c.lookFor),
        scaleMin: count ? 0 : 1,
        scaleMax: count ? 3 : 5,
        levels: count ? [...COUNT_NAMES_EN] : LEVELS_LOW_FIRST,
        order: i + 1,
      };
    });
  }
  return SI_CRITERIA.map((c, i) => {
    const count = c.kind === "count";
    return {
      ...base,
      id: c.key,
      key: c.key,
      labelEn: `${c.code} ${c.labelEn}`,
      labelLocal: c.label,
      description: c.lookFor,
      scaleMin: count ? 0 : 1,
      scaleMax: count ? 3 : 5,
      levels: count ? [...COUNT_NAMES_EN] : LEVELS_LOW_FIRST,
      order: i + 1,
    };
  });
}
