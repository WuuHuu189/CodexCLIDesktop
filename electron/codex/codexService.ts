import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import type {
  AccountSnapshot,
  BootstrapData,
  CodexLogEntry,
  ConfigSnapshot,
  ConfigWriteInput,
  ConnectionState,
  DiagnosticsSnapshot,
  FeatureRecord,
  HookGroup,
  JsonValue,
  LoginStartResult,
  MarketplaceAddInput,
  MarketplaceAddResult,
  McpOauthLoginResult,
  McpResourceReadInput,
  McpServerConfigInput,
  McpServerConfigRecord,
  McpServerRecord,
  McpToolCallInput,
  ModelOption,
  NotificationEnvelope,
  PermissionProfile,
  PluginCatalogSnapshot,
  PluginDetailRecord,
  PluginInstallInput,
  PluginInstallResult,
  PluginRecord,
  PluginSearchRecord,
  PluginSearchResultPage,
  ProjectRecord,
  ResolvedServerRequest,
  RuntimeStatus,
  ServerRequestEnvelope,
  SettingsSnapshot,
  SkillEnablementInput,
  SkillGroup,
  ThreadListQuery,
  ThreadListResult,
  ThreadRecord,
  ThreadResumeResult,
  ThreadSearchResultPage,
  ThreadStartInput,
  ThreadStartResult,
  ThreadStatus,
  TurnRecord,
  TurnStartInput,
  TurnStartResult,
} from "../../src/shared/contracts";
import { locateCodexBinary, resolveCodexHome, type CodexBinaryInfo } from "./binaryLocator";
import { AppServerClient } from "./rpcClient";

type JsonObject = Record<string, unknown>;

interface CodexServiceEvents {
  runtime: [status: RuntimeStatus];
  notification: [event: NotificationEnvelope];
  serverRequest: [event: ServerRequestEnvelope];
  serverRequestResolved: [event: ResolvedServerRequest];
  log: [entry: CodexLogEntry];
}

const DISPLAY_THREAD_SOURCES = [
  "cli",
  "vscode",
  "exec",
  "appServer",
  "unknown",
] as const;

function asObject(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => String(item)) : [];
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isThreadWriterConflict(error: unknown): boolean {
  return /already has an active writer|active writer/i.test(errorMessage(error));
}

function isThreadNotLoadedError(error: unknown): boolean {
  return /not (?:currently )?loaded|thread.*not found|unknown thread|no such thread/i.test(
    errorMessage(error),
  );
}

function isThreadArchivedError(error: unknown): boolean {
  return /session .* is archived|thread .* is archived|codex unarchive/i.test(
    errorMessage(error),
  );
}

function threadArchivedError(error: unknown): Error {
  return new Error(
    "[THREAD_ARCHIVED] 该对话已归档，恢复后才能继续发送。请点击“恢复会话并继续”。" +
      `原始错误：${errorMessage(error)}`,
  );
}

function threadWriterConflictError(error: unknown): Error {
  return new Error(
    "该会话正在另一个 Codex 客户端或后台任务中运行，当前 App Server 无法取得线程写锁。" +
      "请先中断或关闭占用该会话的终端/桌面窗口，或新建会话继续。" +
      `原始错误：${errorMessage(error)}`,
  );
}

function sanitizeConfigValue(value: unknown, keyHint = ""): unknown {
  const sensitiveKey = /(token|secret|password|api[_-]?key|authorization|bearer|cookie)/i;
  if (keyHint && sensitiveKey.test(keyHint)) {
    return value === null || value === undefined || value === "" ? value : "••••••••";
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeConfigValue(item));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as JsonObject).map(([key, item]) => [
        key,
        sanitizeConfigValue(item, key),
      ]),
    );
  }
  return value;
}

function mapThreadStatus(value: unknown): ThreadStatus {
  const status = asObject(value);
  const type = asString(status.type, "notLoaded");
  if (type === "active" || type === "idle" || type === "systemError" || type === "notLoaded") {
    return {
      type,
      activeFlags: Array.isArray(status.activeFlags)
        ? status.activeFlags.map((flag) => String(flag))
        : undefined,
    };
  }
  return { type: "notLoaded" };
}

function mapTurn(value: unknown): TurnRecord {
  const turn = asObject(value);
  const error = turn.error && typeof turn.error === "object" ? (turn.error as TurnRecord["error"]) : null;
  return {
    id: asString(turn.id),
    clientTurnId: asNullableString(turn.clientTurnId),
    rootTurnId: asNullableString(turn.rootTurnId),
    items: Array.isArray(turn.items)
      ? turn.items.map((item) => asObject(item) as ThreadRecord["turns"][number]["items"][number])
      : [],
    itemsView: asString(turn.itemsView, ""),
    status: asString(turn.status, "unknown"),
    error,
    startedAt: typeof turn.startedAt === "number" ? turn.startedAt : null,
    completedAt: typeof turn.completedAt === "number" ? turn.completedAt : null,
    durationMs: typeof turn.durationMs === "number" ? turn.durationMs : null,
  };
}

function mapThread(value: unknown): ThreadRecord {
  const thread = asObject(value);
  return {
    id: asString(thread.id),
    sessionId: asString(thread.sessionId),
    forkedFromId: asNullableString(thread.forkedFromId),
    parentThreadId: asNullableString(thread.parentThreadId),
    preview: asString(thread.preview),
    name: asNullableString(thread.name),
    cwd: asString(thread.cwd),
    projectId: asNullableString(thread.projectId),
    model: asNullableString(thread.model),
    modelProvider: asString(thread.modelProvider),
    reasoningEffort: asNullableString(thread.reasoningEffort),
    status: mapThreadStatus(thread.status),
    ephemeral: Boolean(thread.ephemeral),
    createdAt: asNumber(thread.createdAt),
    updatedAt: asNumber(thread.updatedAt),
    recencyAt: typeof thread.recencyAt === "number" ? thread.recencyAt : null,
    cliVersion: asString(thread.cliVersion),
    source: thread.source,
    canAcceptDirectInput:
      typeof thread.canAcceptDirectInput === "boolean" ? thread.canAcceptDirectInput : null,
    turns: Array.isArray(thread.turns) ? thread.turns.map(mapTurn) : [],
  };
}

