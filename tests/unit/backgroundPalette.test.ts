import { describe, expect, it } from "vitest";
import {
  dataUrlToBlob,
  extractAccentFromPixels,
} from "../../src/lib/backgroundPalette";

function solidPixels(width: number, height: number, rgba: number[]): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    pixels.set(rgba, index * 4);
  }
  return pixels;
}

describe("background image palette extraction", () => {
  it("returns the dominant chromatic color", () => {
    const pixels = solidPixels(8, 6, [124, 58, 237, 255]);
    expect(extractAccentFromPixels(pixels, 8, 6)).toBe("#7c3aed");
  });

  it("prefers a vivid accent over a larger neutral area", () => {
    const width = 10;
    const height = 10;
    const pixels = solidPixels(width, height, [210, 214, 220, 255]);
    for (let index = 0; index < 32; index += 1) {
      pixels.set([20, 184, 166, 255], index * 4);
    }
    const accent = extractAccentFromPixels(pixels, width, height);
    expect(accent).toBe("#14b8a6");
  });

  it("ignores transparent and nearly black pixels", () => {
    const width = 6;
    const height = 6;
    const pixels = solidPixels(width, height, [0, 0, 0, 0]);
    pixels.set([2, 2, 2, 255], 0);
    pixels.set([244, 63, 94, 255], 4);
    expect(extractAccentFromPixels(pixels, width, height)).toBe("#f43f5e");
  });

  it("falls back to the default accent for empty input", () => {
    expect(extractAccentFromPixels(new Uint8ClampedArray(), 0, 0)).toBe("#70a9ff");
  });

  it("converts image data URLs to blobs", async () => {
    const blob = await dataUrlToBlob("data:text/plain;base64,aGVsbG8=");
    expect(await blob.text()).toBe("hello");
  });
});
