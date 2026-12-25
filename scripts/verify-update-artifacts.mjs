import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const metadata = JSON.parse(
  await readFile(path.join(root, "package.json"), "utf8"),
);
const version = metadata.version;
const releaseDirectory = path.join(root, "release");
const latestYmlPath = path.join(releaseDirectory, "latest.yml");
const appUpdatePath = path.join(
  releaseDirectory,
  "win-unpacked",
  "resources",
  "app-update.yml",
);

function requireFile(filePath, label) {
  if (!existsSync(filePath)) {
    throw new Error(`缺少 ${label}：${path.relative(root, filePath)}`);
  }
}

function yamlValue(text, key) {
  const match = text.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
  return match?.[1]?.trim().replace(/^['"]|['"]$/g, "") || null;
}

requireFile(latestYmlPath, "更新清单");
requireFile(appUpdatePath, "应用更新配置");

const latestYml = await readFile(latestYmlPath, "utf8");
const appUpdate = await readFile(appUpdatePath, "utf8");
const releaseNotes = await readFile(path.join(root, "release-notes.md"), "utf8");

const latestVersion = yamlValue(latestYml, "version");
const fileUrl = latestYml.match(/^\s*- url:\s*(.+)$/m)?.[1]?.trim() ?? null;
const installerName = yamlValue(latestYml, "path");
const expectedInstaller = `Codex-CLI-Desktop-${version}-x64-Setup.exe`;
const installerPath = path.join(releaseDirectory, expectedInstaller);
const blockmapPath = `${installerPath}.blockmap`;

if (latestVersion !== version) {
  throw new Error(`latest.yml 版本 ${latestVersion} 与 package.json ${version} 不一致。`);
}
if (installerName !== expectedInstaller || fileUrl !== expectedInstaller) {
  throw new Error(
    `latest.yml 资产名不一致：path=${installerName}, url=${fileUrl}, expected=${expectedInstaller}`,
  );
}
if (!releaseNotes.trimStart().startsWith(`# v${version}`)) {
  throw new Error(`release-notes.md 必须以 "# v${version}" 开头。`);
}

requireFile(installerPath, "NSIS 安装器");
requireFile(blockmapPath, "NSIS blockmap");

const installerBytes = await readFile(installerPath);
const sha512 = createHash("sha512").update(installerBytes).digest("base64");
const expectedSha512 = yamlValue(latestYml, "sha512");
if (expectedSha512 !== sha512) {
  throw new Error("latest.yml 中的 sha512 与安装器实际内容不一致。");
}

for (const requiredLine of [
  "provider: github",
  "owner: WuuHuu189",
  "repo: codex-cli-desktop",
]) {
  if (!appUpdate.includes(requiredLine)) {
    throw new Error(`app-update.yml 缺少配置：${requiredLine}`);
  }
}
if (/token\s*:/i.test(appUpdate)) {
  throw new Error("app-update.yml 不得包含 GitHub Token。");
}

const asar = require("@electron/asar");
const asarPath = path.join(
  releaseDirectory,
  "win-unpacked",
  "resources",
  "app.asar",
);
const packagedMetadata = JSON.parse(
  asar.extractFile(asarPath, "package.json").toString("utf8"),
);
if (packagedMetadata.version !== version) {
  throw new Error(
    `app.asar 版本 ${packagedMetadata.version} 与 package.json ${version} 不一致。`,
  );
}

process.stdout.write(
  `${JSON.stringify(
    {
      ok: true,
      version,
      installer: expectedInstaller,
      installerBytes: installerBytes.length,
      blockmap: path.basename(blockmapPath),
      latestYml: true,
      sha512,
      appUpdate: {
        provider: "github",
        owner: "WuuHuu189",
        repo: "codex-cli-desktop",
      },
      releaseNotes: true,
    },
    null,
    2,
  )}\n`,
);
