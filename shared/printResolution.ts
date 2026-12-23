/**
 * Effective print resolution of a picture on a page, and plain-words advice
 * when it is too low. Used by the page editor and the "Check your book" list.
 * Warnings only: nothing here stops a book from being sent.
 */

export type PrintSize = "A4" | "A3";
export type ResolutionLevel = "ok" | "soft" | "blurry";

/** Below this the picture may look soft in print. */
export const SOFT_BELOW_DPI = 150;
/** Below this it will look blurry. */
export const BLURRY_BELOW_DPI = 100;

const MM_PER_INCH = 25.4;

/** Pages print landscape (the editor's canvas is landscape too), in millimetres. */
export const PAGE_SIZE_MM: Record<PrintSize, { width: number; height: number }> = {
  A4: { width: 297, height: 210 },
  A3: { width: 420, height: 297 },
};

/**
 * How much of the page one picture takes in each layout, as fractions of the
 * page's width and height. Freeform uses the block's own position instead.
 */
export const LAYOUT_IMAGE_AREA: Record<string, { w: number; h: number }> = {
  "full image": { w: 1, h: 1 },
  "two-up": { w: 0.5, h: 1 },
  "story spread": { w: 0.6, h: 1 },
  collage: { w: 0.45, h: 0.5 },
  comic: { w: 1 / 3, h: 0.6 },
  dedication: { w: 0.4, h: 0.4 },
};

/**
 * "fill": a photo fills its frame, so the frame's tighter side sets the resolution.
 * "whole": a child's drawing is always shown whole, never cropped, so it is
 * scaled to fit inside the frame.
 */
export type FitMode = "fill" | "whole";

export function fitModeFor(assetKind: string | null | undefined): FitMode {
  return assetKind === "illustration" ? "whole" : "fill";
}

export function imageAreaMm(input: { printSize: PrintSize; layout: string; position?: { w: number; h: number } | null }) {
  const page = PAGE_SIZE_MM[input.printSize] ?? PAGE_SIZE_MM.A4;
  const area = input.layout === "freeform" && input.position
    ? { w: input.position.w / 100, h: input.position.h / 100 }
    : LAYOUT_IMAGE_AREA[input.layout] ?? LAYOUT_IMAGE_AREA["full image"];
  return { width: page.width * area.w, height: page.height * area.h };
}

export function effectiveDpi(pixels: { width: number; height: number }, areaMm: { width: number; height: number }, fit: FitMode) {
  if (pixels.width <= 0 || pixels.height <= 0 || areaMm.width <= 0 || areaMm.height <= 0) return 0;
  const across = pixels.width / (areaMm.width / MM_PER_INCH);
  const down = pixels.height / (areaMm.height / MM_PER_INCH);
  return Math.round(fit === "fill" ? Math.min(across, down) : Math.max(across, down));
}

export function resolutionLevel(dpi: number): ResolutionLevel {
  if (dpi < BLURRY_BELOW_DPI) return "blurry";
  if (dpi < SOFT_BELOW_DPI) return "soft";
  return "ok";
}

export type ResolutionCheck = { dpi: number; level: ResolutionLevel; summary: string; fix: string };

export function checkPrintResolution(input: { width: number | null | undefined; height: number | null | undefined; assetKind?: string | null; printSize: PrintSize; layout: string; position?: { w: number; h: number } | null }): ResolutionCheck | null {
  if (!input.width || !input.height) return null; // size unknown (older upload): say nothing
  const fit = fitModeFor(input.assetKind);
  const dpi = effectiveDpi({ width: input.width, height: input.height }, imageAreaMm(input), fit);
  const level = resolutionLevel(dpi);
  const drawing = fit === "whole";
  const summary = level === "blurry" ? "Will look blurry in print" : level === "soft" ? "May look soft in print" : "Sharp enough to print";
  const fix = level === "ok"
    ? ""
    : drawing
      ? "Use a layout with smaller pictures, or photograph the drawing again closer up, in daylight."
      : "Use a layout with smaller pictures, or the original photo from your phone.";
  return { dpi, level, summary, fix };
}