function mapProject(value: unknown): ProjectRecord {
  const project = asObject(value);
  const metadata = asObject(project.metadata);
  return {
    id: asString(project.id),
    name: asString(project.name),
    roots: Array.isArray(project.roots)
      ? project.roots
          .map((root) => asObject(root))
          .filter((root) => typeof root.path === "string")
          .map((root) => ({ path: String(root.path) }))
      : [],
    metadata: Object.fromEntries(
      Object.entries(metadata).map(([key, item]) => [key, String(item)]),
    ),
    createdAt: asNumber(project.createdAt),
    updatedAt: asNumber(project.updatedAt),
    recencyAt: typeof project.recencyAt === "number" ? project.recencyAt : null,
  };
}

function emptyConfig(): ConfigSnapshot {
  return { config: {}, origins: {}, layers: null };
}

function emptyAccount(): AccountSnapshot {
  return { account: null, userId: null, requiresOpenaiAuth: false };
}

function mapMcpServerRecord(value: unknown): McpServerRecord {
  const item = asObject(value);
  return {
    name: asString(item.name),
    runtimeStatus: asNullableString(item.runtimeStatus),
    pluginId: asNullableString(item.pluginId),
    httpOrigin: asNullableString(item.httpOrigin),
    serverInfo:
      item.serverInfo && typeof item.serverInfo === "object"
        ? (item.serverInfo as JsonObject)
        : null,
    tools: asObject(item.tools),
    resources: Array.isArray(item.resources) ? item.resources : [],
    resourceTemplates: Array.isArray(item.resourceTemplates)
      ? item.resourceTemplates
      : [],
    authStatus: asString(item.authStatus, "unknown"),
    toolsError: asNullableString(item.toolsError),
  };
}

function mapSkillGroups(raw: unknown): SkillGroup[] {
  const data = asObject(raw).data;
  return Array.isArray(data)
    ? data.map((entry) => {
        const group = asObject(entry);
        return {
          cwd: asString(group.cwd),
          skills: Array.isArray(group.skills)
            ? group.skills.map((skill) => {
                const item = asObject(skill);
                return {
                  name: asString(item.name),
                  description: asString(item.description),
                  shortDescription:
                    asNullableString(item.shortDescription) ?? undefined,
                  path: asString(item.path),
                  scope: asString(item.scope),
                  enabled: Boolean(item.enabled),
                  pluginId: asNullableString(item.pluginId),
                  interface: item.interface,
                };
              })
            : [],
          errors: Array.isArray(group.errors)
            ? group.errors.map((error) => {
                const item = asObject(error);
                return {
                  path: asString(item.path),
                  message: asString(item.message),
                };
              })
            : [],
        };
      })
    : [];
}

function mapPluginSummary(
  pluginValue: unknown,
  marketplaceName: string,
  marketplacePath: string | null = null,
): PluginRecord {
  const plugin = asObject(pluginValue);
  const pluginInterface = asObject(plugin.interface);
  return {
    id: asString(plugin.id),
    name: asString(plugin.name, asString(plugin.id)),
    version: asNullableString(plugin.version),
    localVersion: asNullableString(plugin.localVersion),
    installed: Boolean(plugin.installed),
    enabled: Boolean(plugin.enabled),
    description:
      asNullableString(pluginInterface.shortDescription) ??
      asNullableString(pluginInterface.longDescription) ??
      asNullableString(plugin.description),
    keywords: Array.isArray(plugin.keywords)
      ? plugin.keywords.map((keyword) => String(keyword))
      : [],
    marketplace: marketplaceName,
    availability: plugin.availability,
    ...(marketplacePath !== null ? { marketplacePath } : {}),
  };
}

function mapPluginCatalog(raw: unknown): PluginCatalogSnapshot {
  const response = asObject(raw);
  const marketplaces = Array.isArray(response.marketplaces)
    ? response.marketplaces
    : [];
  const plugins = marketplaces.flatMap((marketplaceValue) => {
    const marketplace = asObject(marketplaceValue);
    const marketplaceName = asString(marketplace.name, "marketplace");
    const marketplacePath = asNullableString(marketplace.path);
    return (Array.isArray(marketplace.plugins) ? marketplace.plugins : []).map(
      (plugin) => mapPluginSummary(plugin, marketplaceName, marketplacePath),
    );
  });
  return {
    plugins,
    marketplaces: marketplaces.map((marketplaceValue) => {
      const marketplace = asObject(marketplaceValue);
      return {
        name: asString(marketplace.name),
        path: asNullableString(marketplace.path),
        pluginCount: Array.isArray(marketplace.plugins)
          ? marketplace.plugins.length
          : 0,
      };
    }),
    errors: Array.isArray(response.marketplaceLoadErrors)
      ? response.marketplaceLoadErrors.map((errorValue) => {
          const item = asObject(errorValue);
          return {
            marketplace: asString(
              item.marketplaceName,
              asString(item.name, "marketplace"),
            ),
            message: asString(item.message, asString(item.error, "加载失败")),
          };
        })
      : [],
  };
}

function mapHookGroups(raw: unknown): HookGroup[] {
  const data = asObject(raw).data;
  return Array.isArray(data)
    ? data.map((entry) => {
        const group = asObject(entry);
        return {
          cwd: asString(group.cwd),
          hooks: (Array.isArray(group.hooks) ? group.hooks : []).map(
            (hookValue) => {
              const hook = asObject(hookValue);
              return {
                key: asString(hook.key),
                eventName: asString(hook.eventName),
                handlerType: asString(hook.handlerType),
                command: asNullableString(hook.command),
                server: asNullableString(hook.server),
                tool: asNullableString(hook.tool),
                enabled: Boolean(hook.enabled),
                trustStatus: asString(hook.trustStatus, "unknown"),
                source: asString(hook.source, "unknown"),
                sourcePath: asString(hook.sourcePath),
                pluginId: asNullableString(hook.pluginId),
                isManaged: Boolean(hook.isManaged),
                timeoutSec: asNumber(hook.timeoutSec),
              };
            },
          ),
          errors: (Array.isArray(group.errors) ? group.errors : []).map(
            (errorValue) => {
              const item = asObject(errorValue);
              return {
                path: asString(item.path),
                message: asString(item.message),
              };
            },
          ),
          warnings: stringArray(group.warnings),
        };
      })
    : [];
}

export class CodexService extends EventEmitter<CodexServiceEvents> {
  private client: AppServerClient | null = null;
  private binaryInfo: CodexBinaryInfo | null = null;
  private initializePromise: Promise<void> | null = null;
  private runtimeStatus: RuntimeStatus = {
    state: "stopped",
    binaryPath: null,
    cliVersion: null,
    codexHome: resolveCodexHome(),
    serverUserAgent: null,
    reconnectAttempt: 0,
    lastConnectedAt: null,
    error: null,
  };
  private logs: CodexLogEntry[] = [];
  private nextLogId = 1;
  private notificationSequence = 0;
  private activeTurns = new Map<string, { threadId: string; turnId: string }>();
  private loadedThreadIds = new Set<string>();
  private resumeOperations = new Map<string, Promise<ThreadResumeResult>>();

