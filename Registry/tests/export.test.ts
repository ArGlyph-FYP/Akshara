import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";
import { buildExport, buildManifest, type ExportData, type ExportOptions } from "@/lib/export";
import type { Participant, Rating, Sample, Study } from "@/lib/types";

const participant = (code: string, status: Participant["status"] = "active"): Participant => ({
  code,
  script: code.startsWith("SI") ? "si" : "ta",
  phase: "main",
  consentReceivedAt: 1,
  consentVerifiedBy: "a@x",
  status,
  withdrawnAt: null,
  writerId: `w_${code.toLowerCase().replace("-", "")}x`,
  notes: "",
  createdAt: 1,
});

const sample = (id: string, code: string, extra: Partial<Sample> = {}): Sample => ({
  id,
  participantCode: code,
  writerId: participant(code).writerId,
  script: code.startsWith("SI") ? "si" : "ta",
  phase: "main",
  pageNo: 1,
  imagePath: `scans/x/${id}.jpg`,
  contentType: "image/jpeg",
  width: 1000,
  height: 2000,
  status: "qc_ok",
  uploadedAt: 1,
  uploadedBy: "a@x",
  ...extra,
});

const rating = (id: string, sampleId: string, extra: Partial<Rating> = {}): Rating => ({
  id,
  studyId: "st_rubric",
  studyType: "rubric",
  assignmentId: `a_${id}`,
  raterId: "uid1",
  sampleId,
  script: "si",
  kind: "normal",
  overall: 5,
  legibility: 4,
  criterionScores: { c1: 3 },
  regions: [{ criterionId: "c1", x: 0.1, y: 0.2, w: 0.5, h: 0.1, note: "uneven" }],
  comment: "",
  durationMs: 1000,
  rubricVersion: 1,
  submittedAt: 2,
  ...extra,
});

const data: ExportData = {
  participants: [participant("SI-001"), participant("SI-002", "withdrawn"), participant("TA-001")],
  samples: [
    sample("s1", "SI-001"),
    sample("s2", "SI-002", { status: "excluded" }),
    sample("s3", "TA-001"),
    sample("s4", "SI-001", { pageNo: 2, status: "uploaded" }),
    sample("p1", "SI-001", { phase: "pilot", status: "uploaded" }),
  ],
  ratings: [
    rating("r1", "s1", { decoration: "present_ok", alterations: "1-2", batch: 1, position: 3 }),
    rating("r2", "s2"),
    rating("r3", "s3", { script: "ta" }),

  ],
  criteria: [
    { id: "c1", script: "si", rubricVersion: 1, key: "baseline", labelEn: "Baseline", labelLocal: "", description: "", level: "line", scaleMin: 1, scaleMax: 5, active: true, order: 1 },
  ],
  raterAliases: { uid1: "R01" },
  raterInfo: { uid1: { source: "public", firstLanguage: true, ageGroup: "25-34", age: 29, occupation: "Teacher" } },
  studies: [
    { id: "st_rubric", script: "si", type: "rubric", title: "Main round", instructions: "", sampleIds: ["s1", "s3"], open: true, overallScale: { min: 1, max: 7 }, legibilityScale: { min: 1, max: 5 }, rubricVersion: 1, createdAt: 1 },
  ],
};

const opts: ExportOptions = { scripts: ["si", "ta"], phases: ["main"], qcOnly: true, mode: "public" };

