import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import pngToIco from "png-to-ico";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const svgPath = path.join(root, "build", "icon.svg");
const pngPath = path.join(root, "build", "icon-256.png");
const icoPath = path.join(root, "build", "icon.ico");
const candidates = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
].filter(Boolean);
const executablePath = candidates.find((candidate) => existsSync(candidate));

if (!executablePath) {
  throw new Error("生成图标需要 Edge 或 Chrome；请设置 PLAYWRIGHT_CHROMIUM_EXECUTABLE。");
}

const svg = await readFile(svgPath, "utf8");
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ["--disable-gpu", "--no-first-run"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 256, height: 256 },
    deviceScaleFactor: 1,
  });
  await page.setContent(
    `<style>html,body{margin:0;width:256px;height:256px;overflow:hidden;background:transparent}svg{display:block;width:256px;height:256px}</style>${svg}`,
  );
  await page.screenshot({ path: pngPath, omitBackground: true });
} finally {
  await browser.close();
}

const ico = await pngToIco(pngPath);
await writeFile(icoPath, ico);
console.log(`Generated ${path.relative(root, icoPath)} (${ico.length} bytes)`);
