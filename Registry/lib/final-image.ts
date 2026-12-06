import { normaliseCode } from "./codes";
import type { Script } from "./types";

/**
 * Final paragraph images (display_v2 from the Research pipeline). They arrive already cut, so the Registry
 * only checks them: file name, 600 dpi, and the fixed frame size. No cutting happens here.
 */
export const FINAL_DPI = 600;
export const FINAL_FRAME = { width: 5100, height: 2550 } as const;
const DPI_TOLERANCE = 1;

export interface FinalName {
  code: string;
  script: Script;
  /** Paragraph number: 1 = upper, 2 = lower. */
  part: number;
}

/**
 * Reads the writer number and paragraph from `SIN_001-1.png`, `SI-001-1.png`, `TA-012-2.png` or `012-2.png` (case and
 * separators don't matter). The prefix in the name is ignored: the dataset being uploaded to decides the script, so
 * `SI-001-1.png` (the Tamil form prints "SI - 001", sample index) uploaded to a Tamil dataset is TA-001.
 */
export function parseFinalName(filename: string, script: Script): FinalName | null {
  const base = filename.split(/[\\/]/).pop() ?? filename;
  const m = base.match(/^(?:(?:SIN|SI|TA)[-_ ]?)?(\d{1,4})[-_ ]([12])\.(png|jpe?g)$/i);
  if (!m) return null;
  const code = normaliseCode(`${script === "ta" ? "TA" : "SI"}-${m[1]}`);
  return code && code.number >= 1 ? { code: code.code, script: code.script, part: Number(m[2]) } : null;
}

/** Pixels per inch stored in a PNG (pHYs chunk) or JPEG (JFIF density); null when the file doesn't say. */
export function readDpi(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length > 8 && view.getUint32(0) === 0x89504e47) {
    let i = 8;
    while (i + 12 <= bytes.length) {
      const len = view.getUint32(i);
      const type = String.fromCharCode(...bytes.subarray(i + 4, i + 8));
      if (type === "pHYs" && len >= 9) {
        if (view.getUint8(i + 16) !== 1) return null; // unit unknown: not a real density
        const x = view.getUint32(i + 8);
        const y = view.getUint32(i + 12);
        return x === y ? Math.round(x * 0.0254) : null;
      }
      if (type === "IDAT" || type === "IEND") return null; // pHYs must come before the image data
      i += 12 + len;
    }
    return null;
  }
  if (bytes.length > 18 && view.getUint16(0) === 0xffd8 && view.getUint16(2) === 0xffe0 && view.getUint8(11) === 1 /* JFIF, units: dpi */) {
    const x = view.getUint16(12);
    return x === view.getUint16(14) && x > 0 ? x : null;
  }
  return null;
}

/** Problems with one image, as plain sentences; empty when it passes. */
export function checkFinalImage(img: { width: number; height: number; dpi: number | null }): string[] {
  const out: string[] = [];
  if (img.dpi == null) out.push(`No dpi stored in the file (needs ${FINAL_DPI})`);
  else if (Math.abs(img.dpi - FINAL_DPI) > DPI_TOLERANCE) out.push(`${img.dpi} dpi (needs ${FINAL_DPI})`);
  if (img.width !== FINAL_FRAME.width || img.height !== FINAL_FRAME.height) {
    out.push(`${img.width}×${img.height} px (needs ${FINAL_FRAME.width}×${FINAL_FRAME.height})`);
  }
  return out;
}
