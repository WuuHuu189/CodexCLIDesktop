import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readdir, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const target = process.argv[2] === "dir" ? "dir" : "nsis";
const publishArgs = process.argv.slice(3);
const electronVersion = "45.8.2";
const archiveName = `electron-v${electronVersion}-win32-x64.zip`;
const archivePath = path.join(root, ".electron-dist", archiveName);

async function findFile(directory, fileName) {
  if (!existsSync(directory)) {
    return null;
  }
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const child = path.join(directory, entry.name);
    if (entry.isFile() && entry.name === fileName) {
      return child;
    }
    if (entry.isDirectory()) {
      const nested = await findFile(child, fileName);
      if (nested) {
        return nested;
      }
    }
  }
  return null;
}

async function prepareElectronArchive() {
  await mkdir(path.dirname(archivePath), { recursive: true });
  if (existsSync(archivePath) && (await stat(archivePath)).size > 100_000_000) {
    return;
  }
  const cached = await findFile(path.join(root, ".electron-cache"), archiveName);
  if (!cached) {
    const { downloadArtifact } = require("@electron/get");
    const downloaded = await downloadArtifact({
      version: electronVersion,
      artifactName: "electron",
      platform: "win32",
      arch: "x64",
      cacheRoot: path.join(root, ".electron-cache"),
    });
    await copyFile(downloaded, archivePath);
    process.stdout.write(
      `已下载 Electron ${electronVersion} 并准备离线分发包：${path.relative(root, archivePath)}\n`,
    );
    return;
  }
  await copyFile(cached, archivePath);
  process.stdout.write(`准备离线 Electron 分发包：${path.relative(root, archivePath)}\n`);
}

await prepareElectronArchive();

const builderCli = path.join(root, "node_modules", "electron-builder", "out", "cli", "cli.js");
if (!existsSync(builderCli)) {
  throw new Error("未安装 electron-builder。");
}

const result = spawnSync(
  process.execPath,
  [builderCli, "--win", target, ...publishArgs],
  {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      ELECTRON_BUILDER_CACHE:
        process.env.ELECTRON_BUILDER_CACHE ||
        path.join(root, ".electron-builder-cache"),
      ELECTRON_BUILDER_BINARIES_MIRROR:
        process.env.ELECTRON_BUILDER_BINARIES_MIRROR ||
        "https://npmmirror.com/mirrors/electron-builder-binaries/",
    },
    windowsHide: true,
  },
);

process.exit(result.status ?? 1);
