import { rgbToHex, type RgbColor } from "./accentColor";

interface ColorBucket {
  score: number;
  count: number;
  r: number;
  g: number;
  b: number;
}

export function extractAccentFromPixels(
  pixels: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): string {
  if (width <= 0 || height <= 0 || pixels.length < 4) {
    return "#70a9ff";
  }

  const buckets = new Map<number, ColorBucket>();
  const pixelCount = Math.min(Math.floor(pixels.length / 4), width * height);
  for (let index = 0; index < pixelCount; index += 1) {
    const offset = index * 4;
    const alpha = pixels[offset + 3];
    if (alpha < 128) {
      continue;
    }
    const r = pixels[offset];
    const g = pixels[offset + 1];
    const b = pixels[offset + 2];
    const maximum = Math.max(r, g, b);
    const minimum = Math.min(r, g, b);
    const delta = maximum - minimum;
    const saturation = maximum === 0 ? 0 : delta / maximum;
    const value = maximum / 255;
    const lightness = (maximum + minimum) / 510;

    // Near-black and near-white pixels usually belong to borders or text and
    // make poor accent colors. Chromatic, mid-tone pixels receive more weight.
    if (value < 0.07 || lightness > 0.97) {
      continue;
    }
    const chromaWeight = 0.12 + saturation ** 1.25 * 2.1;
    const midToneWeight =
      0.35 + Math.max(0, 1 - Math.abs(lightness - 0.54) * 1.65);
    const score = chromaWeight * midToneWeight;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.score += score;
      bucket.count += 1;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
    } else {
      buckets.set(key, { score, count: 1, r, g, b });
    }
  }

  let best: ColorBucket | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.score > best.score) {
      best = bucket;
    }
  }
  if (!best || best.count === 0) {
    return "#70a9ff";
  }
  const result: RgbColor = {
    r: best.r / best.count,
    g: best.g / best.count,
    b: best.b / best.count,
  };
  return rgbToHex(result);
}

export function extractAccentFromImage(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
): string {
  const maxDimension = 96;
  const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight, 1));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    throw new Error("无法创建图片颜色分析画布。");
  }
  context.clearRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  const imageData = context.getImageData(0, 0, width, height);
  return extractAccentFromPixels(imageData.data, width, height);
}

export function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("无法读取背景图片，请确认文件格式受支持。"));
    image.src = url;
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const match = dataUrl.match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
  if (!match) {
    throw new Error("无法转换背景图片数据。");
  }
  const mime = match[1] || "application/octet-stream";
  if (!match[2]) {
    return new Blob([decodeURIComponent(match[3])], { type: mime });
  }
  let binary: string;
  try {
    binary = atob(match[3]);
  } catch {
    throw new Error("背景图片数据不是有效的 Base64。");
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mime });
}
