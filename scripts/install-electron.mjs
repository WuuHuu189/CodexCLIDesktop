import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const electronDirectory = path.join(root, "node_modules", "electron");
const installScript = path.join(electronDirectory, "install.js");
const executable = path.join(electronDirectory, "dist", process.platform === "win32" ? "electron.exe" : "electron");

if (!existsSync(installScript)) {
  process.exit(0);
}

if (existsSync(executable)) {
  process.exit(0);
}

const result = spawnSync(process.execPath, [installScript], {
  cwd: root,
  stdio: "inherit",
  env: {
    ...process.env,
    electron_config_cache: process.env.electron_config_cache || path.join(root, ".electron-cache"),
  },
  windowsHide: true,
});

process.exit(result.status ?? 1);
