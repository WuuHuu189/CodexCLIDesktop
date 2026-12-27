import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outdir = path.join(root, "dist-electron");

export async function buildElectron() {
  await mkdir(outdir, { recursive: true });
  const common = {
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    sourcemap: true,
    minify: false,
    external: ["electron", "@homebridge/node-pty-prebuilt-multiarch"],
    logLevel: "info",
    absWorkingDir: root,
  };

  await Promise.all([
    build({
      ...common,
      entryPoints: [path.join(root, "electron", "main.ts")],
      outfile: path.join(outdir, "main.cjs"),
    }),
    build({
      ...common,
      entryPoints: [path.join(root, "electron", "preload.ts")],
      outfile: path.join(outdir, "preload.cjs"),
    }),
  ]);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildElectron();
}
