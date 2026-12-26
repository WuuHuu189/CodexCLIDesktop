import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { StringDecoder } from "node:string_decoder";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const userCodexHome = process.env.CODEX_HOME || path.join(process.env.USERPROFILE || os.homedir(), ".codex");
const executableName = process.platform === "win32" ? "codex.exe" : "codex";

function compareVersions(a, b) {
  const left = a.split("-")[0].split(".").map(Number);
  const right = b.split("-")[0].split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (left[index] || 0) - (right[index] || 0);
    if (difference) {
      return difference;
    }
  }
  return 0;
}

async function locateBinary() {
  const directCandidates = [
    process.env.CODEX_BIN,
    path.join(userCodexHome, "packages", "standalone", "current", "bin", executableName),
    path.join(userCodexHome, "packages", "app-server-daemon", "current", "bin", executableName),
  ].filter(Boolean);
  for (const candidate of directCandidates) {
    if (existsSync(candidate)) {
      return path.resolve(candidate);
    }
  }
  for (const packageName of ["standalone", "app-server-daemon"]) {
    const releases = path.join(userCodexHome, "packages", packageName, "releases");
    if (!existsSync(releases)) {
      continue;
    }
    const entries = (await readdir(releases)).map((name) => ({
      name,
      version: name.match(/(\d+\.\d+\.\d+)/)?.[1] ?? "0.0.0",
    }));
    entries.sort((a, b) => compareVersions(b.version, a.version));
    for (const entry of entries) {
      const candidate = path.join(releases, entry.name, "bin", executableName);
      if (existsSync(candidate)) {
        return candidate;
      }
    }
  }
  throw new Error("未找到 Codex CLI。");
}

class ProbeClient {
  constructor(binary, codexHome) {
    this.binary = binary;
    this.codexHome = codexHome;
    this.child = null;
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = "";
    this.decoder = new StringDecoder("utf8");
    this.stderr = [];
  }

