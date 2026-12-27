import { execFile, spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { app, BrowserWindow, dialog, shell } from "electron";
import type {
  ConversationExportInput,
  ConversationExportResult,
  FilePreview,
  FileTreeEntry,
  GitDiff,
  GitStatus,
  GitStatusEntry,
  PickedImage,
  ProjectRecord,
} from "../../src/shared/contracts";
import { parseGitStatus } from "./gitUtils";

const execFileAsync = promisify(execFile);
const MAX_PREVIEW_BYTES = 2 * 1024 * 1024;
const MAX_TREE_ENTRIES = 1_000;
const HIDDEN_TREE_DIRECTORIES = new Set([".git", "node_modules", ".npm-cache"]);

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  ".ts": "typescript",
  ".tsx": "tsx",
  ".js": "javascript",
  ".jsx": "jsx",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".json": "json",
  ".jsonc": "json",
  ".md": "markdown",
  ".mdx": "markdown",
  ".yml": "yaml",
  ".yaml": "yaml",
  ".toml": "toml",
  ".html": "html",
  ".htm": "html",
  ".css": "css",
  ".scss": "scss",
  ".less": "less",
  ".py": "python",
  ".rs": "rust",
  ".go": "go",
  ".java": "java",
  ".cs": "csharp",
  ".cpp": "cpp",
  ".cc": "cpp",
  ".c": "c",
  ".h": "c",
  ".hpp": "cpp",
  ".sh": "bash",
  ".ps1": "powershell",
  ".sql": "sql",
  ".xml": "xml",
  ".svg": "xml",
  ".txt": "plaintext",
  ".log": "plaintext",
};