  get status(): RuntimeStatus {
    return { ...this.runtimeStatus };
  }

  get recentlyInterruptedTurns(): Array<{ threadId: string; turnId: string }> {
    return [...this.activeTurns.values()];
  }

  get hasActiveTurns(): boolean {
    return this.activeTurns.size > 0;
  }

  async connect(): Promise<void> {
    if (this.initializePromise) {
      return this.initializePromise;
    }
    this.initializePromise = this.initialize().finally(() => {
      this.initializePromise = null;
    });
    return this.initializePromise;
  }

  async ensureConnected(): Promise<void> {
    if (this.client?.isReady) {
      return;
    }
    await this.connect();
    if (!this.client?.isReady) {
      throw new Error(this.runtimeStatus.error || "Codex App Server 尚未就绪。");
    }
  }

  async reconnect(): Promise<RuntimeStatus> {
    if (this.client) {
      await this.client.reconnect();
      return this.status;
    }
    await this.connect();
    return this.status;
  }

  async stop(): Promise<void> {
    this.loadedThreadIds.clear();
    this.resumeOperations.clear();
    if (this.client) {
      await this.client.stop();
      this.client = null;
    }
    this.updateRuntime({ state: "stopped", error: null });
  }

  async interruptActiveTurns(): Promise<void> {
    const active = [...this.activeTurns.values()];
    await Promise.allSettled(
      active.map((turn) =>
        this.request("turn/interrupt", { threadId: turn.threadId, turnId: turn.turnId }, 10_000),
      ),
    );
    this.activeTurns.clear();
  }

  async bootstrap(): Promise<BootstrapData> {
    await this.ensureConnected();
    const [models, account, projects, threads, config] = await Promise.all([
      this.listModels().catch(() => []),
      this.getAccount().catch(() => emptyAccount()),
      this.listProjects().catch(() => []),
      this.listThreads({ limit: 50 }).catch(() => ({
        data: [],
        nextCursor: null,
      })),
      this.getConfig().catch(() => emptyConfig()),
    ]);
    return {
      runtime: this.status,
      models,
      account,
      projects,
      threads,
      config,
    };
  }

  async listModels(): Promise<ModelOption[]> {
    const response = asObject(
      await this.request("model/list", { limit: 100, includeHidden: false }),
    );
    const data = Array.isArray(response.data) ? response.data : [];
    return data.map((value) => {
      const model = asObject(value);
      return {
        id: asString(model.id),
        model: asString(model.model, asString(model.id)),
        displayName: asString(model.displayName, asString(model.model, asString(model.id))),
        description: asString(model.description),
        hidden: Boolean(model.hidden),
        isDefault: Boolean(model.isDefault),
        defaultReasoningEffort: asString(model.defaultReasoningEffort, "medium"),
        supportedReasoningEfforts: Array.isArray(model.supportedReasoningEfforts)
          ? model.supportedReasoningEfforts.map((entry) => {
              const option = asObject(entry);
              return {
                reasoningEffort: asString(option.reasoningEffort, "medium"),
                description: asString(option.description),
              };
            })
          : [],
        inputModalities: Array.isArray(model.inputModalities)
          ? model.inputModalities.map((item) => String(item))
          : [],
      } satisfies ModelOption;
    });
  }

  async getAccount(): Promise<AccountSnapshot> {
    const response = asObject(
      await this.request("account/read", { refreshToken: false }),
    );
    const account = response.account as AccountSnapshot["account"];
    return {
      account: account ?? null,
      userId: asNullableString(response.userId),
      requiresOpenaiAuth: Boolean(response.requiresOpenaiAuth),
    };
  }

  async startChatGptLogin(): Promise<LoginStartResult> {
    const response = asObject(
      await this.request("account/login/start", { type: "chatgpt" }, 30_000),
    );
    if (response.type !== "chatgpt" || typeof response.authUrl !== "string") {
      throw new Error("官方 App Server 未返回 ChatGPT 浏览器登录地址。");
    }
    return {
      loginId: asString(response.loginId),
      authUrl: response.authUrl,
    };
  }

  async cancelLogin(loginId: string): Promise<void> {
    await this.request("account/login/cancel", { loginId }, 15_000);
  }

  async logout(): Promise<void> {
    await this.request("account/logout", {}, 30_000);
  }

  async listProjects(): Promise<ProjectRecord[]> {
    const response = asObject(
      await this.request("project/list", {
        limit: 100,
        sortKey: "recencyAt",
        sortDirection: "desc",
      }),
    );
    return Array.isArray(response.data) ? response.data.map(mapProject) : [];
  }

  async importProject(input: { name: string; root: string }): Promise<ProjectRecord> {
    const response = asObject(
      await this.request("project/create", {
        name: input.name.trim() || input.root,
        roots: [{ path: input.root }],
        idempotencyKey: randomUUID(),
      }),
    );
    return mapProject(response.project);
  }

  async updateProject(projectId: string, name: string): Promise<ProjectRecord> {
    const response = asObject(
      await this.request("project/update", {
        projectId,
        name: name.trim(),
      }),
    );
    return mapProject(response.project);
  }

  async deleteProject(projectId: string): Promise<void> {
    await this.request("project/delete", { projectId });
  }

  async listThreads(query: ThreadListQuery = {}): Promise<ThreadListResult> {
    const params: JsonObject = {
      limit: query.limit ?? 50,
      cursor: query.cursor ?? null,
      sortKey: "updated_at",
      sortDirection: "desc",
      archived: query.archived ?? false,
      sourceKinds: [...DISPLAY_THREAD_SOURCES],
    };
    if (query.projectId !== undefined) {
      params.projectId = query.projectId;
    }
    if (query.cwd) {
      params.cwd = query.cwd;
    }
    if (query.searchTerm?.trim()) {
      params.searchTerm = query.searchTerm.trim();
    }

    const response = asObject(await this.request("thread/list", params));
    return {
      data: Array.isArray(response.data) ? response.data.map(mapThread) : [],
      nextCursor: asNullableString(response.nextCursor),
      backwardsCursor: asNullableString(response.backwardsCursor),
      readStates:
        response.readStates && typeof response.readStates === "object"
          ? (response.readStates as Record<string, unknown>)
          : null,
    };
  }

