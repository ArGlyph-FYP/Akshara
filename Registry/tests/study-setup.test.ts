import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Dataset, Sample } from "@/lib/types";

const mocks = vi.hoisted(() => ({
  assertAdmin: vi.fn(),
  getDataset: vi.fn(),
  listDatasetSamples: vi.fn(),
  writeStudy: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ assertAdmin: mocks.assertAdmin }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/public", () => ({ assignAllSamples: vi.fn() }));
vi.mock("@/lib/data", () => ({
  getDataset: mocks.getDataset,
  listDatasetSamples: mocks.listDatasetSamples,
  col: { studies: () => ({ doc: () => ({ set: mocks.writeStudy }) }) },
  db: vi.fn(),
  getStudy: vi.fn(),
  listAssignments: vi.fn(),
  listRatings: vi.fn(),
}));

import { startStudy } from "@/app/admin/_study/actions";

const dataset: Dataset = { id: "dataset-one", script: "si", name: "First visit", createdAt: 1, createdBy: "admin" };
const sample = (id: string, extra: Partial<Sample> = {}): Sample => ({
  id, script: "si", datasetId: dataset.id, participantCode: "SI-001", writerId: "writer", phase: "main", pageNo: 1,
  imagePath: `scans/${id}.jpg`, contentType: "image/jpeg", width: 100, height: 200,
  status: "qc_ok", uploadedAt: 1, uploadedBy: "admin", ...extra,
});
const input: Parameters<typeof startStudy>[0] = {
  script: "si", datasetId: dataset.id, type: "rubric", access: "accounts", title: "Main study", instructions: "",
  sampleIds: [], sampleMode: "all", perReader: null, repeatPct: 10,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertAdmin.mockResolvedValue({ user: { email: "admin@example.test" } });
  mocks.getDataset.mockResolvedValue(dataset);
  mocks.writeStudy.mockResolvedValue(undefined);
  mocks.listDatasetSamples.mockResolvedValue([
    sample("approved"), sample("uploaded", { status: "uploaded" }),
    sample("withdrawn", { status: "excluded" }), sample("rejected", { status: "rejected" }),
    sample("missing-image", { imagePath: null }),
  ]);
});

describe("creating a survey from a dataset", () => {
  it("uses all available samples from the chosen dataset", async () => {
    expect((await startStudy(input)).ok).toBe(true);
    expect(mocks.listDatasetSamples).toHaveBeenCalledWith("si", dataset.id);
    expect(mocks.writeStudy).toHaveBeenCalledWith(expect.objectContaining({
      datasetId: dataset.id, type: "rubric", sampleIds: ["approved", "uploaded"],
    }));
  });

  it("uses only individually selected samples and excludes IDs from other datasets", async () => {
    expect((await startStudy({ ...input, sampleMode: "selected", sampleIds: ["approved", "from-another-dataset", "rejected"] })).ok).toBe(true);
    expect(mocks.writeStudy).toHaveBeenCalledWith(expect.objectContaining({ sampleIds: ["approved"] }));
  });

  it("does not create a survey with an empty selection or an empty dataset", async () => {
    expect((await startStudy({ ...input, sampleMode: "selected", sampleIds: [] })).ok).not.toBe(true);
    mocks.listDatasetSamples.mockResolvedValue([]);
    expect((await startStudy(input)).ok).not.toBe(true);
    expect(mocks.writeStudy).not.toHaveBeenCalled();
  });

  it("rejects datasets from a different script and missing datasets", async () => {
    mocks.getDataset.mockResolvedValue({ ...dataset, script: "ta" });
    expect((await startStudy(input)).ok).not.toBe(true);
    mocks.getDataset.mockResolvedValue(null);
    expect((await startStudy(input)).ok).not.toBe(true);
    expect(mocks.listDatasetSamples).not.toHaveBeenCalled();
    expect(mocks.writeStudy).not.toHaveBeenCalled();
  });
});
