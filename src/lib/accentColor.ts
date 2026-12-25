export type ThemeMode = "dark" | "light";

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface AccentPreset {
  id: string;
  name: string;
  hex: string;
  description: string;
}

export interface AccentPalette {
  input: string;
  accent: string;
  accentStrong: string;
  accentSoft: string;
  accentBorder: string;
  onAccent: string;
}

export const DEFAULT_ACCENT_HEX = "#70a9ff";
export const ACCENT_STORAGE_KEY = "codex-desktop-accent";

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: "nebula", name: "星云蓝", hex: "#70A9FF", description: "默认 · 清透理性" },
  { id: "aurora", name: "极光青", hex: "#2DD4BF", description: "冷静 · 科技感" },
  { id: "emerald", name: "翡翠绿", hex: "#34D399", description: "自然 · 专注" },
  { id: "lime", name: "青柠绿", hex: "#A3E635", description: "鲜活 · 高能" },
  { id: "amber", name: "琥珀金", hex: "#F59E0B", description: "温暖 · 醒目" },
  { id: "sunset", name: "落日橙", hex: "#FB923C", description: "热烈 · 创造力" },
  { id: "rose", name: "玫瑰红", hex: "#FB7185", description: "鲜明 · 警示感" },
  { id: "sakura", name: "樱花粉", hex: "#F472B6", description: "柔和 · 灵感" },
  { id: "violet", name: "紫罗兰", hex: "#A78BFA", description: "优雅 · 想象力" },
  { id: "indigo", name: "电光靛", hex: "#818CF8", description: "深邃 · 未来感" },
  { id: "glacier", name: "冰川灰", hex: "#94A3B8", description: "克制 · 极简" },
];

export function normalizeHexColor(input: string): string | null {
  let value = input.trim();
  if (value.startsWith("#")) {
    value = value.slice(1);
  }
  if (/^[0-9a-fA-F]{3}$/.test(value)) {
    value = value
      .split("")
      .map((character) => `${character}${character}`)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(value)) {
    return null;
  }
  return `#${value.toLowerCase()}`;
}

export function hexToRgb(hex: string): RgbColor {
  const normalized = normalizeHexColor(hex) ?? DEFAULT_ACCENT_HEX;
  return {
    r: Number.parseInt(normalized.slice(1, 3), 16),
    g: Number.parseInt(normalized.slice(3, 5), 16),
    b: Number.parseInt(normalized.slice(5, 7), 16),
  };
}

export function rgbToHex(color: RgbColor): string {
  const channel = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(color.r)}${channel(color.g)}${channel(color.b)}`;
}

export function mixRgb(from: RgbColor, to: RgbColor, amountOfTarget: number): RgbColor {
  const amount = Math.max(0, Math.min(1, amountOfTarget));
  return {
    r: from.r + (to.r - from.r) * amount,
    g: from.g + (to.g - from.g) * amount,
    b: from.b + (to.b - from.b) * amount,
  };
}

function linearChannel(value: number): number {
  const normalized = value / 255;
  return normalized <= 0.04045
    ? normalized / 12.92
    : ((normalized + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color: RgbColor): number {
  return (
    0.2126 * linearChannel(color.r) +
    0.7152 * linearChannel(color.g) +
    0.0722 * linearChannel(color.b)
  );
}

export function contrastRatio(first: RgbColor, second: RgbColor): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

function ensureReadableAccent(base: RgbColor, theme: ThemeMode): RgbColor {
  const surface = hexToRgb(theme === "dark" ? "#0f141e" : "#f8f9fc");
  const correctionTarget = hexToRgb(theme === "dark" ? "#ffffff" : "#050812");
  let candidate = { ...base };
  for (let step = 0; step < 28 && contrastRatio(candidate, surface) < 4.5; step += 1) {
    candidate = mixRgb(candidate, correctionTarget, 0.09);
  }
  return candidate;
}

export function deriveAccentPalette(hex: string, theme: ThemeMode): AccentPalette {
  const input = normalizeHexColor(hex) ?? DEFAULT_ACCENT_HEX;
  const rgb = ensureReadableAccent(hexToRgb(input), theme);
  const accent = rgbToHex(rgb);
  const white = hexToRgb("#ffffff");
  const darkInk = hexToRgb("#07101e");
  const onAccent =
    contrastRatio(rgb, white) >= contrastRatio(rgb, darkInk) ? "#ffffff" : "#07101e";
  return {
    input,
    accent,
    accentStrong: accent,
    accentSoft: `rgba(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)}, ${
      theme === "dark" ? 0.14 : 0.1
    })`,
    accentBorder: `rgba(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)}, ${
      theme === "dark" ? 0.4 : 0.32
    })`,
    onAccent,
  };
}

export function applyAccentPalette(
  root: HTMLElement,
  hex: string,
  theme: ThemeMode,
): AccentPalette {
  const palette = deriveAccentPalette(hex, theme);
  root.style.setProperty("--accent", palette.accent);
  root.style.setProperty("--accent-strong", palette.accentStrong);
  root.style.setProperty("--accent-soft", palette.accentSoft);
  root.style.setProperty("--accent-border", palette.accentBorder);
  root.style.setProperty("--on-accent", palette.onAccent);
  return palette;
}