  async searchThreads(searchTerm: string, archived = false): Promise<ThreadSearchResultPage> {
    const response = asObject(
      await this.request("thread/search", {
        searchTerm,
        archived,
        limit: 50,
        sortKey: "recency_at",
        sortDirection: "desc",
        sourceKinds: [...DISPLAY_THREAD_SOURCES],
      }),
    );
    return {
      data: Array.isArray(response.data)
        ? response.data.map((value) => {
            const result = asObject(value);
            return {
              thread: mapThread(result.thread),
              snippet: asString(result.snippet),
            };
          })
        : [],
      nextCursor: asNullableString(response.nextCursor),
    };
  }

  async readThread(threadId: string): Promise<ThreadRecord> {
    const response = asObject(
      await this.request("thread/read", { threadId, includeTurns: true }, 45_000),
    );
    const thread = mapThread(response.thread);

    if (thread.turns.length === 0) {
      try {
        const turnsResponse = asObject(
          await this.request(
            "thread/turns/list",
            {
              threadId,
              limit: 100,
              sortDirection: "desc",
              itemsView: "full",
            },
            45_000,
          ),
        );
        const turns = Array.isArray(turnsResponse.data)
          ? turnsResponse.data.map(mapTurn).reverse()
          : [];
        thread.turns = turns;
      } catch (error) {
        this.appendLog("warn", "rpc", `读取分页回合失败：${errorMessage(error)}`);
      }
    }
    return thread;
  }

  async startThread(input: ThreadStartInput): Promise<ThreadStartResult> {
    const response = asObject(
      await this.request(
        "thread/start",
        {
          cwd: input.cwd ?? null,
          projectId: input.projectId ?? null,
          model: input.model ?? null,
          approvalPolicy: input.approvalPolicy ?? null,
          sandbox: input.sandbox ?? null,
          ephemeral: input.ephemeral ?? false,
        },
        45_000,
      ),
    );
    const thread = mapThread(response.thread);
    this.loadedThreadIds.add(thread.id);
    return {
      thread,
      model: asString(response.model),
      modelProvider: asString(response.modelProvider),
      cwd: asString(response.cwd),
      approvalPolicy: (response.approvalPolicy as ThreadStartResult["approvalPolicy"]) ?? "on-request",
      sandbox: asObject(response.sandbox),
      activePermissionProfile:
        (response.activePermissionProfile as ThreadStartResult["activePermissionProfile"]) ??
        null,
      reasoningEffort: asNullableString(response.reasoningEffort),
    };
  }

  async resumeThread(threadId: string): Promise<ThreadResumeResult> {
    if (this.loadedThreadIds.has(threadId)) {
      return { thread: await this.readThread(threadId) };
    }
    const existingOperation = this.resumeOperations.get(threadId);
    if (existingOperation) {
      return existingOperation;
    }
    const operation = this.resumeThreadFromServer(threadId).finally(() => {
      if (this.resumeOperations.get(threadId) === operation) {
        this.resumeOperations.delete(threadId);
      }
    });
    this.resumeOperations.set(threadId, operation);
    return operation;
  }

  private async resumeThreadFromServer(threadId: string): Promise<ThreadResumeResult> {
    let response: JsonObject;
    try {
      response = asObject(
        await this.request(
          "thread/resume",
          {
            threadId,
            initialTurnsPage: {
              limit: 100,
              sortDirection: "desc",
              itemsView: "full",
            },
          },
          45_000,
        ),
      );
    } catch (error) {
      if (isThreadArchivedError(error)) {
        throw threadArchivedError(error);
      }
      if (isThreadWriterConflict(error)) {
        throw threadWriterConflictError(error);
      }
      throw error;
    }
    const thread = mapThread(response.thread);
    this.loadedThreadIds.add(thread.id || threadId);
    if (thread.turns.length === 0 && response.initialTurnsPage) {
      const page = asObject(response.initialTurnsPage);
      if (Array.isArray(page.data)) {
        thread.turns = page.data.map(mapTurn).reverse();
      }
    }
    if (thread.turns.length === 0) {
      return { thread: await this.readThread(threadId) };
    }
    return { thread };
  }

  private async ensureThreadLoaded(threadId: string): Promise<void> {
    if (this.loadedThreadIds.has(threadId)) {
      return;
    }
    await this.resumeThread(threadId);
  }

  /*
   * A stdio App Server keeps an exclusive writer lock for every loaded thread.
   * thread/resume is therefore only valid when this process has not already
   * loaded the thread. Keep that state out of the renderer and retry once if
   * the server reports that an idle thread was unloaded between turns.
   */
  private async startTurnOnServer(params: JsonObject): Promise<JsonObject> {
    const threadId = asString(params.threadId);
    await this.ensureThreadLoaded(threadId);
    try {
      return asObject(await this.request("turn/start", params, 45_000));
    } catch (error) {
      if (isThreadArchivedError(error)) {
        throw threadArchivedError(error);
      }
      if (isThreadWriterConflict(error)) {
        throw threadWriterConflictError(error);
      }
      if (!this.loadedThreadIds.has(threadId) || !isThreadNotLoadedError(error)) {
        throw error;
      }
      this.loadedThreadIds.delete(threadId);
      await this.ensureThreadLoaded(threadId);
      try {
        return asObject(await this.request("turn/start", params, 45_000));
      } catch (retryError) {
        if (isThreadArchivedError(retryError)) {
          throw threadArchivedError(retryError);
        }
        if (isThreadWriterConflict(retryError)) {
          throw threadWriterConflictError(retryError);
        }
        throw retryError;
      }
    }
  }

  async sendTurn(input: TurnStartInput): Promise<TurnStartResult> {
    if (!input.text.trim() && !(input.localImages?.length ?? 0)) {
      throw new Error("消息内容不能为空。");
    }

    const inputItems: JsonObject[] = [];
    if (input.text) {
      inputItems.push({
        type: "text",
        text: input.text,
        text_elements: [],
      });
    }
    for (const imagePath of input.localImages ?? []) {
      inputItems.push({ type: "localImage", path: imagePath });
    }

    const params: JsonObject = {
      threadId: input.threadId,
      input: inputItems,
      clientUserMessageId: randomUUID(),
      model: input.model ?? null,
      effort: input.effort ?? null,
      approvalPolicy: input.approvalPolicy ?? null,
      cwd: input.cwd ?? null,
    };
    if (input.sandboxPolicy) {
      params.sandboxPolicy = input.sandboxPolicy;
    }

    const response = await this.startTurnOnServer(params);
    return { turn: mapTurn(response.turn) };
  }

