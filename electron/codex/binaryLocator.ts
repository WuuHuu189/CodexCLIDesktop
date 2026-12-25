import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface CodexBinaryInfo {
  path: string;
  version: string;
  codexHome: string;
  source: string;
}

function platformExecutableName(): string {
  return process.platform === "win32" ? "codex.exe" : "codex";
}

function homeDirectory(): string {
  return process.env.USERPROFILE || homedir();
}

export function resolveCodexHome(): string {
  if (process.env.CODEX_HOME?.trim()) {
    return path.resolve(process.env.CODEX_HOME.trim());
  }
  return path.join(homeDirectory(), ".codex");
}

function compareVersions(left: string, right: string): number {
  const parse = (version: string) => {
    const [core, suffix = ""] = version.split("-", 2);
    const numbers = core.split(".").map((part) => Number.parseInt(part, 10) || 0);
    return { numbers, suffix };
  };
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < 3; index += 1) {
    const difference = (a.numbers[index] ?? 0) - (b.numbers[index] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  if (a.suffix === b.suffix) {
    return 0;
  }
  if (!a.suffix) {
    return 1;
  }
  if (!b.suffix) {
    return -1;
  }
  return a.suffix.localeCompare(b.suffix);
}

function versionFromDirectoryName(name: string): string {
  const match =
    name.match(
      /^(\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)?)(?=-(?:x86_64|aarch64|arm64)(?:-|$))/,
    ) ??
    name.match(/^(\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)?)/);
  return match?.[1] ?? "0.0.0";
}

async function latestReleaseBinary(releasesDirectory: string): Promise<string | null> {
  if (!existsSync(releasesDirectory)) {
    return null;
  }
  const entries = await readdir(releasesDirectory, { withFileTypes: true }).catch(() => []);
  const directories = entries
    .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
    .map((entry) => ({
      name: entry.name,
      version: versionFromDirectoryName(entry.name),
    }))
    .sort((left, right) => compareVersions(right.version, left.version));

  for (const directory of directories) {
    const candidate = path.join(
      releasesDirectory,
      directory.name,
      "bin",
      platformExecutableName(),
    );
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

async function candidatePaths(): Promise<Array<{ path: string; source: string }>> {
  const codexHome = resolveCodexHome();
  const executable = platformExecutableName();
  const localAppData = process.env.LOCALAPPDATA;
  const appData = process.env.APPDATA;
  const candidates: Array<{ path: string; source: string }> = [];
  const push = (candidate: string | null | undefined, source: string) => {
    if (candidate && !candidates.some((item) => item.path.toLowerCase() === candidate.toLowerCase())) {
      candidates.push({ path: path.resolve(candidate), source });
    }
  };

  push(process.env.CODEX_BIN, "CODEX_BIN");
  push(
    path.join(codexHome, "packages", "standalone", "current", "bin", executable),
    "Codex standalone current",
  );
  push(
    await latestReleaseBinary(path.join(codexHome, "packages", "standalone", "releases")),
    "Codex standalone latest release",
  );
  push(
    path.join(codexHome, "packages", "app-server-daemon", "current", "bin", executable),
    "Codex app-server daemon current",
  );
  push(
    await latestReleaseBinary(path.join(codexHome, "packages", "app-server-daemon", "releases")),
    "Codex app-server daemon latest release",
  );

  if (appData) {
    push(
      path.join(
        appData,
        "npm",
        "node_modules",
        "@openai",
        "codex",
        "node_modules",
        "@openai",
        "codex-win32-x64",
        "vendor",
        "x86_64-pc-windows-msvc",
        "bin",
        executable,
      ),
      "npm @openai/codex",
    );
  }

  if (localAppData) {
    const codexBinRoot = path.join(localAppData, "OpenAI", "Codex", "bin");
    if (existsSync(codexBinRoot)) {
      const runtimeDirectories = await readdir(codexBinRoot, { withFileTypes: true }).catch(() => []);
      for (const runtime of runtimeDirectories.filter((entry) => entry.isDirectory())) {
        push(path.join(codexBinRoot, runtime.name, executable), "Codex desktop runtime");
      }
    }
  }

  for (const directory of (process.env.PATH || "").split(path.delimiter)) {
    if (directory.trim()) {
      push(path.join(directory.trim().replace(/^"|"$/g, ""), executable), "PATH");
    }
  }

  return candidates;
}

async function readCliVersion(binaryPath: string, codexHome: string): Promise<string> {
  const { stdout, stderr } = await execFileAsync(binaryPath, ["--version"], {
    env: {
      ...process.env,
      CODEX_HOME: codexHome,
    },
    windowsHide: true,
    timeout: 10_000,
    maxBuffer: 1024 * 1024,
  }).catch((error: unknown) => {
    const failed = error as { stdout?: string; stderr?: string };
    return { stdout: failed.stdout ?? "", stderr: failed.stderr ?? "" };
  });

  const output = `${stdout}\n${stderr}`.trim();
  const match = output.match(/(?:codex-cli\s+)?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/);
  if (!match) {
    throw new Error(`无法从 ${binaryPath} 读取 Codex CLI 版本。输出：${output || "（空）"}`);
  }
  return match[1];
}

export async function locateCodexBinary(): Promise<CodexBinaryInfo> {
  const codexHome = resolveCodexHome();
  const failures: string[] = [];

  for (const candidate of await candidatePaths()) {
    if (!existsSync(candidate.path)) {
      continue;
    }
    try {
      const version = await readCliVersion(candidate.path, codexHome);
      return {
        path: candidate.path,
        version,
        codexHome,
        source: candidate.source,
      };
    } catch (error) {
      failures.push(`${candidate.path}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const details = failures.length > 0 ? `\n已尝试但失败：\n${failures.join("\n")}` : "";
  throw new Error(
    "未找到官方 Codex CLI。请先安装 @openai/codex，或通过环境变量 CODEX_BIN 指定 codex.exe。" +
      details,
  );
}

export const __binaryLocatorInternals = {
  compareVersions,
  versionFromDirectoryName,
};
