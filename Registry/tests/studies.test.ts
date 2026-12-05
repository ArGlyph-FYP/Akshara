import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Study } from "@/lib/types";

const records = vi.hoisted(() => new Map<string, Record<string, Record<string, unknown>>>());

vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase/admin", () => ({
  adminDb: () => ({
    collection: (name: string) => {
      const docs = Object.entries(records.get(name) ?? {}).map(([id, data]) => ({ id, data: () => data }));
      const query = (rows: typeof docs) => ({
        where: (field: string, _operator: string, value: unknown) => query(rows.filter((d) => d.data()[field] === value)),
        limit: (count: number) => query(rows.slice(0, count)),
        get: async () => ({ docs: rows }),
        count: () => ({ get: async () => ({ data: () => ({ count: rows.length }) }) }),
      });
      return {
        ...query(docs),
        doc: (id: string) => ({ get: async () => ({ id, data: () => records.get(name)?.[id] }) }),
      };
    },
  }),
}));

import { getStudy, getStudyByPublicToken, listDatasetSamples, listRatings, listStudies } from "@/lib/data";
import { assignAllSamples, assignNextBatch, assignPublicReader, publicLinkOpen, raterLoginOpen } from "@/lib/public";
import { loadSurveyList } from "@/app/admin/_study/load";

beforeEach(() => {
  records.clear();
  records.set("studies", {
    main: { type: "rubric", script: "si", title: "Main study", sampleIds: [], publicToken: "main-link", createdAt: 2 },
    retired: { type: "retired", script: "si", publicToken: "old-link", createdAt: 3 },
    missingType: { script: "si", publicToken: "invalid-link", createdAt: 4 },
  });
  records.set("ratings", {
    main: { studyId: "main", studyType: "rubric", script: "si" },
    retired: { studyId: "retired", studyType: "retired", script: "si" },
  });
  records.set("datasets", {
    "si-initial": { script: "si", name: "Initial dataset", createdAt: 0 },
    "second-visit": { script: "si", name: "Second visit", createdAt: 1 },
  });
});

describe("main-study data boundaries", () => {
  it("lists surveys across datasets with each survey's own dataset name", async () => {
    records.get("studies")!.second = { type: "rubric", script: "si", title: "Second survey", datasetId: "second-visit", sampleIds: [], createdAt: 5 };
    const surveys = await loadSurveyList("si");
    expect(surveys.map((survey) => ({ id: survey.id, dataset: survey.dataset.name }))).toEqual([
      { id: "second", dataset: "Second visit" }, { id: "main", dataset: "Initial dataset" },
    ]);
  });

  it("keeps dataset samples separate, including scans uploaded before datasets existed", async () => {
    records.set("samples", {
      old: { script: "si", participantCode: "SI-001", pageNo: 1 },
      initial: { script: "si", datasetId: "si-initial", participantCode: "SI-002", pageNo: 1 },
      second: { script: "si", datasetId: "second-visit", participantCode: "SI-001", pageNo: 1 },
      tamil: { script: "ta", datasetId: "ta-initial", participantCode: "TA-001", pageNo: 1 },
    });
    expect((await listDatasetSamples("si", "si-initial")).map((sample) => sample.id)).toEqual(["old", "initial"]);
    expect((await listDatasetSamples("si", "second-visit")).map((sample) => sample.id)).toEqual(["second"]);
  });

  it("lists only supported surveys and ratings, including script-filtered lists", async () => {
    expect((await listStudies()).map((s) => s.id)).toEqual(["main"]);
    expect((await listStudies("si")).map((s) => s.id)).toEqual(["main"]);
    expect(await listStudies("ta")).toEqual([]);
    expect((await listRatings()).map((r) => r.id)).toEqual(["main"]);
  });

  it("makes retired survey IDs and saved public links unavailable", async () => {
    expect((await getStudy("main"))?.id).toBe("main");
    expect((await getStudyByPublicToken("main-link"))?.id).toBe("main");
    expect(await getStudy("retired")).toBeNull();
    expect(await getStudyByPublicToken("old-link")).toBeNull();
    expect(await getStudyByPublicToken("invalid-link")).toBeNull();
    expect(await getStudy("nonexistent")).toBeNull();
  });

  it("keeps link and account access available only for main-study surveys", () => {
    const study = { type: "rubric", open: true, publicOpen: true, publicToken: "link" } as Study;
    const retired = { ...study, type: "retired" } as unknown as Study;
    expect(publicLinkOpen(study)).toBe(true);
    expect(raterLoginOpen({ ...study, access: "accounts" })).toBe(true);
    expect(publicLinkOpen(retired)).toBe(false);
    expect(raterLoginOpen({ ...retired, access: "accounts" })).toBe(false);
  });

  it("never hands out more work for a retired survey", async () => {
    const retired = { id: "retired", type: "retired" } as unknown as Study;
    await expect(assignPublicReader(retired, "rater")).rejects.toThrow("Study not found");
    await expect(assignNextBatch(retired, "rater")).rejects.toThrow("Study not found");
    await expect(assignAllSamples(retired, "rater")).rejects.toThrow("Study not found");
  });
});
