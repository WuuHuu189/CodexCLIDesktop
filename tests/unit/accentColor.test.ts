import { describe, expect, it } from "vitest";
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT_HEX,
  contrastRatio,
  deriveAccentPalette,
  hexToRgb,
  normalizeHexColor,
} from "../../src/lib/accentColor";

describe("accent color normalization", () => {
  it("accepts 3/6 digit hex with or without a leading hash", () => {
    expect(normalizeHexColor("#09F")).toBe("#0099ff");
    expect(normalizeHexColor(" 2dd4bf ")).toBe("#2dd4bf");
    expect(normalizeHexColor("#A78BFA")).toBe("#a78bfa");
  });

  it("rejects malformed or alpha hex input", () => {
    expect(normalizeHexColor("")).toBeNull();
    expect(normalizeHexColor("#12")).toBeNull();
    expect(normalizeHexColor("#12345")).toBeNull();
    expect(normalizeHexColor("#ggg")).toBeNull();
    expect(normalizeHexColor("#11223344")).toBeNull();
  });
});

describe("accent palette derivation", () => {
  it("provides a diverse set of unique presets including the default", () => {
    expect(ACCENT_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(ACCENT_PRESETS.map((preset) => preset.hex.toLowerCase())).size).toBe(
      ACCENT_PRESETS.length,
    );
    expect(ACCENT_PRESETS.some((preset) => preset.hex.toLowerCase() === DEFAULT_ACCENT_HEX)).toBe(
      true,
    );
  });

  it("keeps accent text readable in both dark and light themes for every preset", () => {
    for (const theme of ["dark", "light"] as const) {
      const surface = hexToRgb(theme === "dark" ? "#0f141e" : "#f8f9fc");
      for (const preset of ACCENT_PRESETS) {
        const palette = deriveAccentPalette(preset.hex, theme);
        const accent = hexToRgb(palette.accent);
        expect(contrastRatio(accent, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(accent, hexToRgb(palette.onAccent))).toBeGreaterThanOrEqual(4.5);
        expect(palette.accentSoft).toContain("rgba(");
        expect(palette.accentBorder).toContain("rgba(");
      }
    }
  });

  it("automatically corrects extremes such as black and white", () => {
    const darkThemeBlack = deriveAccentPalette("#000000", "dark");
    expect(darkThemeBlack.accent).not.toBe("#000000");
    expect(
      contrastRatio(hexToRgb(darkThemeBlack.accent), hexToRgb("#0f141e")),
    ).toBeGreaterThanOrEqual(4.5);

    const lightThemeWhite = deriveAccentPalette("#ffffff", "light");
    expect(lightThemeWhite.accent).not.toBe("#ffffff");
    expect(
      contrastRatio(hexToRgb(lightThemeWhite.accent), hexToRgb("#f8f9fc")),
    ).toBeGreaterThanOrEqual(4.5);
  });
});
