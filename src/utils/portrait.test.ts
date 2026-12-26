import { describe, expect, it } from "vitest";
import {
  clampPortraitOffset,
  computePortraitScaleBounds,
  MAX_PORTRAIT_SOURCE_BYTES,
  PORTRAIT_FILE_ACCEPT,
  PORTRAIT_HEIGHT,
  PORTRAIT_WIDTH,
  rgbaToBase64,
  validatePortraitFile,
} from "./portrait";

function makeFile(name: string, type: string, size: number): File {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

describe("validatePortraitFile", () => {
  it("exposes explicit image extensions and MIME types without SVG", () => {
    const tokens = PORTRAIT_FILE_ACCEPT.split(",");
    for (const ext of [".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"]) {
      expect(tokens).toContain(ext);
    }
    expect(PORTRAIT_FILE_ACCEPT.toLowerCase()).not.toContain("svg");
  });

  it("accepts standard raster image formats within size limit", () => {
    expect(
      validatePortraitFile(makeFile("hero.png", "image/png", 1024)),
    ).toBeNull();
    expect(
      validatePortraitFile(makeFile("hero.jpg", "image/jpeg", 2048)),
    ).toBeNull();
    expect(
      validatePortraitFile(makeFile("hero.webp", "image/webp", 4096)),
    ).toBeNull();
    expect(
      validatePortraitFile(makeFile("hero.gif", "image/gif", 512)),
    ).toBeNull();
    expect(
      validatePortraitFile(makeFile("hero.avif", "image/avif", 512)),
    ).toBeNull();
  });

  it("rejects SVG files by MIME type or extension", () => {
    expect(
      validatePortraitFile(makeFile("evil.svg", "image/svg+xml", 256)),
    ).toMatch(/SVG/i);
    expect(validatePortraitFile(makeFile("evil.SVG", "", 256))).toMatch(/SVG/i);
  });

  it("rejects unsupported formats, empty files and oversized files", () => {
    expect(
      validatePortraitFile(makeFile("doc.pdf", "application/pdf", 512)),
    ).toMatch(/Format/i);
    expect(validatePortraitFile(makeFile("empty.png", "image/png", 0))).toMatch(
      /vide/i,
    );
    expect(
      validatePortraitFile(
        makeFile("huge.png", "image/png", MAX_PORTRAIT_SOURCE_BYTES + 1),
      ),
    ).toMatch(/10 Mo/);
  });
});

describe("rgbaToBase64", () => {
  it("encodes arbitrary RGBA byte arrays including large buffers", () => {
    const sample = new Uint8ClampedArray([255, 0, 128, 255]);
    expect(rgbaToBase64(sample)).toBe("/wCA/w==");

    const large = new Uint8ClampedArray(20000).fill(42);
    const b64 = rgbaToBase64(large);
    expect(b64.length).toBeGreaterThan(26000);
    expect(atob(b64).length).toBe(20000);
  });
});

describe("portrait crop geometry", () => {
  it("computes cover and contain bounds for landscape, portrait and square images", () => {
    const landscape = computePortraitScaleBounds(1600, 900);
    expect(landscape.coverScale).toBeCloseTo(PORTRAIT_HEIGHT / 900, 6);
    expect(landscape.containScale).toBeCloseTo(PORTRAIT_WIDTH / 1600, 6);
    expect(landscape.containZoom).toBeLessThan(1);
    expect(landscape.minZoom).toBeLessThan(landscape.containZoom);
    expect(landscape.maxZoom).toBe(4);

    const exact = computePortraitScaleBounds(PORTRAIT_WIDTH, PORTRAIT_HEIGHT);
    expect(exact.coverScale).toBeCloseTo(1, 6);
    expect(exact.containZoom).toBeCloseTo(1, 6);
    expect(exact.minZoom).toBeCloseTo(0.5, 6);

    const square = computePortraitScaleBounds(1000, 1000);
    expect(square.coverScale).toBeCloseTo(PORTRAIT_HEIGHT / 1000, 6);
    expect(square.containScale).toBeCloseTo(PORTRAIT_WIDTH / 1000, 6);
    expect(square.containZoom).toBeCloseTo(2 / 3, 6);
  });

  it("clamps pan offset within cover and contain bounds", () => {
    const { coverScale, containZoom } = computePortraitScaleBounds(1000, 1000);
    // At zoom=1 (cover): drawW = 720, drawH = 720 -> maxOffsetX = (720-480)/2 = 120, maxOffsetY = 0
    expect(clampPortraitOffset(500, 50, 1000, 1000, coverScale, 1)).toEqual({
      offsetX: 120,
      offsetY: 0,
    });
    expect(clampPortraitOffset(-500, -50, 1000, 1000, coverScale, 1)).toEqual({
      offsetX: -120,
      offsetY: 0,
    });

    // At containZoom (480x480 inside 480x720): maxOffsetX = 0, maxOffsetY = 120
    expect(
      clampPortraitOffset(50, 500, 1000, 1000, coverScale, containZoom),
    ).toEqual({
      offsetX: 0,
      offsetY: 120,
    });
  });
});
