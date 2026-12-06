import { describe, expect, it } from "vitest";
import { counterKey, participantKey } from "@/lib/codes";

describe("writer keys are per dataset", () => {
  it("keeps the bare code in the initial dataset (no migration of older writers)", () => {
    expect(participantKey("si", "si-initial", "SI-012")).toBe("SI-012");
    expect(counterKey("si", "si-initial")).toBe("si");
  });

  it("separates the same code across datasets", () => {
    const a = participantKey("si", "si-initial", "SI-012");
    const b = participantKey("si", "ds_new", "SI-012");
    expect(b).not.toBe(a);
    expect(participantKey("si", "ds_other", "SI-012")).not.toBe(b);
    expect(counterKey("si", "ds_new")).not.toBe(counterKey("si", "si-initial"));
  });
});
