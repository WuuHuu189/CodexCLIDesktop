import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { EventEmitter } from "node:events";
import { StringDecoder } from "node:string_decoder";
import type { CodexLogEntry, ConnectionState } from "../../src/shared/contracts";
import packageMetadata from "../../package.json";

interface PendingRequest {
  method: string;
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  timeout: NodeJS.Timeout;
}

interface RpcMessage {
  id?: string | number;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: {
    code?: number;
    message?: string;
    data?: unknown;
  };
}

export interface AppServerClientOptions {
  binaryPath: string;
  codexHome: string;
  cliVersion: string;
}

export interface AppServerClientEvents {
  state: [state: ConnectionState, detail?: string];
  connected: [result: { userAgent: string; codexHome: string; platformOs: string }];
  disconnected: [detail: string];
  notification: [method: string, params: Record<string, unknown>];
  serverRequest: [id: string | number, method: string, params: Record<string, unknown>];
  log: [entry: Omit<CodexLogEntry, "id" | "timestamp">];
}

const RECONNECT_DELAYS = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class AppServerClient extends EventEmitter<AppServerClientEvents> {
  private child: ChildProcessWithoutNullStreams | null = null;
  private pending = new Map<string | number, PendingRequest>();
  private nextRequestId = 1;
  private generation = 0;
  private desired = false;
  private connecting = false;
  private reconnectAttempt = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private decoder = new StringDecoder("utf8");
  private stdoutBuffer = "";
  private state: ConnectionState = "stopped";
  private connectedResult: { userAgent: string; codexHome: string; platformOs: string } | null = null;

  constructor(private readonly options: AppServerClientOptions) {
    super();
  }

  get connectionState(): ConnectionState {
    return this.state;
  }

  get connectionGeneration(): number {
    return this.generation;
  }

  get isReady(): boolean {
    return this.state === "ready" && this.child !== null;
  }

  get currentUserAgent(): string | null {
    return this.connectedResult?.userAgent ?? null;
  }

  async start(): Promise<void> {
    this.desired = true;
    if (this.connecting || this.isReady) {
      return;
    }
    await this.connect();
  }

  async stop(): Promise<void> {
    this.desired = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.rejectPending(new Error("Codex App Server 已停止。"));
    const child = this.child;
    this.child = null;
    if (child) {
      await this.terminateChild(child);
    }
    this.setState("stopped");
  }

  async reconnect(): Promise<void> {
    this.desired = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    const child = this.child;
    this.child = null;
    if (child) {
      await this.terminateChild(child);
    }
    this.reconnectAttempt = 0;
    await this.connect();
  }

  async request<T>(
    method: string,
    params: Record<string, unknown> | undefined = {},
    timeoutMs = 30_000,
  ): Promise<T> {
    if (!this.child || !this.child.stdin.writable) {
      throw new Error("Codex App Server 尚未连接。");
    }
    const id = this.nextRequestId;
    this.nextRequestId += 1;
    const payload = JSON.stringify({ id, method, params });

    const result = await new Promise<T>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Codex App Server 请求超时：${method}`));
      }, timeoutMs);
      this.pending.set(id, {
        method,
        resolve: (value) => resolve(value as T),
        reject,
        timeout,
      });
      this.child?.stdin.write(`${payload}\n`, (error) => {
        if (!error) {
          return;
        }
        const pending = this.pending.get(id);
        if (pending) {
          clearTimeout(pending.timeout);
          this.pending.delete(id);
        }
        reject(error);
      });
    });
    return result;
  }

  respond(id: string | number, result: unknown): void {
    if (!this.child || !this.child.stdin.writable) {
      throw new Error("Codex App Server 已断开，无法提交响应。");
    }
    this.child.stdin.write(`${JSON.stringify({ id, result })}\n`);
  }

  respondError(id: string | number, message: string): void {
    if (!this.child || !this.child.stdin.writable) {
      throw new Error("Codex App Server 已断开，无法提交错误响应。");
    }
    this.child.stdin.write(
      `${JSON.stringify({ id, error: { code: -32000, message } })}\n`,
    );
  }

  private setState(state: ConnectionState, detail?: string): void {
    this.state = state;
    this.emit("state", state, detail);
  }

  private async connect(): Promise<void> {
    if (this.connecting || !this.desired) {
      return;
    }
    this.connecting = true;
    this.generation += 1;
    const generation = this.generation;
    this.stdoutBuffer = "";
    this.decoder = new StringDecoder("utf8");
    this.setState(this.reconnectAttempt > 0 ? "reconnecting" : "starting");

    try {
      const child = spawn(this.options.binaryPath, ["app-server", "--stdio"], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          CODEX_HOME: this.options.codexHome,
        },
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      });
      this.child = child;
      this.bindChild(child, generation);

      await new Promise<void>((resolve, reject) => {
        const onSpawnError = (error: Error) => reject(error);
        const onSpawn = () => {
          child.off("error", onSpawnError);
          resolve();
        };
        child.once("error", onSpawnError);
        child.once("spawn", onSpawn);
      });

      if (generation !== this.generation || child !== this.child) {
        return;
      }

      const initialized = await this.request<{
        userAgent: string;
        codexHome: string;
        platformOs: string;
      }>(
        "initialize",
        {
          clientInfo: {
            name: "codex_cli_desktop",
            title: "Codex CLI Desktop",
            version: packageMetadata.version,
          },
          capabilities: {
            experimentalApi: true,
            requestAttestation: false,
            requiredHumanApproval: true,
          },
        },
        20_000,
      );

      if (!initialized || typeof initialized.userAgent !== "string") {
        throw new Error("Codex App Server 返回了无效的 initialize 响应。");
      }

      this.writeMessage({ method: "initialized", params: {} });
      this.connectedResult = {
        userAgent: initialized.userAgent,
        codexHome: initialized.codexHome,
        platformOs: initialized.platformOs,
      };
      this.reconnectAttempt = 0;
      this.setState("ready");
      this.emit("connected", this.connectedResult);
    } catch (error) {
      const message = errorMessage(error);
      this.emit("log", { level: "error", source: "electron", message });
      this.connectedResult = null;
      this.rejectPending(new Error(message));
      this.killChild();
      if (this.desired) {
        this.scheduleReconnect();
      } else {
        this.setState("stopped");
      }
    } finally {
      this.connecting = false;
    }
  }

  private bindChild(child: ChildProcessWithoutNullStreams, generation: number): void {
    child.stdout.on("data", (chunk: Buffer) => {
      if (generation !== this.generation || child !== this.child) {
        return;
      }
      this.stdoutBuffer += this.decoder.write(chunk);
      this.consumeStdoutBuffer();
    });

    child.stderr.on("data", (chunk: Buffer) => {
      if (generation !== this.generation || child !== this.child) {
        return;
      }
      const text = chunk.toString("utf8").trim();
      if (!text) {
        return;
      }
      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) {
          const noisyWarning =
            line.includes("failed to clean up stale arg0") ||
            line.includes("proceeding, even though we could not create PATH aliases");
          this.emit("log", {
            level: noisyWarning ? "info" : "warn",
            source: "codex-stderr",
            message: line.trim(),
          });
        }
      }
    });

    child.on("error", (error) => {
      if (generation === this.generation) {
        this.emit("log", {
          level: "error",
          source: "electron",
          message: `Codex 子进程错误：${error.message}`,
        });
      }
    });

    child.on("exit", (code, signal) => {
      if (generation !== this.generation || child !== this.child) {
        return;
      }
      this.child = null;
      this.connectedResult = null;
      this.stdoutBuffer += this.decoder.end();
      this.consumeStdoutBuffer();
      const detail = `Codex App Server 已退出（code=${code ?? "null"}, signal=${signal ?? "null"}）`;
      this.rejectPending(new Error(detail));
      this.emit("log", { level: "warn", source: "electron", message: detail });
      this.emit("disconnected", detail);
      if (this.desired) {
        this.scheduleReconnect();
      } else {
        this.setState("stopped");
      }
    });
  }

  private consumeStdoutBuffer(): void {
    let newlineIndex = this.stdoutBuffer.indexOf("\n");
    while (newlineIndex !== -1) {
      const line = this.stdoutBuffer.slice(0, newlineIndex).replace(/\r$/, "");
      this.stdoutBuffer = this.stdoutBuffer.slice(newlineIndex + 1);
      if (line.trim()) {
        this.consumeLine(line);
      }
      newlineIndex = this.stdoutBuffer.indexOf("\n");
    }
  }

  private consumeLine(line: string): void {
    let message: RpcMessage;
    try {
      message = JSON.parse(line) as RpcMessage;
    } catch {
      this.emit("log", {
        level: "warn",
        source: "codex-stdout",
        message: `忽略非 JSON 输出：${line.slice(0, 500)}`,
      });
      return;
    }

    if (message.id !== undefined && message.method === undefined) {
      const pending = this.pending.get(message.id);
      if (!pending) {
        return;
      }
      clearTimeout(pending.timeout);
      this.pending.delete(message.id);
      if (message.error) {
        const data =
          message.error.data === undefined ? "" : ` (${JSON.stringify(message.error.data)})`;
        pending.reject(
          new Error(
            `Codex App Server 请求失败：${pending.method}：${message.error.message ?? "未知错误"}${data}`,
          ),
        );
      } else {
        pending.resolve(message.result);
      }
      return;
    }

    if (message.method && message.id !== undefined) {
      this.emit("serverRequest", message.id, message.method, message.params ?? {});
      return;
    }

    if (message.method) {
      this.emit("notification", message.method, message.params ?? {});
    }
  }

  private writeMessage(message: Record<string, unknown>): void {
    if (!this.child || !this.child.stdin.writable) {
      throw new Error("Codex App Server 尚未连接。");
    }
    this.child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  private rejectPending(error: Error): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timeout);
      pending.reject(error);
    }
    this.pending.clear();
  }

  private scheduleReconnect(): void {
    if (!this.desired || this.reconnectTimer) {
      return;
    }
    this.reconnectAttempt += 1;
    const delay = RECONNECT_DELAYS[Math.min(this.reconnectAttempt - 1, RECONNECT_DELAYS.length - 1)];
    this.setState("reconnecting", `${delay}ms 后重连`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
  }

  private killChild(): void {
    const child = this.child;
    this.child = null;
    if (!child) {
      return;
    }
    try {
      child.stdin.end();
    } catch {
      // The pipe may already be closed.
    }
    try {
      child.kill();
    } catch {
      // Process may have already exited.
    }
  }

  private async terminateChild(child: ChildProcessWithoutNullStreams): Promise<void> {
    if (child.exitCode !== null || child.signalCode !== null) {
      return;
    }
    let timer: NodeJS.Timeout | null = null;
    const exited = new Promise<void>((resolve) => {
      child.once("exit", () => resolve());
      timer = setTimeout(resolve, 2_000);
    });
    try {
      child.stdin.end();
    } catch {
      // The pipe may already be closed.
    }
    try {
      child.kill();
    } catch {
      // Process may have already exited.
    }
    await exited;
    if (timer) {
      clearTimeout(timer);
    }
  }
}