  async start() {
    this.child = spawn(this.binary, ["app-server", "--stdio"], {
      cwd: root,
      env: { ...process.env, CODEX_HOME: this.codexHome },
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.child.stdout.on("data", (chunk) => this.consume(chunk));
    this.child.stderr.on("data", (chunk) => this.stderr.push(chunk.toString("utf8").trim()));
    await new Promise((resolve, reject) => {
      this.child.once("spawn", resolve);
      this.child.once("error", reject);
    });
    const initialized = await this.request("initialize", {
      clientInfo: {
        name: "codex_cli_desktop_smoke",
        title: "Codex CLI Desktop Smoke Test",
        version: "0.6.0",
      },
      capabilities: {
        experimentalApi: true,
        requestAttestation: false,
        requiredHumanApproval: true,
      },
    });
    this.notify("initialized", {});
    return initialized;
  }

  notify(method, params) {
    this.child.stdin.write(`${JSON.stringify({ method, params })}\n`);
  }

  request(method, params, timeoutMs = 20_000) {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`请求超时：${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, method });
      this.child.stdin.write(`${JSON.stringify({ id, method, params })}\n`);
    });
  }

  consume(chunk) {
    this.buffer += this.decoder.write(chunk);
    let index = this.buffer.indexOf("\n");
    while (index !== -1) {
      const line = this.buffer.slice(0, index).replace(/\r$/, "");
      this.buffer = this.buffer.slice(index + 1);
      if (line.trim()) {
        const message = JSON.parse(line);
        if (message.id !== undefined && message.method === undefined) {
          const pending = this.pending.get(message.id);
          if (pending) {
            clearTimeout(pending.timer);
            this.pending.delete(message.id);
            if (message.error) {
              pending.reject(new Error(message.error.message || `${pending.method} 失败`));
            } else {
              pending.resolve(message.result);
            }
          }
        }
      }
      index = this.buffer.indexOf("\n");
    }
  }

  async stop() {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error("测试结束"));
    }
    this.pending.clear();
    if (this.child) {
      this.child.stdin.end();
      this.child.kill();
      await new Promise((resolve) => {
        if (this.child.exitCode !== null) {
          resolve();
        } else {
          this.child.once("exit", resolve);
          setTimeout(resolve, 2_000);
        }
      });
    }
  }
}

async function main() {
  const binary = await locateBinary();
  const probeBase = path.join(root, ".probe-codex-home");
  const isolatedHome = path.join(probeBase, `smoke-${process.pid}`);
  await mkdir(isolatedHome, { recursive: true });
  const client = new ProbeClient(binary, isolatedHome);
  const results = [];
  let initialized = null;

  try {
    initialized = await client.start();
    results.push({ name: "initialize", ok: true, detail: initialized.userAgent });

    const checks = [
      ["model/list", { limit: 10, includeHidden: false }],
      ["account/read", { refreshToken: false }],
      ["config/read", { includeLayers: false, cwd: root }],
      ["permissionProfile/list", { limit: 20, cwd: root }],
      ["project/list", { limit: 10 }],
      ["thread/list", { limit: 5, sourceKinds: ["cli", "vscode", "exec", "appServer"] }],
      ["skills/list", { cwds: [root], forceReload: false }],
      ["experimentalFeature/list", { limit: 20 }],
      ["server/diagnostics", {}],
    ];

    for (const [method, params] of checks) {
      try {
        const response = await client.request(method, params);
        const size = Array.isArray(response?.data)
          ? `${response.data.length} items`
          : response
            ? "ok"
            : "empty";
        results.push({ name: method, ok: true, detail: size });
      } catch (error) {
        results.push({
          name: method,
          ok: false,
          detail: error instanceof Error ? error.message : String(error),
        });
      }
    }

    try {
      const started = await client.request("thread/start", {
        cwd: root,
        ephemeral: false,
        approvalPolicy: "never",
        sandbox: "read-only",
      });
      const threadId = started.thread.id;
      results.push({ name: "thread/start (persistent)", ok: true, detail: threadId });
      const listedAfterStart = await client.request("thread/list", { limit: 10 });
      results.push({
        name: "thread/list after start (raw)",
        ok: true,
        detail: `${listedAfterStart.data?.length ?? 0} items`,
      });
      const listedWithSources = await client.request("thread/list", {
        limit: 10,
        sourceKinds: ["cli", "vscode", "exec", "appServer", "unknown"],
      });
      results.push({
        name: "thread/list after start (source filter)",
        ok: true,
        detail: `${listedWithSources.data?.length ?? 0} items`,
      });
      const renamed = await client.request("thread/name/set", {
        threadId,
        name: "Integration smoke test",
      });
      results.push({ name: "thread/name/set", ok: Boolean(renamed !== undefined), detail: "ok" });
      await client.request("thread/archive", { threadId });
      results.push({ name: "thread/archive", ok: true, detail: "ok" });
      await client.request("thread/unarchive", { threadId });
      results.push({ name: "thread/unarchive", ok: true, detail: "ok" });
      await client.request("thread/delete", { threadId });
      results.push({ name: "thread/delete", ok: true, detail: "ok" });
    } catch (error) {
      results.push({
        name: "thread lifecycle",
        ok: false,
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  } finally {
    await client.stop();
    const resolvedProbeBase = path.resolve(probeBase);
    const resolvedWorkspace = path.resolve(root);
    if (
      resolvedProbeBase.startsWith(resolvedWorkspace + path.sep) &&
      resolvedProbeBase === path.join(resolvedWorkspace, ".probe-codex-home")
    ) {
      await rm(resolvedProbeBase, { recursive: true, force: true });
    }
  }

  const readable = results.map((item) => ({
    ...item,
    detail: String(item.detail).slice(0, 300),
  }));
  console.log(
    JSON.stringify(
      {
        binary,
        isolatedCodexHome: isolatedHome,
        initialized,
        results: readable,
        stderr: client.stderr.filter(Boolean).slice(0, 10),
      },
      null,
      2,
    ),
  );

  const failed = readable.filter((item) => !item.ok);
  const coreChecks = [
    "initialize",
    "config/read",
    "project/list",
    "thread/list",
    "thread/start (persistent)",
    "thread/name/set",
    "thread/archive",
    "thread/unarchive",
    "thread/delete",
  ];
  const missingCore = coreChecks.filter(
    (name) => !readable.some((item) => item.name === name && item.ok),
  );
  if (failed.length && missingCore.length) {
    throw new Error(`核心协议检查失败：${missingCore.join(", ")}`);
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
