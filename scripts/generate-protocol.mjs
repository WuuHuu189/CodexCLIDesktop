import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const codexHome = process.env.CODEX_HOME || path.join(process.env.USERPROFILE || os.homedir(), ".codex");
const executableName = process.platform === "win32" ? "codex.exe" : "codex";

function versionFromName(name) {
  return name.match(/(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/)?.[1] ?? "0.0.0";
}

function compareVersions(a, b) {
  const left = versionFromName(a).split("-")[0].split(".").map(Number);
  const right = versionFromName(b).split("-")[0].split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (left[index] || 0) - (right[index] || 0);
    if (difference) {
      return difference;
    }
  }
  return versionFromName(a).localeCompare(versionFromName(b));
}

async function locateBinary() {
  const directCandidates = [
    process.env.CODEX_BIN,
    path.join(codexHome, "packages", "standalone", "current", "bin", executableName),
    path.join(codexHome, "packages", "app-server-daemon", "current", "bin", executableName),
  ].filter(Boolean);

  for (const candidate of directCandidates) {
    if (existsSync(candidate)) {
      return path.resolve(candidate);
    }
  }

  for (const packageName of ["standalone", "app-server-daemon"]) {
    const releases = path.join(codexHome, "packages", packageName, "releases");
    if (!existsSync(releases)) {
      continue;
    }
    const entries = (await readdir(releases)).sort((a, b) => compareVersions(b, a));
    for (const entry of entries) {
      const candidate = path.join(releases, entry, "bin", executableName);
      if (existsSync(candidate)) {
        return candidate;
      }
    }
  }

  throw new Error("未找到 Codex CLI，请设置 CODEX_BIN 或安装 @openai/codex。");
}

async function main() {
  const binary = await locateBinary();
  const versionResult = spawnSync(binary, ["--version"], {
    encoding: "utf8",
    env: { ...process.env, CODEX_HOME: codexHome },
    windowsHide: true,
  });
  const versionText = `${versionResult.stdout || ""}\n${versionResult.stderr || ""}`;
  const version = versionText.match(/(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/)?.[1] ?? "unknown";

  const tsOut = path.join(root, "protocol", "ts");
  const schemaOut = path.join(root, "protocol", "schema");
  await rm(tsOut, { recursive: true, force: true });
  await rm(schemaOut, { recursive: true, force: true });
  await mkdir(tsOut, { recursive: true });
  await mkdir(schemaOut, { recursive: true });

  for (const args of [
    ["app-server", "generate-ts", "--experimental", "--out", tsOut],
    ["app-server", "generate-json-schema", "--experimental", "--out", schemaOut],
  ]) {
    const result = spawnSync(binary, args, {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, CODEX_HOME: codexHome },
      windowsHide: true,
      maxBuffer: 20 * 1024 * 1024,
    });
    if (result.status !== 0) {
      throw new Error(
        `${args.join(" ")} 失败：${result.error?.message || result.stderr || result.stdout}`,
      );
    }
  }

  await writeFile(
    path.join(root, "protocol", "VERSION.json"),
    `${JSON.stringify(
      {
        cliVersion: version,
        binary,
        generatedAt: new Date().toISOString(),
        experimental: true,
        source: "codex app-server generate-ts / generate-json-schema",
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  process.stdout.write(`已生成 Codex ${version} App Server 协议绑定。\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