  async steerTurn(threadId: string, turnId: string, text: string): Promise<{ turnId: string }> {
    const response = asObject(
      await this.request(
        "turn/steer",
        {
          threadId,
          expectedTurnId: turnId,
          input: [{ type: "text", text, text_elements: [] }],
        },
        30_000,
      ),
    );
    return { turnId: asString(response.turnId, turnId) };
  }

  async interruptTurn(threadId: string, turnId: string): Promise<void> {
    await this.request("turn/interrupt", { threadId, turnId }, 15_000);
    this.activeTurns.delete(`${threadId}:${turnId}`);
  }

  async renameThread(threadId: string, name: string): Promise<void> {
    await this.request("thread/name/set", { threadId, name: name.trim() });
  }

  async archiveThread(threadId: string): Promise<void> {
    await this.request("thread/archive", { threadId });
  }

  async unarchiveThread(threadId: string): Promise<void> {
    await this.request("thread/unarchive", { threadId });
  }

  async deleteThread(threadId: string): Promise<void> {
    await this.request("thread/delete", { threadId });
    this.loadedThreadIds.delete(threadId);
  }

  async forkThread(threadId: string): Promise<ThreadRecord> {
    const response = asObject(await this.request("thread/fork", { threadId }, 45_000));
    const thread = mapThread(response.thread);
    this.loadedThreadIds.add(thread.id);
    return thread.turns.length > 0 ? thread : this.readThread(thread.id);
  }

  async updateThreadSettings(
    threadId: string,
    input: {
      cwd?: string;
      model?: string;
      effort?: string;
      approvalPolicy?: "untrusted" | "on-request" | "never";
      sandboxPolicy?: TurnStartInput["sandboxPolicy"];
    },
  ): Promise<void> {
    const params: Record<string, unknown> = { threadId };
    if (input.cwd !== undefined) {
      params.cwd = input.cwd;
    }
    if (input.model !== undefined) {
      params.model = input.model;
    }
    if (input.effort !== undefined) {
      params.effort = input.effort;
    }
    if (input.approvalPolicy !== undefined) {
      params.approvalPolicy = input.approvalPolicy;
    }
    if (input.sandboxPolicy !== undefined) {
      params.sandboxPolicy = input.sandboxPolicy;
    }
    await this.request("thread/settings/update", params);
  }

  async getConfig(cwd?: string | null): Promise<ConfigSnapshot> {
    const response = asObject(
      await this.request("config/read", {
        includeLayers: true,
        cwd: cwd ?? null,
      }),
    );
    const rawLayers = Array.isArray(response.layers) ? response.layers : null;
    return {
      config: asObject(sanitizeConfigValue(response.config)),
      origins: asObject(response.origins),
      layers: rawLayers
        ? rawLayers.map((layer) => {
            const value = asObject(layer);
            return {
              name: value.name,
              version: asString(value.version),
              config: sanitizeConfigValue(value.config),
              disabledReason: asNullableString(value.disabledReason),
            };
          })
        : null,
    };
  }

  async writeConfig(input: ConfigWriteInput): Promise<JsonObject> {
    return asObject(
      await this.request(
        "config/value/write",
        {
          keyPath: input.keyPath,
          value: input.value,
          mergeStrategy: input.mergeStrategy ?? "replace",
        },
        30_000,
      ),
    );
  }

  async getSettingsSnapshot(cwd?: string | null): Promise<SettingsSnapshot> {
    await this.ensureConnected();
    const warnings: string[] = [];
    const attempt = async <T>(label: string, operation: Promise<T>, fallback: T): Promise<T> => {
      try {
        return await operation;
      } catch (error) {
        warnings.push(`${label}：${errorMessage(error)}`);
        return fallback;
      }
    };

    const [
      config,
      account,
      permissions,
      skills,
      mcpServers,
      plugins,
      features,
      hooks,
    ] = await Promise.all([
        attempt("读取配置", this.getConfig(cwd), emptyConfig()),
        attempt("读取账户", this.getAccount(), emptyAccount()),
        attempt<PermissionProfile[]>(
          "读取权限配置",
          this.request("permissionProfile/list", { limit: 100, cwd: cwd ?? null }).then(
            (raw) =>
              (Array.isArray(asObject(raw).data) ? (asObject(raw).data as unknown[]) : []).map(
                (value) => {
                  const profile = asObject(value);
                  return {
                    id: asString(profile.id),
                    description: asNullableString(profile.description),
                    allowed: Boolean(profile.allowed),
                  };
                },
              ),
          ),
          [],
        ),
        attempt<SkillGroup[]>(
          "读取 Skills",
          this.request("skills/list", {
            cwds: cwd ? [cwd] : [],
            forceReload: false,
          }).then(mapSkillGroups),
          [],
        ),
        attempt<McpServerRecord[]>(
          "读取 MCP",
          this.request(
            "mcpServerStatus/list",
            { limit: 100, detail: "toolsAndAuthOnly" },
            35_000,
          ).then((raw) => {
            const data = asObject(raw).data;
            return Array.isArray(data)
              ? data.map(mapMcpServerRecord)
              : [];
          }),
          [],
        ),
        attempt<PluginRecord[]>(
          "读取 Plugins",
          this.request(
            "plugin/list",
            {
              cwds: cwd ? [cwd] : null,
              forceRefetch: false,
            },
            35_000,
          ).then((raw) => mapPluginCatalog(raw).plugins),
          [],
        ),
        attempt<FeatureRecord[]>(
          "读取实验功能",
          this.request("experimentalFeature/list", { limit: 100 }).then((raw) => {
            const data = asObject(raw).data;
            return Array.isArray(data)
              ? data.map((value) => {
                  const feature = asObject(value);
                  return {
                    name: asString(feature.name),
                    stage: asString(feature.stage, "unknown"),
                    displayName: asNullableString(feature.displayName),
                    description: asNullableString(feature.description),
                    enabled: Boolean(feature.enabled),
                    defaultEnabled: Boolean(feature.defaultEnabled),
                  };
                })
              : [];
          }),
          [],
        ),
        attempt<HookGroup[]>(
          "读取 Hooks",
          this.request("hooks/list", {
            cwds: cwd ? [cwd] : [],
          }).then(mapHookGroups),
          [],
        ),
      ]);

    return {
      config,
      account,
      permissionProfiles: permissions,
      skills,
      mcpServers,
      plugins,
      features,
      hooks,
      warnings,
    };
  }