const IMAGE_MIME_BY_EXTENSION: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
};
const SAFE_CITATION_EXTENSIONS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".odt",
  ".rtf",
  ".txt",
  ".md",
  ".tex",
  ".ppt",
  ".pptx",
  ".odp",
  ".xls",
  ".xlsx",
  ".ods",
  ".csv",
  ".epub",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".bmp",
  ".svg",
  ".json",
  ".yaml",
  ".yml",
  ".toml",
  ".xml",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".py",
  ".rs",
  ".go",
  ".java",
  ".c",
  ".h",
  ".cpp",
  ".hpp",
  ".cs",
  ".ipynb",
]);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isWithinRoot(candidate: string, root: string): boolean {
  const relative = path.relative(root, candidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function normalizeForComparison(target: string): string {
  const normalized = path.resolve(target);
  return process.platform === "win32" ? normalized.toLowerCase() : normalized;
}

async function safeRealpath(target: string): Promise<string> {
  try {
    return await fs.realpath(target);
  } catch {
    return path.resolve(target);
  }
}

async function fileExists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

export class DesktopService {
  private allowedRoots = new Set<string>();
  private allowedFiles = new Set<string>();

  registerProjects(projects: ProjectRecord[]): void {
    for (const project of projects) {
      for (const root of project.roots) {
        this.registerRoot(root.path);
      }
    }
  }

  registerRoot(root: string): void {
    if (root) {
      this.allowedRoots.add(normalizeForComparison(root));
    }
  }

  registerFile(filePath: string): void {
    if (filePath) {
      this.allowedFiles.add(normalizeForComparison(filePath));
    }
  }

  async pickFolder(): Promise<string | null> {
    const window = BrowserWindow.getFocusedWindow();
    const options: Electron.OpenDialogOptions = {
      title: "选择本地项目目录",
      properties: ["openDirectory", "createDirectory"],
    };
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    const selected = path.resolve(result.filePaths[0]);
    this.registerRoot(selected);
    return selected;
  }

  async pickImages(): Promise<PickedImage[]> {
    const paths = await this.pickImageFiles("选择图片附件", true);
    return this.readPickedImages(paths, 8, 10 * 1024 * 1024);
  }

  async pickBackgroundImage(): Promise<PickedImage | null> {
    const paths = await this.pickImageFiles("选择背景图片", false);
    const images = await this.readPickedImages(paths, 1, 16 * 1024 * 1024);
    return images[0] ?? null;
  }

  private async pickImageFiles(title: string, multi: boolean): Promise<string[]> {
    const window = BrowserWindow.getFocusedWindow();
    const options: Electron.OpenDialogOptions = {
      title,
      properties: multi ? ["openFile", "multiSelections"] : ["openFile"],
      filters: [
        {
          name: "图片",
          extensions: ["png", "jpg", "jpeg", "gif", "webp", "bmp"],
        },
      ],
    };
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options);
    return result.canceled ? [] : result.filePaths;
  }

  private async readPickedImages(
    filePaths: string[],
    maxCount: number,
    maxBytes: number,
  ): Promise<PickedImage[]> {
    const images: PickedImage[] = [];
    for (const filePath of filePaths.slice(0, maxCount)) {
      try {
        const stat = await fs.stat(filePath);
        if (!stat.isFile() || stat.size > maxBytes) {
          continue;
        }
        const extension = path.extname(filePath).toLowerCase();
        const mime = IMAGE_MIME_BY_EXTENSION[extension] ?? "application/octet-stream";
        const data = await fs.readFile(filePath);
        this.registerFile(filePath);
        images.push({
          path: filePath,
          name: path.basename(filePath),
          dataUrl: `data:${mime};base64,${data.toString("base64")}`,
          size: stat.size,
        });
      } catch {
        // Skip files that disappeared or could not be read.
      }
    }
    return images;
  }

  async readDirectory(directoryPath: string): Promise<FileTreeEntry[]> {
    const resolved = await this.resolveAllowedPath(directoryPath, false);
    const stat = await fs.stat(resolved);
    if (!stat.isDirectory()) {
      throw new Error("目标不是目录。");
    }
    const entries = await fs.readdir(resolved, { withFileTypes: true });
    const output: FileTreeEntry[] = [];

    for (const entry of entries.slice(0, MAX_TREE_ENTRIES)) {
      if (entry.isDirectory() && HIDDEN_TREE_DIRECTORIES.has(entry.name)) {
        continue;
      }
      const childPath = path.join(resolved, entry.name);
      try {
        const childStat = await fs.lstat(childPath);
        output.push({
          name: entry.name,
          path: childPath,
          kind: entry.isSymbolicLink() ? "symlink" : entry.isDirectory() ? "directory" : "file",
          size: entry.isFile() ? childStat.size : null,
          modifiedAt: childStat.mtimeMs,
        });
      } catch {
        // Ignore entries that change during traversal.
      }
    }

    return output.sort((left, right) => {
      if (left.kind === "directory" && right.kind !== "directory") {
        return -1;
      }
      if (left.kind !== "directory" && right.kind === "directory") {
        return 1;
      }
      return left.name.localeCompare(right.name, "zh-CN", { numeric: true });
    });
  }

  async readFile(filePath: string): Promise<FilePreview> {
    const resolved = await this.resolveAllowedPath(filePath, true);
    const stat = await fs.stat(resolved);
    if (!stat.isFile()) {
      throw new Error("目标不是文件。");
    }

    const extension = path.extname(resolved).toLowerCase();
    const imageMime = IMAGE_MIME_BY_EXTENSION[extension];
    if (imageMime && stat.size <= 10 * 1024 * 1024) {
      const data = await fs.readFile(resolved);
      return {
        path: resolved,
        name: path.basename(resolved),
        size: stat.size,
        binary: true,
        truncated: false,
        content: `data:${imageMime};base64,${data.toString("base64")}`,
        language: "image",
      };
    }

    const readLength = Math.min(stat.size, MAX_PREVIEW_BYTES);
    const buffer = Buffer.alloc(readLength);
    const handle = await fs.open(resolved, "r");
    try {
      await handle.read(buffer, 0, readLength, 0);
    } finally {
      await handle.close();
    }

    const sample = buffer.subarray(0, Math.min(buffer.length, 8_192));
    const containsNull = sample.includes(0);
    return {
      path: resolved,
      name: path.basename(resolved),
      size: stat.size,
      binary: containsNull,
      truncated: stat.size > MAX_PREVIEW_BYTES,
      content: containsNull ? "" : buffer.toString("utf8"),
      language: LANGUAGE_BY_EXTENSION[extension] ?? "plaintext",
    };
  }

  async getGitStatus(workspacePath: string): Promise<GitStatus> {
    const resolved = await this.resolveAllowedPath(workspacePath, false);
    const inside = await this.runGit(resolved, ["rev-parse", "--is-inside-work-tree"])
      .then((result) => (typeof result === "string" ? result : result.stdout))
      .catch(() => "");
    if (inside.trim() !== "true") {
      return {
        isRepository: false,
        branch: null,
        ahead: 0,
        behind: 0,
        entries: [],
        error: null,
      };
    }

    try {
      const { stdout } = await this.runGit(resolved, [
        "status",
        "--porcelain=v1",
        "--branch",
        "-uall",
      ]);
      return {
        isRepository: true,
        error: null,
        ...parseGitStatus(stdout),
      };
    } catch (error) {
      return {
        isRepository: true,
        branch: null,
        ahead: 0,
        behind: 0,
        entries: [],
        error: errorMessage(error),
      };
    }
  }

  async getGitDiff(workspacePath: string, file?: string | null): Promise<GitDiff> {
    const resolved = await this.resolveAllowedPath(workspacePath, false);
    const inside = await this.runGit(resolved, ["rev-parse", "--is-inside-work-tree"])
      .then((result) => (typeof result === "string" ? result : result.stdout))
      .catch(() => "");
    if (inside.trim() !== "true") {
      return {
        isRepository: false,
        staged: "",
        unstaged: "",
        combined: "",
        error: null,
      };
    }

    const pathArgs: string[] = [];
    if (file) {
      const resolvedFile = await this.resolveAllowedPath(file, true);
      pathArgs.push("--", path.relative(resolved, resolvedFile));
    }

    try {
      const [stagedResult, unstagedResult] = await Promise.all([
        this.runGit(resolved, ["diff", "--cached", "--no-ext-diff", "--unified=3", ...pathArgs]),
        this.runGit(resolved, ["diff", "--no-ext-diff", "--unified=3", ...pathArgs]),
      ]);
      const sections: string[] = [];
      if (stagedResult.stdout.trim()) {
        sections.push(`── 暂存区 ──\n${stagedResult.stdout}`);
      }
      if (unstagedResult.stdout.trim()) {
        sections.push(`── 工作区 ──\n${unstagedResult.stdout}`);
      }
      return {
        isRepository: true,
        staged: stagedResult.stdout,
        unstaged: unstagedResult.stdout,
        combined: sections.join("\n\n"),
        error: null,
      };
    } catch (error) {
      return {
        isRepository: true,
        staged: "",
        unstaged: "",
        combined: "",
        error: errorMessage(error),
      };
    }
  }

  async openInEditor(targetPath: string, preferredEditor?: string): Promise<boolean> {
    if (!(await fileExists(targetPath))) {
      throw new Error("目标路径不存在。");
    }
    const editorCandidates = [
      preferredEditor,
      process.env.CODEX_DESKTOP_EDITOR,
      "code",
      "cursor",
      "windsurf",
    ].filter((value): value is string => Boolean(value?.trim()));

    for (const editor of [...new Set(editorCandidates)]) {
      const launched = await this.launchCommand(editor, [targetPath]);
      if (launched) {
        return true;
      }
    }

    const error = await shell.openPath(targetPath);
    return error === "";
  }

  async resolveAuthorizedDirectory(targetPath: string): Promise<string> {
    if (!targetPath?.trim()) {
      throw new Error("当前没有可用的项目目录。");
    }
    const resolved = path.resolve(targetPath);
    const realPath = await fs.realpath(resolved).catch(() => {
      throw new Error(`项目目录不存在：${resolved}`);
    });
    const stat = await fs.stat(realPath);
    if (!stat.isDirectory()) {
      throw new Error("终端只能从项目目录或会话工作目录打开。");
    }
    const candidates = [
      normalizeForComparison(resolved),
      normalizeForComparison(realPath),
    ];
    const allowed = candidates.some((candidate) =>
      [...this.allowedRoots].some((root) => isWithinRoot(candidate, root)),
    );
    if (!allowed) {
      throw new Error("目录不在已授权的工作区内。");
    }
    return realPath;
  }

  async openTerminal(targetPath: string): Promise<boolean> {
    const realPath = await this.resolveAuthorizedDirectory(targetPath);

    const candidates =
      process.platform === "win32"
        ? [
            { command: "wt.exe", args: ["-d", realPath], cwd: realPath },
            {
              command: "powershell.exe",
              args: ["-NoLogo", "-NoExit"],
              cwd: realPath,
            },
            { command: "cmd.exe", args: ["/K"], cwd: realPath },
          ]
        : process.platform === "darwin"
          ? [{ command: "open", args: ["-a", "Terminal", realPath], cwd: realPath }]
          : [
              {
                command: "x-terminal-emulator",
                args: [],
                cwd: realPath,
              },
            ];
    for (const candidate of candidates) {
      if (
        await this.launchVisibleCommand(
          candidate.command,
          candidate.args,
          candidate.cwd,
        )
      ) {
        return true;
      }
    }
    return false;
  }

  async openFilePath(targetPath: string): Promise<void> {
    if (!targetPath?.trim()) {
      throw new Error("引用路径为空。");
    }
    const resolved = path.resolve(targetPath);
    if (!SAFE_CITATION_EXTENSIONS.has(path.extname(resolved).toLowerCase())) {
      throw new Error(
        "出于安全考虑，该文件类型不会直接执行；请在资源管理器中确认后再打开。",
      );
    }
    const stat = await fs.stat(resolved).catch(() => null);
    if (!stat?.isFile()) {
      throw new Error(`引用文件不存在：${resolved}`);
    }
    const error = await shell.openPath(resolved);
    if (error) {
      throw new Error(error);
    }
  }

  async revealPath(targetPath: string): Promise<void> {
    if (!targetPath || !(await fileExists(targetPath))) {
      throw new Error("目标路径不存在。");
    }
    const stat = await fs.stat(targetPath);
    if (stat.isDirectory()) {
      const error = await shell.openPath(targetPath);
      if (error) {
        throw new Error(error);
      }
    } else {
      shell.showItemInFolder(targetPath);
    }
  }

  async openExternal(url: string): Promise<void> {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error("无效的外部链接。");
    }
    if (!["https:", "http:", "mailto:"].includes(parsed.protocol)) {
      throw new Error("出于安全考虑，仅允许打开 HTTP(S) 或 mailto 链接。");
    }
    await shell.openExternal(parsed.toString());
  }

  async exportConversation(
    input: ConversationExportInput,
  ): Promise<ConversationExportResult> {
    const extension =
      input.format === "markdown" ? "md" : input.format === "html" ? "html" : "pdf";
    if (!["markdown", "html", "pdf"].includes(input.format)) {
      throw new Error("不支持的导出格式。");
    }
    const safeName =
      input.suggestedName
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
        .replace(/[. ]+$/g, "")
        .trim()
        .slice(0, 100) || "codex-conversation";
    const result = await dialog.showSaveDialog({
      title: "导出 Codex 对话",
      defaultPath: path.join(app.getPath("documents"), `${safeName}.${extension}`),
      filters:
        input.format === "markdown"
          ? [{ name: "Markdown", extensions: ["md"] }]
          : input.format === "html"
            ? [{ name: "HTML", extensions: ["html"] }]
            : [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (result.canceled || !result.filePath) {
      return { saved: false, filePath: null };
    }
    if (input.format === "markdown") {
      await fs.writeFile(result.filePath, input.markdown, "utf8");
    } else if (input.format === "html") {
      await fs.writeFile(result.filePath, input.html, "utf8");
    } else {
      const printWindow = new BrowserWindow({
        show: false,
        width: 1200,
        height: 900,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
        },
      });
      try {
        await printWindow.loadURL(
          `data:text/html;charset=utf-8,${encodeURIComponent(input.html)}`,
        );
        const pdf = await printWindow.webContents.printToPDF({
          printBackground: true,
          pageSize: "A4",
          preferCSSPageSize: true,
        });
        await fs.writeFile(result.filePath, pdf);
      } finally {
        if (!printWindow.isDestroyed()) {
          printWindow.destroy();
        }
      }
    }
    return { saved: true, filePath: result.filePath };
  }

  private async resolveAllowedPath(targetPath: string, isFile: boolean): Promise<string> {
    const resolved = path.resolve(targetPath);
    const realPath = await safeRealpath(resolved);
    const candidates = [normalizeForComparison(resolved), normalizeForComparison(realPath)];
    const explicitlyAllowed = candidates.some((candidate) => this.allowedFiles.has(candidate));
    if (!explicitlyAllowed) {
      const insideAllowedRoot = candidates.some((candidate) =>
        [...this.allowedRoots].some((root) => isWithinRoot(candidate, root)),
      );
      if (!insideAllowedRoot) {
        throw new Error(
          `路径不在已授权的工作区内：${resolved}。请先在左侧添加该项目目录。`,
        );
      }
    }
    if (isFile) {
      const stat = await fs.stat(realPath).catch(() => null);
      if (!stat?.isFile()) {
        throw new Error(`文件不存在：${resolved}`);
      }
    }
    return realPath;
  }

  private async runGit(cwd: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
    return execFileAsync("git", args, {
      cwd,
      env: {
        ...process.env,
        GIT_OPTIONAL_LOCKS: "0",
      },
      windowsHide: true,
      timeout: 20_000,
      maxBuffer: 12 * 1024 * 1024,
      encoding: "utf8",
    });
  }

  private async launchCommand(command: string, args: string[]): Promise<boolean> {
    try {
      let child;
      if (process.platform === "win32" && /\.(?:cmd|bat)$/i.test(command)) {
        const quotedCommand = `"${command.replace(/"/g, "")}"`;
        const quotedArgs = args.map((arg) => `"${arg.replace(/"/g, "")}"`).join(" ");
        child = spawn(
          process.env.ComSpec || "cmd.exe",
          ["/d", "/s", "/c", `${quotedCommand} ${quotedArgs}`],
          {
            detached: true,
            stdio: "ignore",
            windowsHide: true,
          },
        );
      } else {
        child = spawn(command, args, {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        });
      }

      const succeeded = await new Promise<boolean>((resolve) => {
        let settled = false;
        const finish = (value: boolean) => {
          if (settled) {
            return;
          }
          settled = true;
          resolve(value);
        };
        child.once("error", () => finish(false));
        child.once("spawn", () => {
          setTimeout(() => finish(true), 150);
        });
        setTimeout(() => finish(true), 900);
      });
      if (succeeded) {
        child.unref();
      }
      return succeeded;
    } catch {
      return false;
    }
  }

  private launchVisibleCommand(
    command: string,
    args: string[],
    cwd: string,
  ): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value: boolean) => {
        if (settled) {
          return;
        }
        settled = true;
        resolve(value);
      };
      try {
        const child = spawn(command, args, {
          cwd,
          detached: true,
          stdio: "ignore",
          windowsHide: false,
        });
        child.once("error", () => finish(false));
        child.once("spawn", () => {
          child.unref();
          finish(true);
        });
        setTimeout(() => finish(false), 1_500);
      } catch {
        finish(false);
      }
    });
  }
}

export const __desktopInternals = {
  parseGitStatus,
  isWithinRoot,
};
