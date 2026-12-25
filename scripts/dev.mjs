import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildElectron } from "./build-electron.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const electronPath = require("electron");
const viteEntry = path.join(root, "node_modules", "vite", "bin", "vite.js");
const developmentUrl = "http://127.0.0.1:5173";
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";

let viteProcess = null;
let electronProcess = null;
let stopping = false;

function stopChildren(exitCode = 0) {
  if (stopping) {
    return;
  }
  stopping = true;
  if (electronProcess && !electronProcess.killed) {
    electronProcess.kill();
  }
  if (viteProcess && !viteProcess.killed) {
    viteProcess.kill();
  }
  process.exit(exitCode);
}

async function waitForServer(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // Vite is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Vite 未在 ${timeoutMs}ms 内就绪：${url}`);
}

async function main() {
  process.stdout.write("构建 Electron 主进程与 preload...\n");
  await buildElectron();

  viteProcess = spawn(
    process.execPath,
    [viteEntry, "--host", "127.0.0.1", "--port", "5173", "--strictPort"],
    {
      cwd: root,
      stdio: "inherit",
      windowsHide: true,
    },
  );
  viteProcess.on("exit", (code) => {
    if (!stopping) {
      stopChildren(code ?? 1);
    }
  });

  await waitForServer(developmentUrl);
  process.stdout.write("启动 Electron...\n");
  electronProcess = spawn(electronPath, ["."], {
    cwd: root,
    env: {
      ...process.env,
      VITE_DEV_SERVER_URL: developmentUrl,
    },
    stdio: "inherit",
    windowsHide: false,
  });
  electronProcess.on("exit", (code) => stopChildren(code ?? 0));
}

process.on("SIGINT", () => stopChildren(0));
process.on("SIGTERM", () => stopChildren(0));

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  stopChildren(1);
});