describe("buildExport", () => {
  it("public mode never contains participant codes or rater uids", () => {
    const b = buildExport(data, opts);
    const all = Object.values(b.files).join("\n");
    expect(all).not.toMatch(/\b(SI|TA)-\d{3}\b/);
    expect(all).not.toContain("uid1");
    expect(all).not.toContain("reader1");
    expect(all).toContain("R01");
  });

  it("internal mode includes codes", () => {
    const b = buildExport(data, { ...opts, mode: "internal" });
    expect(b.files["samples.csv"]).toContain("SI-001");
  });

  it("excludes withdrawn participants and non-approved samples", () => {
    const b = buildExport(data, opts);
    expect(b.images.map((i) => i.sampleId).sort()).toEqual(["s1", "s3"]);
    expect(b.counts.ratings).toBe(2);
    expect(b.files["ratings.csv"]).not.toContain("r2");
    const loose = buildExport(data, { ...opts, qcOnly: false });
    expect(loose.images.map((i) => i.sampleId).sort()).toEqual(["s1", "s3", "s4"]);
  });

  it("treats the same code in another dataset as a different writer (withdrawal doesn't carry over)", () => {
    // SI-002 withdrew in the initial dataset; a different SI-002 in a new dataset is unaffected.
    const withNew = { ...data, samples: [...data.samples, sample("n2", "SI-002", { datasetId: "ds_new" })] };
    const ids = buildExport(withNew, opts).images.map((i) => i.sampleId);
    expect(ids).toContain("n2");
    expect(ids).not.toContain("s2");
    // And a withdrawal recorded in the new dataset only affects that dataset.
    const withdrawnNew = { ...withNew, participants: [...withNew.participants, { ...participant("SI-001", "withdrawn"), datasetId: "ds_new" }, ] };
    const both = { ...withdrawnNew, samples: [...withdrawnNew.samples, sample("n1", "SI-001", { datasetId: "ds_new" })] };
    const out = buildExport(both, opts).images.map((i) => i.sampleId);
    expect(out).toContain("s1");
    expect(out).not.toContain("n1");
  });

  it("filters by script and phase", () => {
    expect(buildExport(data, { ...opts, scripts: ["ta"] }).images.map((i) => i.sampleId)).toEqual(["s3"]);
    expect(buildExport(data, { ...opts, phases: ["pilot"], qcOnly: false }).images.map((i) => i.sampleId)).toEqual(["p1"]);
  });

  it("filters by dataset (older scans without one belong to the initial dataset)", () => {
    const withNew = { ...data, samples: [...data.samples, sample("n1", "SI-001", { datasetId: "ds_new" })] };
    const ids = (datasets?: string[]) => buildExport(withNew, { ...opts, datasets }).images.map((i) => i.sampleId).sort();
    expect(ids()).toEqual(["n1", "s1", "s3"]);
    expect(ids([])).toEqual(["n1", "s1", "s3"]);
    expect(ids(["si-initial"])).toEqual(["s1"]);
    expect(ids(["ds_new"])).toEqual(["n1"]);
    expect(ids(["si-initial", "ta-initial"])).toEqual(["s1", "s3"]);
    expect(buildExport(withNew, { ...opts, datasets: ["ds_new"] }).files["samples.csv"]).toContain("ds_new");
  });

  it("writes main-study flags, form and block columns", () => {
    const csv = buildExport(data, opts).files["ratings.csv"];
    const [head, ...rows] = csv.trim().split("\n");
    const cols = head.split(",");
    const r1 = rows.find((r) => r.startsWith("r1,"))!.split(",");
    const at = (c: string) => r1[cols.indexOf(c)];
    expect(at("decoration")).toBe("present_ok");
    expect(at("alterations")).toBe("1-2");
    expect(at("batch")).toBe("1");
    expect(at("block")).toBe("1");
    expect(at("position")).toBe("3");
  });

  it("keeps exact age and occupation out of public exports", () => {
    expect(buildExport(data, opts).files["raters.csv"]).not.toContain("Teacher");
    const internal = buildExport(data, { ...opts, mode: "internal" }).files["raters.csv"];
    expect(internal).toContain("Teacher");
    expect(internal).toContain("29");
  });

  it("converts regions to COCO pixel boxes", () => {
    const coco = JSON.parse(buildExport(data, opts).files["regions.json"]);
    const ann = coco.annotations.find((a: { rating_id: string }) => a.rating_id === "r1");
    expect(ann.bbox).toEqual([100, 400, 500, 200]);
    expect(coco.categories[0].name).toBe("baseline");
    expect(coco.images.find((i: { id: number }) => i.id === ann.image_id).sample_id).toBe("s1");
  });

  it("excludes retired study types and their ratings from every export", () => {
    // Firestore may still contain records created before a study type was removed.
    const legacyRating = { ...rating("retired-rating", "s1"), studyId: "retired-study", studyType: "retired" } as unknown as Rating;
    const legacyStudy = { ...data.studies[0], id: "retired-study", type: "retired" } as unknown as Study;
    const mixed = { ...data, ratings: [...data.ratings, legacyRating], studies: [...data.studies, legacyStudy] };
    const build = buildExport(mixed, opts);
    expect(build.counts.ratings).toBe(2);
    expect(Object.values(build.files).join("\n")).not.toContain("retired-study");
    expect(Object.values(build.files).join("\n")).not.toContain("retired-rating");
    expect(JSON.parse(build.files["regions.json"]).annotations).toHaveLength(2);
    expect(Object.keys(build.files).sort()).toEqual([
      "criteria.json", "criterion_scores.csv", "raters.csv", "ratings.csv", "regions.json", "samples.csv", "studies.json",
    ]);
  });

  it("lists main-study surveys", () => {
    const studies = JSON.parse(buildExport(data, opts).files["studies.json"]);
    expect(studies.map((s: { type: string }) => s.type)).toEqual(["rubric"]);
  });

  it("manifest records counts and hashes", () => {
    const b = buildExport(data, opts);
    const m = JSON.parse(buildManifest(opts, b, { "images/s1.jpg": "abc" }, { si: 1, ta: 1 }, 0));
    expect(m.counts.samples).toBe(2);
    expect(m.image_sha256["images/s1.jpg"]).toBe("abc");
  });
});

describe("toCsv", () => {
  it("escapes and adds a BOM", () => {
    const csv = toCsv(["a", "b"], [{ a: "x,y", b: "line\nbreak" }, { a: null, b: 3 }]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"x,y","line\nbreak"');
    expect(csv).toContain(",3\r\n");
  });
});
