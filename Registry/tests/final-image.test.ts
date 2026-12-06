import { describe, expect, it } from "vitest";
import { checkFinalImage, parseFinalName, readDpi } from "@/lib/final-image";

function png(dpi: number | null): Uint8Array {
  const chunks: number[][] = [];
  const chunk = (type: string, data: number[]) => [0, 0, 0, data.length, ...[...type].map((c) => c.charCodeAt(0)), ...data, 0, 0, 0, 0];
  chunks.push(chunk("IHDR", new Array(13).fill(0)));
  if (dpi != null) {
    const ppm = Math.round(dpi / 0.0254);
    const be = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    chunks.push(chunk("pHYs", [...be(ppm), ...be(ppm), 1]));
  }
  chunks.push(chunk("IDAT", [0]), chunk("IEND", []));
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunks.flat()]);
}

describe("parseFinalName", () => {
  it("reads the Research names and the Registry names", () => {
    expect(parseFinalName("SIN_001-1.png", "si")).toEqual({ code: "SI-001", script: "si", part: 1 });
    expect(parseFinalName("C:\\x\\SIN_200-2.PNG", "si")).toEqual({ code: "SI-200", script: "si", part: 2 });
    expect(parseFinalName("si-7-2.png", "si")).toEqual({ code: "SI-007", script: "si", part: 2 });
    expect(parseFinalName("TA-012_1.jpg", "ta")).toEqual({ code: "TA-012", script: "ta", part: 1 });
  });
  it("takes the script from the dataset, not the prefix in the name", () => {
    // The Tamil form prints "SI - 001" (sample index): in a Tamil dataset that is TA-001.
    expect(parseFinalName("SI-001-1.png", "ta")).toEqual({ code: "TA-001", script: "ta", part: 1 });
    expect(parseFinalName("SI_045-2.png", "ta")).toEqual({ code: "TA-045", script: "ta", part: 2 });
    expect(parseFinalName("TA-012_1.jpg", "si")).toEqual({ code: "SI-012", script: "si", part: 1 });
    expect(parseFinalName("001-2.png", "ta")).toEqual({ code: "TA-001", script: "ta", part: 2 });
  });
  it("rejects anything else", () => {
    for (const n of ["SIN_001.png", "SIN_001-3.png", "S7AW6LK.png", "SIN_001-1.gif", "notes.txt", "img20260412-1.png", "SI-000-1.png"]) {
      expect(parseFinalName(n, "ta")).toBeNull();
    }
  });
});

describe("readDpi", () => {
  it("reads 600 dpi from a PNG", () => expect(readDpi(png(600))).toBe(600));
  it("tells when the file has no dpi", () => expect(readDpi(png(null))).toBeNull());
  it("reads other values", () => expect(readDpi(png(300))).toBe(300));
});

describe("checkFinalImage", () => {
  it("passes the fixed frame at 600 dpi", () => expect(checkFinalImage({ width: 5100, height: 2550, dpi: 600 })).toEqual([]));
  it("reports every problem", () => {
    expect(checkFinalImage({ width: 2550, height: 1275, dpi: 300 })).toHaveLength(2);
    expect(checkFinalImage({ width: 5100, height: 2550, dpi: null })[0]).toMatch(/No dpi/);
  });
});
