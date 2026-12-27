import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import * as nodePty from "@homebridge/node-pty-prebuilt-multiarch";
import type {
  TerminalCreateInput,
  TerminalDataEvent,
  TerminalExitEvent,
  TerminalSessionInfo,
} from "../../src/shared/contracts";

const MIN_COLS = 20;
const MAX_COLS = 400;
const MIN_ROWS = 5;
const MAX_ROWS = 200;
const MAX_WRITE_BYTES = 64 * 1024;

type PtyProcess = ReturnType<typeof nodePty.spawn>;

export interface TerminalShell {
  command: string;
  args: string[];
}

export interface TerminalServiceOptions {
  resolveCwd: (targetPath: string) => Promise<string>;
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  spawn?: typeof nodePty.spawn;
  createId?: () => string;
}

interface TerminalSession {
  pty: PtyProcess;
  info: TerminalSessionInfo;
  subscriptions: Array<{ dispose(): void }>;
}

function clampInteger(value: number, minimum: number, maximum: number): number {
  if (!Number.isFinite(value)) {
    return minimum;
  }
  return Math.min(maximum, Math.max(minimum, Math.trunc(value)));
}

export function normalizeTerminalSize(
  cols: number,
  rows: number,
): { cols: number; rows: number } {
  return {
    cols: clampInteger(cols, MIN_COLS, MAX_COLS),
    rows: clampInteger(rows, MIN_ROWS, MAX_ROWS),
  };
}

export function resolveTerminalShell(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
): TerminalShell {
  const override = env.CODEX_DESKTOP_SHELL?.trim();
  if (platform === "win32") {
    const command = override || "powershell.exe";
    const executable = command.toLowerCase();
    if (executable.endsWith("cmd.exe") || executable.endsWith("cmd")) {
      return { command, args: ["/K"] };
    }
    if (executable.includes("powershell") || executable.endsWith("pwsh")) {
      return { command, args: ["-NoLogo"] };
    }
    return { command, args: [] };
  }
  return {
    command: override || env.SHELL?.trim() || "/bin/sh",
    args: [],
  };
}

export class TerminalService extends EventEmitter<{
  data: [TerminalDataEvent];
  exit: [TerminalExitEvent];
}> {
  private readonly sessions = new Map<string, TerminalSession>();
  private readonly resolveCwd: (targetPath: string) => Promise<string>;
  private readonly platform: NodeJS.Platform;
  private readonly env: NodeJS.ProcessEnv;
  private readonly spawnPty: typeof nodePty.spawn;
  private readonly createId: () => string;

  constructor(options: TerminalServiceOptions) {
    super();
    this.resolveCwd = options.resolveCwd;
    this.platform = options.platform ?? process.platform;
    this.env = options.env ?? process.env;
    this.spawnPty = options.spawn ?? nodePty.spawn;
    this.createId = options.createId ?? randomUUID;
  }

  get activeCount(): number {
    return this.sessions.size;
  }

  async create(input: TerminalCreateInput): Promise<TerminalSessionInfo> {
    if (!input || typeof input.cwd !== "string") {
      throw new Error("终端启动参数无效。");
    }
    const cwd = await this.resolveCwd(input.cwd);
    const { cols, rows } = normalizeTerminalSize(input.cols, input.rows);
    const shell = resolveTerminalShell(this.platform, this.env);
    const id = this.createId();
    const pty = this.spawnPty(shell.command, shell.args, {
      name: "xterm-256color",
      cols,
      rows,
      cwd,
      env: {
        ...this.env,
        TERM: "xterm-256color",
        COLORTERM: "truecolor",
        TERM_PROGRAM: "Codex CLI Desktop",
      },
      ...(this.platform === "win32" ? {} : { encoding: "utf8" }),
    });
    const info: TerminalSessionInfo = {
      id,
      cwd,
      shell: shell.command,
    };

    const subscriptions = [
      pty.onData((data) => {
        if (this.sessions.get(id)?.pty === pty) {
          this.emit("data", { id, data });
        }
      }),
      pty.onExit(({ exitCode, signal }) => {
        const current = this.sessions.get(id);
        if (!current || current.pty !== pty) {
          return;
        }
        this.sessions.delete(id);
        for (const subscription of current.subscriptions) {
          subscription.dispose();
        }
        this.emit("exit", {
          id,
          exitCode: Number.isFinite(exitCode) ? exitCode : -1,
          signal: typeof signal === "number" ? signal : null,
        });
      }),
    ];

    this.sessions.set(id, { pty, info, subscriptions });
    return { ...info };
  }

  write(id: string, data: string): void {
    if (typeof id !== "string" || typeof data !== "string") {
      throw new Error("终端输入参数无效。");
    }
    if (Buffer.byteLength(data, "utf8") > MAX_WRITE_BYTES) {
      throw new Error("单次终端输入过大，请拆分为较小的内容。");
    }
    this.sessions.get(id)?.pty.write(data);
  }

  resize(id: string, cols: number, rows: number): void {
    const session = this.sessions.get(id);
    if (!session) {
      return;
    }
    const size = normalizeTerminalSize(cols, rows);
    session.pty.resize(size.cols, size.rows);
  }

  dispose(id: string): void {
    const session = this.sessions.get(id);
    if (!session) {
      return;
    }
    this.sessions.delete(id);
    for (const subscription of session.subscriptions) {
      subscription.dispose();
    }
    try {
      session.pty.kill();
    } catch {
      // The shell may already have exited between the lookup and cleanup.
    }
  }

  disposeAll(): void {
    for (const id of [...this.sessions.keys()]) {
      this.dispose(id);
    }
  }
}