  private async readRawConfig(cwd?: string | null): Promise<JsonObject> {
    const response = asObject(
      await this.request("config/read", {
        includeLayers: false,
        cwd: cwd ?? null,
      }),
    );
    return asObject(response.config);
  }

  private assertMcpServerName(name: string): string {
    const normalized = name.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(normalized)) {
      throw new Error("MCP Server 名称只能包含字母、数字、下划线和连字符，且最长 64 个字符。");
    }
    return normalized;
  }

  async listMcpConfigs(): Promise<McpServerConfigRecord[]> {
    const config = await this.readRawConfig();
    const servers = asObject(config.mcp_servers);
    return Object.entries(servers).map(([name, value]) => {
      const server = asObject(value);
      const command = asNullableString(server.command);
      const url = asNullableString(server.url);
      return {
        name,
        transport: url ? "http" : command ? "stdio" : "unknown",
        command,
        args: stringArray(server.args),
        cwd: asNullableString(server.cwd),
        url,
        envKeys: Object.keys(asObject(server.env)),
        httpHeaderKeys: Object.keys(asObject(server.http_headers)),
        bearerTokenEnvVar: asNullableString(server.bearer_token_env_var),
        startupTimeoutSec: asNullableNumber(server.startup_timeout_sec),
        toolTimeoutSec: asNullableNumber(server.tool_timeout_sec),
        enabled: server.enabled !== false,
        required: Boolean(server.required),
      };
    });
  }

  async saveMcpServer(input: McpServerConfigInput): Promise<void> {
    const name = this.assertMcpServerName(input.name);
    const rawConfig = await this.readRawConfig();
    const servers = asObject(rawConfig.mcp_servers);
    const current = asObject(servers[name]);
    const next: JsonObject = { ...current };

    if (input.transport === "stdio") {
      const command = input.command?.trim() ?? "";
      if (!command) {
        throw new Error("stdio MCP Server 必须填写启动命令。");
      }
      next.command = command;
      next.args = input.args ?? [];
      const cwd = input.cwd?.trim() ?? "";
      if (cwd) {
        next.cwd = cwd;
      } else {
        delete next.cwd;
      }
      delete next.url;
    } else {
      const url = input.url?.trim() ?? "";
      if (!/^https?:\/\//i.test(url)) {
        throw new Error("HTTP MCP Server 必须填写有效的 http/https URL。");
      }
      next.url = url;
      delete next.command;
      delete next.args;
      delete next.cwd;
    }

    const bearerTokenEnvVar = input.bearerTokenEnvVar?.trim() ?? "";
    if (bearerTokenEnvVar) {
      next.bearer_token_env_var = bearerTokenEnvVar;
    } else {
      delete next.bearer_token_env_var;
    }
    if (input.startupTimeoutSec === null || input.startupTimeoutSec === undefined) {
      delete next.startup_timeout_sec;
    } else if (
      Number.isFinite(input.startupTimeoutSec) &&
      input.startupTimeoutSec > 0
    ) {
      next.startup_timeout_sec = Math.round(input.startupTimeoutSec);
    }
    if (input.toolTimeoutSec === null || input.toolTimeoutSec === undefined) {
      delete next.tool_timeout_sec;
    } else if (Number.isFinite(input.toolTimeoutSec) && input.toolTimeoutSec > 0) {
      next.tool_timeout_sec = Math.round(input.toolTimeoutSec);
    }
    if (typeof input.enabled === "boolean") {
      next.enabled = input.enabled;
    }
    if (typeof input.required === "boolean") {
      next.required = input.required;
    }

    const applyPatch = (
      key: "env" | "http_headers",
      patch: Record<string, string | null> | undefined,
    ) => {
      if (!patch || Object.keys(patch).length === 0) {
        return;
      }
      const merged = { ...asObject(current[key]) };
      for (const [entryKey, entryValue] of Object.entries(patch)) {
        const normalizedKey = entryKey.trim();
        if (!normalizedKey) {
          continue;
        }
        if (entryValue === null) {
          delete merged[normalizedKey];
        } else {
          merged[normalizedKey] = entryValue;
        }
      }
      if (Object.keys(merged).length > 0) {
        next[key] = merged;
      } else {
        delete next[key];
      }
    };
    applyPatch("env", input.envPatch);
    applyPatch("http_headers", input.httpHeadersPatch);

    await this.request(
      "config/value/write",
      {
        keyPath: `mcp_servers.${name}`,
        value: next,
        mergeStrategy: "replace",
      },
      30_000,
    );
    await this.request("config/mcpServer/reload", {}, 60_000);
  }

  async deleteMcpServer(name: string): Promise<void> {
    const normalized = this.assertMcpServerName(name);
    await this.request(
      "config/value/write",
      {
        keyPath: `mcp_servers.${normalized}`,
        value: null,
        mergeStrategy: "replace",
      },
      30_000,
    );
    await this.request("config/mcpServer/reload", {}, 60_000);
  }

  async reloadMcpServers(): Promise<void> {
    await this.request("config/mcpServer/reload", {}, 60_000);
  }

  async startMcpOauthLogin(name: string): Promise<McpOauthLoginResult> {
    const normalized = this.assertMcpServerName(name);
    const response = asObject(
      await this.request(
        "mcpServer/oauth/login",
        {
          name: normalized,
          timeoutSecs: 300,
        },
        310_000,
      ),
    );
    return {
      authorizationUrl: asString(response.authorizationUrl),
    };
  }

  async getMcpServerDetail(name: string): Promise<McpServerRecord> {
    const normalized = this.assertMcpServerName(name);
    const response = asObject(
      await this.request(
        "mcpServerStatus/list",
        {
          limit: 1,
          detail: "full",
          serverName: normalized,
        },
        60_000,
      ),
    );
    const data = Array.isArray(response.data) ? response.data : [];
    return mapMcpServerRecord(data[0] ?? { name: normalized });
  }

  async callMcpTool(input: McpToolCallInput): Promise<JsonValue> {
    const response = await this.request(
      "mcpServer/tool/call",
      {
        threadId: input.threadId,
        server: input.server,
        tool: input.tool,
        arguments: input.arguments ?? {},
      },
      120_000,
    );
    return response as JsonValue;
  }

  async readMcpResource(input: McpResourceReadInput): Promise<JsonValue> {
    const response = await this.request(
      "mcpServer/resource/read",
      {
        server: input.server,
        uri: input.uri,
        threadId: input.threadId ?? null,
      },
      60_000,
    );
    return response as JsonValue;
  }

  async reloadSkills(cwd?: string | null): Promise<void> {
    await this.request("skills/list", {
      cwds: cwd ? [cwd] : [],
      forceReload: true,
    });
  }

  async setSkillEnabled(input: SkillEnablementInput): Promise<void> {
    const params: JsonObject = { enabled: input.enabled };
    if (input.path) {
      params.path = input.path;
    } else if (input.name) {
      params.name = input.name;
    } else {
      throw new Error("启用或停用 Skill 时必须提供名称或路径。");
    }
    await this.request("skills/config/write", params, 30_000);
  }

  async setSkillExtraRoots(roots: string[]): Promise<void> {
    const normalized = [
      ...new Set(roots.map((root) => root.trim()).filter(Boolean)),
    ];
    await this.request(
      "skills/extraRoots/set",
      { extraRoots: normalized },
      30_000,
    );
  }

  async getPluginCatalog(
    cwd?: string | null,
    forceRefetch = false,
  ): Promise<PluginCatalogSnapshot> {
    const response = await this.request(
      "plugin/list",
      {
        cwds: cwd ? [cwd] : null,
        forceRefetch,
      },
      60_000,
    );
    return mapPluginCatalog(response);
  }

  async searchPlugins(input: {
    searchTerm: string;
    cwd?: string | null;
    limit?: number;
  }): Promise<PluginSearchResultPage> {
    const response = asObject(
      await this.request(
        "plugin/search",
        {
          searchTerm: input.searchTerm.trim(),
          cwds: input.cwd ? [input.cwd] : null,
          limit: input.limit ?? 50,
        },
        60_000,
      ),
    );
    const data: PluginSearchRecord[] = (
      Array.isArray(response.data) ? response.data : []
    ).map((resultValue) => {
      const result = asObject(resultValue);
      const marketplaceName = asString(result.marketplaceName, "marketplace");
      const marketplacePath = asNullableString(result.marketplacePath);
      const plugin = mapPluginSummary(
        result.plugin,
        marketplaceName,
        marketplacePath,
      );
      return {
        ...plugin,
        marketplacePath,
      };
    });
    return {
      data,
      nextCursor: asNullableString(response.nextCursor),
    };
  }

  async readPlugin(input: {
    pluginName: string;
    marketplacePath?: string | null;
    remoteMarketplaceName?: string | null;
  }): Promise<PluginDetailRecord> {
    const params: JsonObject = { pluginName: input.pluginName };
    if (input.marketplacePath) {
      params.marketplacePath = input.marketplacePath;
    }
    if (input.remoteMarketplaceName) {
      params.remoteMarketplaceName = input.remoteMarketplaceName;
    }
    const response = asObject(
      await this.request("plugin/read", params, 60_000),
    );
    const detail = asObject(response.plugin);
    const marketplaceName = asString(detail.marketplaceName, "marketplace");
    const marketplacePath = asNullableString(detail.marketplacePath);
    const summary = mapPluginSummary(
      detail.summary ?? {},
      marketplaceName,
      marketplacePath,
    );
    return {
      summary,
      marketplacePath,
      description:
        asNullableString(detail.description) ?? summary.description ?? null,
      skills: (Array.isArray(detail.skills) ? detail.skills : [])
        .map((skillValue) => {
          const skill = asObject(skillValue);
          return asString(skill.name);
        })
        .filter(Boolean),
      mcpServers: stringArray(detail.mcpServers),
      apps: (Array.isArray(detail.apps) ? detail.apps : [])
        .map((appValue) => {
          const app = asObject(appValue);
          return asString(app.name, asString(app.id));
        })
        .filter(Boolean),
      hooks: (Array.isArray(detail.hooks) ? detail.hooks : [])
        .map((hookValue) => {
          const hook = asObject(hookValue);
          return asString(hook.name, asString(hook.key, "hook"));
        })
        .filter(Boolean),
      scheduledTasks: Array.isArray(detail.scheduledTasks)
        ? detail.scheduledTasks.length
        : null,
    };
  }

  async installPlugin(input: PluginInstallInput): Promise<PluginInstallResult> {
    const params: JsonObject = {
      pluginName: input.pluginName,
      installAttemptId: randomUUID(),
    };
    if (input.marketplacePath) {
      params.marketplacePath = input.marketplacePath;
    }
    if (input.remoteMarketplaceName) {
      params.remoteMarketplaceName = input.remoteMarketplaceName;
    }
    const response = asObject(
      await this.request("plugin/install", params, 180_000),
    );
    return {
      appsNeedingAuth: (
        Array.isArray(response.appsNeedingAuth)
          ? response.appsNeedingAuth
          : []
      ).map((appValue) => {
        const app = asObject(appValue);
        return {
          id: asString(app.id),
          name: asString(app.name, asString(app.id)),
          description: asNullableString(app.description),
          installUrl: asNullableString(app.installUrl),
        };
      }),
      authPolicy: asNullableString(response.authPolicy),
    };
  }

  async uninstallPlugin(pluginId: string): Promise<void> {
    if (!pluginId.trim()) {
      throw new Error("缺少 Plugin ID。");
    }
    await this.request(
      "plugin/uninstall",
      { pluginId: pluginId.trim() },
      90_000,
    );
  }

  async reconcilePlugins(reason?: string | null): Promise<void> {
    await this.request(
      "plugin/reconcile",
      { reason: reason?.trim() || null },
      90_000,
    );
  }

  async addMarketplace(
    input: MarketplaceAddInput,
  ): Promise<MarketplaceAddResult> {
    const source = input.source.trim();
    if (!source) {
      throw new Error("请输入 Marketplace 的 Git 地址或本地路径。");
    }
    const params: JsonObject = { source };
    if (input.refName?.trim()) {
      params.refName = input.refName.trim();
    }
    if (input.sparsePaths?.length) {
      params.sparsePaths = input.sparsePaths;
    }
    const response = asObject(
      await this.request("marketplace/add", params, 180_000),
    );
    return {
      marketplaceName: asString(response.marketplaceName),
      alreadyAdded: Boolean(response.alreadyAdded),
      installedRoot: asString(response.installedRoot),
    };
  }

  async removeMarketplace(name: string): Promise<void> {
    if (!name.trim()) {
      throw new Error("缺少 Marketplace 名称。");
    }
    await this.request(
      "marketplace/remove",
      { marketplaceName: name.trim() },
      60_000,
    );
  }

  async upgradeMarketplace(name?: string | null): Promise<void> {
    await this.request(
      "marketplace/upgrade",
      { marketplaceName: name?.trim() || null },
      180_000,
    );
  }

  async setExperimentalFeatures(
    enablement: Record<string, boolean>,
  ): Promise<void> {
    const normalized = Object.fromEntries(
      Object.entries(enablement).filter(([name]) => Boolean(name.trim())),
    );
    if (Object.keys(normalized).length === 0) {
      return;
    }
    await this.request(
      "experimentalFeature/enablement/set",
      { enablement: normalized },
      30_000,
    );
  }

  async getDiagnostics(): Promise<DiagnosticsSnapshot> {
    await this.ensureConnected();
    let server: Record<string, unknown> | null = null;
    try {
      server = asObject(await this.request("server/diagnostics", {}));
    } catch (error) {
      this.appendLog("warn", "rpc", `server/diagnostics 不可用：${errorMessage(error)}`);
    }
    return {
      runtime: this.status,
      server,
      logs: [...this.logs],
    };
  }

  respondServerRequest(requestId: string | number, response: JsonValue): void {
    if (!this.client?.isReady) {
      throw new Error("Codex App Server 已断开。");
    }
    this.client.respond(requestId, response);
  }

  private async initialize(): Promise<void> {
    this.updateRuntime({ state: "starting", error: null, reconnectAttempt: 0 });
    try {
      this.binaryInfo = await locateCodexBinary();
      this.updateRuntime({
        binaryPath: this.binaryInfo.path,
        cliVersion: this.binaryInfo.version,
        codexHome: this.binaryInfo.codexHome,
        error: null,
      });
      if (this.client) {
        await this.client.stop();
      }
      const client = new AppServerClient({
        binaryPath: this.binaryInfo.path,
        codexHome: this.binaryInfo.codexHome,
        cliVersion: this.binaryInfo.version,
      });
      this.bindClient(client);
      this.client = client;
      await client.start();
    } catch (error) {
      const message = errorMessage(error);
      this.updateRuntime({ state: "error", error: message, serverUserAgent: null });
      this.appendLog("error", "electron", message);
      throw error;
    }
  }

  private bindClient(client: AppServerClient): void {
    client.on("state", (state, detail) => {
      if (client !== this.client) {
        return;
      }
      const mappedState: ConnectionState = state;
      this.updateRuntime({
        state: mappedState,
        reconnectAttempt:
          state === "reconnecting" ? this.runtimeStatus.reconnectAttempt + 1 : state === "ready" ? 0 : this.runtimeStatus.reconnectAttempt,
        error:
          state === "error"
            ? detail ?? this.runtimeStatus.error
            : state === "reconnecting" && detail
              ? detail
              : this.runtimeStatus.error,
      });
    });

    client.on("connected", (result) => {
      if (client !== this.client) {
        return;
      }
      // Writer locks belong to one App Server process and never survive a reconnect.
      this.loadedThreadIds.clear();
      this.resumeOperations.clear();
      this.updateRuntime({
        state: "ready",
        serverUserAgent: result.userAgent,
        codexHome: result.codexHome || this.runtimeStatus.codexHome,
        lastConnectedAt: Date.now(),
        reconnectAttempt: 0,
        error: null,
      });
      this.appendLog("info", "electron", `已连接 ${result.userAgent}`);
    });

    client.on("disconnected", (detail) => {
      if (client !== this.client) {
        return;
      }
      this.loadedThreadIds.clear();
      this.resumeOperations.clear();
      this.updateRuntime({ serverUserAgent: null, error: detail });
    });

    client.on("log", (entry) => {
      if (client !== this.client) {
        return;
      }
      this.appendLog(entry.level, entry.source, entry.message);
    });

    client.on("notification", (method, params) => {
      if (client !== this.client) {
        return;
      }
      if (method === "thread/closed" || method === "thread/deleted") {
        const closedThreadId = asString(params.threadId);
        if (closedThreadId) {
          this.loadedThreadIds.delete(closedThreadId);
          this.resumeOperations.delete(closedThreadId);
        }
      } else if (method === "thread/started") {
        const startedThreadId = asString(asObject(params.thread).id);
        if (startedThreadId) {
          this.loadedThreadIds.add(startedThreadId);
        }
      }
      this.trackTurnLifecycle(method, params);
      if (method === "serverRequest/resolved") {
        const threadId = asString(params.threadId);
        const requestId = params.requestId;
        if (requestId !== undefined && (typeof requestId === "string" || typeof requestId === "number")) {
          this.emit("serverRequestResolved", { id: requestId, threadId });
        }
      }
      this.notificationSequence += 1;
      this.emit("notification", {
        sequence: this.notificationSequence,
        receivedAt: Date.now(),
        connectionGeneration: client.connectionGeneration,
        method,
        params,
      });
    });

    client.on("serverRequest", (id, method, params) => {
      if (client !== this.client) {
        return;
      }
      this.appendLog("info", "rpc", `收到服务端请求：${method}`);
      this.emit("serverRequest", {
        id,
        method,
        params,
        receivedAt: Date.now(),
      });
    });
  }

  private trackTurnLifecycle(method: string, params: JsonObject): void {
    if (method === "turn/started") {
      const threadId = asString(params.threadId);
      const turn = asObject(params.turn);
      const turnId = asString(turn.id);
      if (threadId && turnId) {
        this.activeTurns.set(`${threadId}:${turnId}`, { threadId, turnId });
      }
    } else if (method === "turn/completed") {
      const threadId = asString(params.threadId);
      const turn = asObject(params.turn);
      const turnId = asString(turn.id);
      this.activeTurns.delete(`${threadId}:${turnId}`);
    }
  }

  private async request<T = unknown>(
    method: string,
    params: Record<string, unknown>,
    timeoutMs = 30_000,
  ): Promise<T> {
    await this.ensureConnected();
    if (!this.client) {
      throw new Error("Codex App Server 尚未连接。");
    }
    return this.client.request<T>(method, params, timeoutMs);
  }

  private updateRuntime(patch: Partial<RuntimeStatus>): void {
    this.runtimeStatus = { ...this.runtimeStatus, ...patch };
    this.emit("runtime", { ...this.runtimeStatus });
  }

  private appendLog(
    level: CodexLogEntry["level"],
    source: CodexLogEntry["source"],
    message: string,
  ): void {
    const entry: CodexLogEntry = {
      id: this.nextLogId,
      timestamp: Date.now(),
      level,
      source,
      message,
    };
    this.nextLogId += 1;
    this.logs.push(entry);
    if (this.logs.length > 1_000) {
      this.logs.splice(0, this.logs.length - 1_000);
    }
    this.emit("log", entry);
  }
}
