import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { preview } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const screenshotDir = path.join(root, "docs", "screenshots");
await mkdir(screenshotDir, { recursive: true });

function browserExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    process.env.EDGE_PATH,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate));
}

// This is a visual/interaction smoke test only. It injects a typed mock of the
// preload bridge so the renderer can be exercised in a regular headless
// browser. Protocol and backend behavior are covered by integration-smoke and
// codexService.integration.test.ts against the real App Server.
async function installMockBridge(page, { markNewYearSeen = true } = {}) {
  await page.addInitScript(({ markNewYearSeen }) => {
    if (markNewYearSeen) {
      localStorage.setItem("codex-desktop-new-year-seen", "2026-new-year");
    }
    const now = Math.floor(Date.now() / 1000);
    const threadId = "019b-test-thread-approval-flow";
    let requestCounter = 90;
    let terminalSequence = 0;
    const terminalBuffers = new Map();
    const listeners = {
      notifications: [],
      requests: [],
      resolved: [],
      runtime: [],
      logs: [],
      focusThreads: [],
      completionNotifications: [],
      notificationPreferences: null,
      unarchived: [],
      updateStates: [],
      installedUpdates: 0,
      capabilityActions: [],
      exports: [],
      terminalOpens: [],
      terminalData: [],
      terminalExit: [],
      terminalCreated: [],
      terminalWrites: [],
      terminalResizes: [],
      terminalDisposed: [],
    };
    const models = [
      {
        id: "gpt-5.4",
        model: "gpt-5.4",
        displayName: "GPT-5.4",
        description: "Flagship coding model",
        hidden: false,
        isDefault: true,
        defaultReasoningEffort: "medium",
        supportedReasoningEfforts: [
          { reasoningEffort: "low", description: "Fast" },
          { reasoningEffort: "medium", description: "Balanced" },
          { reasoningEffort: "high", description: "Deep" },
          { reasoningEffort: "xhigh", description: "Maximum" },
        ],
        inputModalities: ["text", "image"],
      },
      {
        id: "gpt-5.4-mini",
        model: "gpt-5.4-mini",
        displayName: "GPT-5.4 Mini",
        description: "Fast coding model",
        hidden: false,
        isDefault: false,
        defaultReasoningEffort: "medium",
        supportedReasoningEfforts: [
          { reasoningEffort: "low", description: "Fast" },
          { reasoningEffort: "medium", description: "Balanced" },
          { reasoningEffort: "high", description: "Deep" },
        ],
        inputModalities: ["text", "image"],
      },
    ];
    const project = {
      id: "019b-test-project",
      name: "WuuHuu Harness",
      roots: [{ path: "D:\\WuuHuu Harness" }],
      metadata: {},
      createdAt: now - 180000,
      updatedAt: now - 240,
      recencyAt: now - 240,
    };
    const secondaryProject = {
      id: "019b-test-project-design",
      name: "Design Tokens",
      roots: [{ path: "D:\\DesignTokens" }],
      metadata: {},
      createdAt: now - 360000,
      updatedAt: now - 7200,
      recencyAt: now - 7200,
    };
    const otherThread = {
      id: "019b-test-thread-file-tree",
      sessionId: "session-2",
      forkedFromId: null,
      parentThreadId: null,
      preview: "为项目实现文件树与 Git Diff 面板",
      name: "文件树与 Diff 面板",
      cwd: "D:\\WuuHuu Harness",
      projectId: project.id,
      model: "gpt-5.4-mini",
      modelProvider: "openai",
      reasoningEffort: "medium",
      status: { type: "idle" },
      ephemeral: false,
      createdAt: now - 86400,
      updatedAt: now - 3600,
      recencyAt: now - 3600,
      cliVersion: "0.177.4",
      source: "vscode",
      canAcceptDirectInput: null,
      turns: [],
    };
    const threadListThread = {
      ...otherThread,
      id: threadId,
      sessionId: "session-1",
      name: "重构工作台审批流",
      preview: "把审批、执行事件和文件变更整合到一个工作台",
      model: "gpt-5.4",
      status: { type: "active", activeFlags: [] },
      updatedAt: now - 30,
      recencyAt: now - 30,
    };
    const diffText = [
      "diff --git a/src/workbench/approval.ts b/src/workbench/approval.ts",
      "index 71a2c5e..a45e990 100644",
      "--- a/src/workbench/approval.ts",
      "+++ b/src/workbench/approval.ts",
      "@@ -18,8 +18,12 @@ export class ApprovalCenter {",
      "   async submit(decision: ApprovalDecision) {",
      "-    await this.client.approve(decision);",
      "-    this.notify(\"done\");",
      "+    const request = this.queue.shift();",
      "+    if (!request) return;",
      "+    await this.client.respond(request.id, decision);",
      "+    this.emit(\"resolved\", { id: request.id });",
      "   }",
      " }",
    ].join("\n");
    const richThread = {
      ...threadListThread,
      turns: [
        {
          id: "turn-complete-1",
          clientTurnId: null,
          rootTurnId: "turn-complete-1",
          status: "completed",
          error: null,
          startedAt: now - 180,
          completedAt: now - 92,
          durationMs: 88240,
          itemsView: "full",
          items: [
            {
              id: "user-1",
              type: "userMessage",
              content: [
                {
                  type: "text",
                  text: "检查当前审批中心实现，修复连续审批时请求丢失的问题，并补充测试。",
                },
              ],
            },
            {
              id: "reason-1",
              type: "reasoning",
              summary: [
                "先定位审批队列的消费逻辑，再核对 App Server 返回的 serverRequest/resolved 通知，最后运行测试验证并发审批不会丢失。",
              ],
              content: [],
            },
            {
              id: "cmd-1",
              type: "commandExecution",
              command: "npm run typecheck && npm test",
              cwd: "D:\\WuuHuu Harness",
              status: "completed",
              exitCode: 0,
              durationMs: 4120,
              aggregatedOutput:
                "\u001b[2m> CodexCLIDesktop@0.7.1 typecheck\u001b[0m\n> tsc --noEmit\n\n\u001b[32m✓\u001b[0m 17 test files passed\n\u001b[32m✓\u001b[0m 59 tests passed\n",
            },
            {
              id: "file-1",
              type: "fileChange",
              status: "completed",
              changes: [
                {
                  path: "src/workbench/approval.ts",
                  kind: { type: "update", move_path: null },
                  diff: diffText,
                },
              ],
            },
            {
              id: "agent-1",
              type: "agentMessage",
              text: [
                "已修复连续审批时的队列消费问题。",
                "",
                "- 每次提交后立即从队列移除对应请求，并发送 `serverRequest/resolved` 确认。",
                "- 保留官方 `accept`、`acceptForSession`、`decline` 与 `cancel` 决策。",
                "",
                "```ts",
                "const request = this.queue.shift();",
                "await this.client.respond(request.id, decision);",
                "```",
                "",
                "类型检查和 11 项单元测试均已通过。",
                "",
                '题库依据：:codex-file-citation{path="D:/26Fall/航空航天概论/output/pdf/航空航天概论第一章_PPT要点总结.pdf" purpose="source"}',
                "",
                ':codex-file-citation{path="D:/26Fall/普通物理II/output/pdf/Question-Set-solution.pdf" purpose="output" artifact_kind="document" page_number="4"}',
              ].join("\n"),
            },
          ],
        },
        {
          id: "turn-live-2",
          clientTurnId: null,
          rootTurnId: "turn-live-2",
          status: "inProgress",
          error: null,
          startedAt: now - 16,
          completedAt: null,
          durationMs: null,
          itemsView: "full",
          plan: [
            { step: "定位审批事件处理逻辑", status: "completed" },
            { step: "更新审批中心组件", status: "inProgress" },
            { step: "补充回归测试并验证构建", status: "pending" },
          ],
          planExplanation: "先修复 UI 状态同步，再验证命令审批与文件审批。",
          items: [
            {
              id: "reason-live",
              type: "reasoning",
              summary: ["正在核对 commandExecution 与 fileChange 两类审批的参数和响应结构。"],
              content: [],
            },
            {
              id: "cmd-live",
              type: "commandExecution",
              command: "rg -n \"requestApproval|serverRequest/resolved\" electron src",
              cwd: "D:\\WuuHuu Harness",
              status: "inProgress",
              aggregatedOutput:
                "electron/codex/codexService.ts:... emit(\"serverRequest\"...\nsrc/components/ApprovalCenter.tsx:...\n",
            },
            {
              id: "agent-live",
              type: "agentMessage",
              text: "已找到审批请求的转发路径。接下来会把等待状态同步到**审批中心**与右侧上下文面板，并展示当前命令的完整执行目录。",
            },
          ],
        },
      ],
    };
    const settings = {
      config: {
        config: {
          model: "gpt-5.4",
          model_reasoning_effort: "medium",
          approval_policy: "on-request",
          sandbox_mode: "workspace-write",
          model_provider: "openai",
          web_search: "cached",
          model_context_window: 272000,
        },
        origins: {},
        layers: [
          {
            name: { type: "user", file: "C:\\Users\\Hoshi\\.codex\\config.toml" },
            version: "1",
            config: { model: "gpt-5.4", sandbox_mode: "workspace-write" },
            disabledReason: null,
          },
        ],
      },
      account: {
        account: { type: "chatgpt", email: "demo@example.com", planType: "plus", workspaceName: "Personal" },
        userId: "user_demo",
        requiresOpenaiAuth: true,
      },
      permissionProfiles: [
        { id: ":workspace", description: "工作区读写", allowed: true },
        { id: ":read-only", description: "只读", allowed: true },
        { id: ":danger-full-access", description: "完全访问", allowed: true },
      ],
      skills: [
        {
          cwd: "D:\\WuuHuu Harness",
          skills: [
            {
              name: "openai-docs",
              description: "查询 OpenAI 与 Codex 官方文档",
              shortDescription: "查询官方文档",
              path: "C:\\Users\\Hoshi\\.codex\\skills\\.system\\openai-docs\\SKILL.md",
              scope: "system",
              enabled: true,
              pluginId: null,
            },
            {
              name: "spreadsheets",
              description: "创建、分析并增强电子表格",
              shortDescription: "电子表格处理",
              path: "C:\\Users\\Hoshi\\.codex\\skills\\spreadsheets\\SKILL.md",
              scope: "user",
              enabled: true,
              pluginId: null,
            },
          ],
          errors: [],
        },
      ],
      mcpServers: [
        {
          name: "docs",
          runtimeStatus: null,
          pluginId: null,
          httpOrigin: null,
          tools: { search: { description: "Search official docs" }, read: { description: "Read page" } },
          resources: [],
          resourceTemplates: [],
          authStatus: "unsupported",
          toolsError: null,
        },
        {
          name: "github",
          runtimeStatus: "authenticationRequired",
          pluginId: null,
          httpOrigin: "https://api.githubcopilot.com",
          tools: {},
          resources: [],
          resourceTemplates: [],
          authStatus: "oAuth",
          toolsError: null,
        },
      ],
      plugins: [
        {
          id: "code-review",
          name: "Code Review",
          version: "1.4.0",
          localVersion: "1.4.0",
          installed: true,
          enabled: true,
          description: "审查当前工作区的代码变更并给出可执行反馈。",
          keywords: ["review", "quality"],
          marketplace: "openai-curated",
          availability: "available",
        },
        {
          id: "computer-use",
          name: "Computer Use",
          version: "2.1.0",
          localVersion: "2.1.0",
          installed: true,
          enabled: true,
          description: "允许 Agent 操作本机界面与浏览器。",
          keywords: ["browser", "desktop"],
          marketplace: "openai-curated",
          availability: "available",
        },
      ],
      features: [
        { name: "plugins", stage: "beta", displayName: "Plugins", description: "启用插件市场与插件能力。", enabled: true, defaultEnabled: true },
        { name: "realtime_conversation", stage: "underDevelopment", displayName: "Realtime", description: "实时语音会话。", enabled: false, defaultEnabled: false },
      ],
      hooks: [
        {
          cwd: "D:\\WuuHuu Harness",
          hooks: [
            {
              key: "post-tool-lint",
              eventName: "postToolUse",
              handlerType: "command",
              command: "npm run lint",
              server: null,
              tool: null,
              enabled: true,
              trustStatus: "trusted",
              source: "project",
              sourcePath: "D:\\WuuHuu Harness\\.codex\\hooks.toml",
              pluginId: null,
              isManaged: false,
              timeoutSec: 30,
            },
          ],
          errors: [],
          warnings: [],
        },
      ],
      warnings: [],
    };
    const diagnostics = {
      runtime: {
        state: "ready",
        binaryPath: "C:\\Users\\Hoshi\\.codex\\packages\\standalone\\current\\bin\\codex.exe",
        cliVersion: "0.177.4",
        codexHome: "C:\\Users\\Hoshi\\.codex",
        serverUserAgent: "codex_cli_desktop/0.177.4 (Windows 10.0.26300; x86_64)",
        reconnectAttempt: 0,
        lastConnectedAt: Date.now(),
        error: null,
      },
      server: { process: { pid: 4242, uptimeSeconds: 180 }, gauges: [] },
      logs: [
        { id: 1, timestamp: Date.now() - 900, level: "info", source: "electron", message: "已连接 codex_cli_desktop/0.177.4" },
        { id: 2, timestamp: Date.now() - 500, level: "info", source: "rpc", message: "收到服务端请求：item/commandExecution/requestApproval" },
      ],
    };

    const unsubscribe = () => () => {};
    let mcpConfigState = [
      {
        name: "docs",
        transport: "stdio",
        command: "npx",
        args: ["-y", "docs-mcp"],
        cwd: "D:\\WuuHuu Harness",
        url: null,
        envKeys: ["API_KEY"],
        httpHeaderKeys: [],
        bearerTokenEnvVar: null,
        startupTimeoutSec: 30,
        toolTimeoutSec: 60,
        enabled: true,
        required: true,
      },
      {
        name: "github",
        transport: "http",
        command: null,
        args: [],
        cwd: null,
        url: "https://api.githubcopilot.com",
        envKeys: [],
        httpHeaderKeys: ["Authorization"],
        bearerTokenEnvVar: "GITHUB_MCP_TOKEN",
        startupTimeoutSec: null,
        toolTimeoutSec: 60,
        enabled: true,
        required: false,
      },
    ];
    let pluginCatalogPlugins = structuredClone(settings.plugins);
    let marketplaceState = [
      { name: "openai-curated", path: null, pluginCount: 2 },
      { name: "team-local", path: "D:\\WuuHuu Harness\\plugin-marketplace", pluginCount: 1 },
    ];
    const searchResultPlugin = {
      id: "github-collab",
      name: "GitHub Collab",
      version: "0.9.0",
      localVersion: null,
      installed: false,
      enabled: false,
      description: "在 Codex 中处理 GitHub Issue、PR 与审查。",
      keywords: ["github", "issues", "pull-request"],
      marketplace: "openai-curated",
      marketplacePath: null,
      availability: "available",
    };
    let updateState = {
      supported: true,
      phase: "idle",
      currentVersion: "0.4.2",
      latestVersion: null,
      releaseName: null,
      releaseDate: null,
      releaseNotes: "",
      progressPercent: null,
      bytesPerSecond: null,
      transferred: null,
      total: null,
      message: "尚未检查更新。",
      checkedAt: null,
    };
    const emitUpdateState = (patch) => {
      updateState = { ...updateState, ...patch };
      listeners.updateStates.forEach((listener) =>
        listener(structuredClone(updateState)),
      );
      return structuredClone(updateState);
    };
    window.__mock = {
      listeners,
      emitNotification(method, params) {
        const event = {
          sequence: Date.now(),
          receivedAt: Date.now(),
          connectionGeneration: 1,
          method,
          params,
        };
        listeners.notifications.forEach((listener) => listener(event));
      },
      emitRequest(method, params) {
        requestCounter += 1;
        const request = { id: requestCounter, method, params, receivedAt: Date.now() };
        window.__mock.lastRequestId = request.id;
        listeners.requests.forEach((listener) => listener(request));
        return request.id;
      },
      emitResolved(requestId) {
        listeners.resolved.forEach((listener) =>
          listener({ id: requestId, threadId: "" }),
        );
      },
      emitFocusThread(threadId) {
        listeners.focusThreads.forEach((listener) => listener(threadId));
      },
      emitUpdateState(patch) {
        return emitUpdateState(patch);
      },
    };
    window.codexDesktop = {
      bootstrap: async () => ({
        runtime: diagnostics.runtime,
        models,
        account: settings.account,
        projects: [project, secondaryProject],
        threads: { data: [threadListThread, otherThread], nextCursor: null },
        config: settings.config,
      }),
      reconnect: async () => diagnostics.runtime,
      getRuntimeStatus: async () => diagnostics.runtime,
      listThreads: async () => ({ data: [threadListThread, otherThread], nextCursor: null }),
      searchThreads: async (term) => ({
        data: [{ thread: threadListThread, snippet: `匹配 “${term}” 的会话片段` }],
        nextCursor: null,
      }),
      readThread: async (id) => (id === threadId ? structuredClone(richThread) : structuredClone(otherThread)),
      startThread: async () => ({ thread: structuredClone(otherThread), model: "gpt-5.4", modelProvider: "openai", cwd: project.roots[0].path, approvalPolicy: "on-request", sandbox: { type: "workspaceWrite" }, activePermissionProfile: null, reasoningEffort: "medium" }),
      resumeThread: async (id) => ({ thread: id === threadId ? structuredClone(richThread) : structuredClone(otherThread) }),
      sendTurn: async () => ({ turn: { id: "turn-new", status: "inProgress", items: [], error: null, startedAt: now, completedAt: null, durationMs: null } }),
      interruptTurn: async () => {},
      steerTurn: async (_id, turn) => ({ turnId: turn }),
      renameThread: async () => {},
      archiveThread: async () => {},
      unarchiveThread: async (threadId) => {
        listeners.unarchived.push(threadId);
      },
      deleteThread: async () => {},
      forkThread: async () => structuredClone({ ...otherThread, id: "forked-thread", name: "重构工作台审批流（分叉）" }),
      updateThreadSettings: async () => {},
      listModels: async () => models,
      getAccount: async () => settings.account,
      startChatGptLogin: async () => ({ loginId: "login-demo", authUrl: "https://example.com/login" }),
      cancelLogin: async () => {},
      logout: async () => {},
      getConfig: async () => settings.config,
      writeConfig: async () => ({ status: "ok" }),
      getSettingsSnapshot: async () =>
        structuredClone({ ...settings, plugins: pluginCatalogPlugins }),
      listMcpConfigs: async () => structuredClone(mcpConfigState),
      saveMcpServer: async (input) => {
        listeners.capabilityActions.push(`mcp-save:${input.name}`);
        const existing = mcpConfigState.find((item) => item.name === input.name);
        const next = {
          name: input.name,
          transport: input.transport,
          command: input.command ?? null,
          args: input.args ?? [],
          cwd: input.cwd ?? null,
          url: input.url ?? null,
          envKeys: [
            ...new Set([
              ...(existing?.envKeys ?? []),
              ...Object.keys(input.envPatch ?? {}).filter(
                (key) => input.envPatch[key] !== null,
              ),
            ]),
          ],
          httpHeaderKeys: [
            ...new Set([
              ...(existing?.httpHeaderKeys ?? []),
              ...Object.keys(input.httpHeadersPatch ?? {}).filter(
                (key) => input.httpHeadersPatch[key] !== null,
              ),
            ]),
          ],
          bearerTokenEnvVar: input.bearerTokenEnvVar ?? null,
          startupTimeoutSec: input.startupTimeoutSec ?? null,
          toolTimeoutSec: input.toolTimeoutSec ?? null,
          enabled: input.enabled ?? true,
          required: input.required ?? false,
        };
        mcpConfigState = existing
          ? mcpConfigState.map((item) => (item.name === input.name ? next : item))
          : [...mcpConfigState, next];
      },
      deleteMcpServer: async (name) => {
        listeners.capabilityActions.push(`mcp-delete:${name}`);
        mcpConfigState = mcpConfigState.filter((item) => item.name !== name);
      },
      reloadMcpServers: async () => {
        listeners.capabilityActions.push("mcp-reload");
      },
      startMcpOauthLogin: async (name) => {
        listeners.capabilityActions.push(`mcp-oauth:${name}`);
        return { authorizationUrl: "https://example.com/mcp-oauth" };
      },
      getMcpServerDetail: async (name) => {
        const base = settings.mcpServers.find((item) => item.name === name);
        return structuredClone({
          ...(base ?? {
            name,
            runtimeStatus: "notLoaded",
            pluginId: null,
            httpOrigin: null,
            serverInfo: null,
            tools: {},
            resources: [],
            resourceTemplates: [],
            authStatus: "unknown",
            toolsError: null,
          }),
          resources:
            name === "docs"
              ? [{ name: "Guide", uri: "docs://guide" }]
              : base?.resources ?? [],
        });
      },
      callMcpTool: async (input) => {
        listeners.capabilityActions.push(
          `mcp-tool:${input.server}:${input.tool}`,
        );
        return {
          ok: true,
          content: [
            { type: "text", text: `mock result ${input.server}/${input.tool}` },
          ],
        };
      },
      readMcpResource: async (input) => {
        listeners.capabilityActions.push(
          `mcp-resource:${input.server}:${input.uri}`,
        );
        return { contents: [{ uri: input.uri, text: "Mock resource content" }] };
      },
      reloadSkills: async () => {
        listeners.capabilityActions.push("skills-reload");
      },
      setSkillEnabled: async (input) => {
        listeners.capabilityActions.push(
          `skill-toggle:${input.name || input.path}:${input.enabled}`,
        );
        for (const group of settings.skills) {
          for (const skill of group.skills) {
            if (skill.path === input.path || skill.name === input.name) {
              skill.enabled = input.enabled;
            }
          }
        }
      },
      setSkillExtraRoots: async (roots) => {
        listeners.capabilityActions.push(`skill-roots:${roots.join("|")}`);
      },
      getPluginCatalog: async () => ({
        plugins: structuredClone(pluginCatalogPlugins),
        marketplaces: structuredClone(marketplaceState),
        errors: [],
      }),
      searchPlugins: async (input) => ({
        data: [
          structuredClone({
            ...searchResultPlugin,
            description: `在 Codex 中搜索并处理 GitHub Issue、PR 与审查（${input.searchTerm}）。`,
          }),
        ],
        nextCursor: null,
      }),
      readPlugin: async () => ({
        summary: structuredClone({
          ...searchResultPlugin,
          installed: pluginCatalogPlugins.some(
            (plugin) => plugin.id === searchResultPlugin.id,
          ),
        }),
        marketplacePath: null,
        description: searchResultPlugin.description,
        skills: ["github-review"],
        mcpServers: ["github"],
        apps: ["GitHub"],
        hooks: ["post-review"],
        scheduledTasks: null,
      }),
      installPlugin: async (input) => {
        listeners.capabilityActions.push(`plugin-install:${input.pluginName}`);
        if (
          !pluginCatalogPlugins.some(
            (plugin) => plugin.id === searchResultPlugin.id,
          )
        ) {
          pluginCatalogPlugins.push(
            structuredClone({
              ...searchResultPlugin,
              installed: true,
              enabled: true,
              localVersion: searchResultPlugin.version,
            }),
          );
        }
        return {
          appsNeedingAuth: [
            {
              id: "github-app",
              name: "GitHub",
              description: "GitHub App authorization",
              installUrl: null,
            },
          ],
          authPolicy: "ON_USE",
        };
      },
      uninstallPlugin: async (pluginId) => {
        listeners.capabilityActions.push(`plugin-uninstall:${pluginId}`);
        pluginCatalogPlugins = pluginCatalogPlugins.filter(
          (plugin) => plugin.id !== pluginId,
        );
      },
      reconcilePlugins: async (reason) => {
        listeners.capabilityActions.push(`plugin-reconcile:${reason || ""}`);
      },
      addMarketplace: async (input) => {
        listeners.capabilityActions.push(`marketplace-add:${input.source}`);
        const name = "team-added";
        if (!marketplaceState.some((item) => item.name === name)) {
          marketplaceState.push({
            name,
            path: input.source,
            pluginCount: 0,
          });
        }
        return {
          marketplaceName: name,
          alreadyAdded: false,
          installedRoot: input.source,
        };
      },
      removeMarketplace: async (name) => {
        listeners.capabilityActions.push(`marketplace-remove:${name}`);
        marketplaceState = marketplaceState.filter((item) => item.name !== name);
      },
      upgradeMarketplace: async (name) => {
        listeners.capabilityActions.push(`marketplace-upgrade:${name || "all"}`);
      },
      setExperimentalFeatures: async (enablement) => {
        listeners.capabilityActions.push(
          `feature-set:${JSON.stringify(enablement)}`,
        );
        for (const feature of settings.features) {
          if (feature.name in enablement) {
            feature.enabled = enablement[feature.name];
          }
        }
      },
      getDiagnostics: async () => diagnostics,
      respondServerRequest: async () => {},
      pickFolder: async () => null,
      pickImages: async () => [],
      pickBackgroundImage: async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 480;
        canvas.height = 300;
        const context = canvas.getContext("2d");
        const gradient = context.createLinearGradient(0, 0, 480, 300);
        gradient.addColorStop(0, "#7c3aed");
        gradient.addColorStop(0.72, "#6d28d9");
        gradient.addColorStop(1, "#4338ca");
        context.fillStyle = gradient;
        context.fillRect(0, 0, 480, 300);
        context.fillStyle = "rgba(244, 114, 182, 0.25)";
        context.beginPath();
        context.arc(410, 55, 72, 0, Math.PI * 2);
        context.fill();
        const dataUrl = canvas.toDataURL("image/png");
        return {
          path: "D:\\Pictures\\aurora-night.png",
          name: "aurora-night.png",
          dataUrl,
          size: Math.round((dataUrl.length * 3) / 4),
        };
      },
      importProject: async () => project,
      updateProject: async (_id, name) => ({ ...project, name }),
      deleteProject: async () => {},
      listProjects: async () => [project, secondaryProject],
      readDirectory: async (directory) =>
        directory.endsWith("src")
          ? [
              { name: "components", path: directory + "\\components", kind: "directory", size: null, modifiedAt: Date.now() },
              { name: "App.tsx", path: directory + "\\App.tsx", kind: "file", size: 38422, modifiedAt: Date.now() },
            ]
          : [
              { name: "src", path: directory + "\\src", kind: "directory", size: null, modifiedAt: Date.now() },
              { name: "package.json", path: directory + "\\package.json", kind: "file", size: 1634, modifiedAt: Date.now() },
              { name: "README.md", path: directory + "\\README.md", kind: "file", size: 24890, modifiedAt: Date.now() },
            ],
      readFile: async (filePath) => ({
        path: filePath,
        name: filePath.split(/[\\/]/).pop(),
        size: 260,
        binary: false,
        truncated: false,
        language: "typescript",
        content: "export async function respondApproval(request, decision) {\n  await client.respond(request.id, decision);\n  emit(\"serverRequest/resolved\", request.id);\n}\n",
      }),
      getGitStatus: async () => ({
        isRepository: true,
        branch: "feature/approval-workbench",
        ahead: 1,
        behind: 0,
        error: null,
        entries: [
          { index: " ", worktree: "M", path: "src/workbench/approval.ts" },
          { index: "A", worktree: " ", path: "src/components/ApprovalCenter.tsx" },
          { index: " ", worktree: "M", path: "README.md" },
        ],
      }),
      getGitDiff: async () => ({ isRepository: true, staged: "", unstaged: diffText, combined: "── 工作区 ──\n" + diffText, error: null }),
      openInEditor: async () => true,
      openTerminal: async (targetPath) => {
        listeners.terminalOpens.push(targetPath);
        return true;
      },
      createTerminal: async (input) => {
        terminalSequence += 1;
        const id = `terminal-test-${terminalSequence}`;
        const info = {
          id,
          cwd: input.cwd,
          shell: "powershell.exe",
        };
        listeners.terminalCreated.push({ ...input, id, shell: info.shell });
        terminalBuffers.set(id, "");
        setTimeout(() => {
          listeners.terminalData.forEach((listener) =>
            listener({
              id,
              data: "\u001b[32mWindows PowerShell\u001b[0m\r\nPS D:\\WuuHuu Harness> ",
            }),
          );
        }, 12);
        return info;
      },
      writeTerminal: async (id, data) => {
        listeners.terminalWrites.push({ id, data });
        for (const character of data) {
          if (character === "\r" || character === "\n") {
            const command = terminalBuffers.get(id) || "";
            terminalBuffers.set(id, "");
            const output = command.trimStart().startsWith("echo ")
              ? command.trimStart().slice(5)
              : "";
            listeners.terminalData.forEach((listener) =>
              listener({
                id,
                data: `\r\n${output}\r\nPS D:\\WuuHuu Harness> `,
              }),
            );
          } else {
            terminalBuffers.set(id, (terminalBuffers.get(id) || "") + character);
            listeners.terminalData.forEach((listener) =>
              listener({ id, data: character }),
            );
          }
        }
      },
      resizeTerminal: async (id, cols, rows) => {
        listeners.terminalResizes.push({ id, cols, rows });
      },
      disposeTerminal: async (id) => {
        listeners.terminalDisposed.push(id);
        terminalBuffers.delete(id);
      },
      openFilePath: async (targetPath) => {
        window.__mock.openedFiles = window.__mock.openedFiles || [];
        window.__mock.openedFiles.push(targetPath);
      },
      revealPath: async () => {},
      openExternal: async () => {},
      copyText: async (text) => {
        window.__mock.copiedText = text;
      },
      exportConversation: async (input) => {
        const extension =
          input.format === "markdown"
            ? "md"
            : input.format === "html"
              ? "html"
              : "pdf";
        const filePath = `D:\\Documents\\${input.suggestedName}.${extension}`;
        listeners.exports.push({ ...input, filePath });
        return { saved: true, filePath };
      },
      setNotificationPreferences: async (preferences) => {
        listeners.notificationPreferences = preferences;
      },
      showCompletionNotification: async (payload) => {
        listeners.completionNotifications.push(payload);
      },
      getUpdateState: async () => structuredClone(updateState),
      checkForUpdates: async () =>
        emitUpdateState({
          phase: "not-available",
          latestVersion: "0.4.2",
          releaseName: "v0.4.2",
          releaseDate: "2026-12-25T00:00:00.000Z",
          releaseNotes: "当前已是最新版本。",
          message: "当前已经是最新版本。",
          checkedAt: Date.now(),
        }),
      downloadUpdate: async () =>
        emitUpdateState({
          phase: "downloading",
          progressPercent: 18,
          bytesPerSecond: 4_200_000,
          transferred: 21_500_000,
          total: 123_417_000,
          message: "正在下载更新 18%...",
        }),
      installUpdate: async () => {
        listeners.installedUpdates += 1;
        emitUpdateState({
          phase: "installing",
          message: "正在退出并安装更新...",
        });
        return { started: true, message: "正在重启并安装更新。" };
      },
      onRuntimeStatus(listener) { listeners.runtime.push(listener); return unsubscribe(); },
      onNotification(listener) { listeners.notifications.push(listener); return unsubscribe(); },
      onServerRequest(listener) { listeners.requests.push(listener); return unsubscribe(); },
      onServerRequestResolved(listener) { listeners.resolved.push(listener); return unsubscribe(); },
      onLog(listener) { listeners.logs.push(listener); return unsubscribe(); },
      onFocusThreadRequest(listener) { listeners.focusThreads.push(listener); return unsubscribe(); },
      onUpdateState(listener) { listeners.updateStates.push(listener); return unsubscribe(); },
      onTerminalData(listener) { listeners.terminalData.push(listener); return unsubscribe(); },
      onTerminalExit(listener) { listeners.terminalExit.push(listener); return unsubscribe(); },
    };
  }, { markNewYearSeen });
}

async function installMockClock(page, initialNowMs) {
  await page.addInitScript((fixedNowMs) => {
    const NativeDate = Date;
    let fixedNow = fixedNowMs;
    try {
      const stored = Number(localStorage.getItem("__codex_ui_mock_now"));
      if (Number.isFinite(stored) && stored > 0) {
        fixedNow = stored;
      }
    } catch {
      // The initial script may run before a readable origin is available.
    }
    class MockDate extends NativeDate {
      constructor(...args) {
        if (args.length === 0) {
          super(fixedNow);
        } else {
          super(...args);
        }
      }

      static now() {
        return fixedNow;
      }
    }
    window.Date = MockDate;
  }, initialNowMs);
}

async function main() {
  const executablePath = browserExecutable();
  if (!executablePath) {
    throw new Error("找不到 Edge/Chrome。请设置 PLAYWRIGHT_CHROMIUM_EXECUTABLE。");
  }
  const server = await preview({
    root,
    preview: { host: "127.0.0.1", port: 4173, strictPort: true },
    logLevel: "error",
  });
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--disable-gpu", "--no-first-run", "--disable-extensions"],
  });
  const page = await browser.newPage({
    viewport: { width: 1520, height: 960 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(`console: ${message.text()}`);
    }
  });

  try {
    await installMockBridge(page);
    await page.route("**/test-preview.svg", (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="480" viewBox="0 0 960 480">
          <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#6d5dfc"/><stop offset="1" stop-color="#19b8a6"/></linearGradient></defs>
          <rect width="960" height="480" rx="28" fill="url(#g)"/>
          <text x="480" y="235" text-anchor="middle" fill="white" font-size="48" font-family="Segoe UI, sans-serif">Codex Document Preview</text>
          <text x="480" y="285" text-anchor="middle" fill="#e9efff" font-size="24" font-family="Segoe UI, sans-serif">Click to open lightbox</text>
        </svg>`,
      }),
    );
    await page.goto("http://127.0.0.1:4173", { waitUntil: "networkidle" });
    await page.waitForSelector(".app-shell");
    await page.screenshot({ path: path.join(screenshotDir, "01-empty-workbench-dark.png") });

    const designProject = page
      .locator(".project-item")
      .filter({ hasText: "Design Tokens" });
    await designProject.click({ button: "right" });
    await page.waitForSelector(".context-menu");
    await page.waitForTimeout(180);
    const projectMenuText = await page.locator(".context-menu").innerText();
    await page.screenshot({
      path: path.join(screenshotDir, "09-context-menu-project.png"),
    });
    await page.getByRole("menuitem", { name: "置顶项目" }).click();
    await page.waitForFunction(() =>
      JSON.parse(localStorage.getItem("codex-desktop-pinned-projects") || "[]").includes(
        "019b-test-project-design",
      ),
    );

    const secondThread = page
      .locator(".thread-item")
      .filter({ hasText: "文件树与 Diff 面板" });
    await secondThread.click({ button: "right" });
    await page.waitForSelector(".context-menu");
    const threadMenuText = await page.locator(".context-menu").innerText();
    await page.getByRole("menuitem", { name: "置顶对话" }).click();
    await page.waitForFunction(() =>
      JSON.parse(localStorage.getItem("codex-desktop-pinned-threads") || "[]").includes(
        "019b-test-thread-file-tree",
      ),
    );
    await page.waitForTimeout(180);
    const pinnedState = await page.evaluate(() => ({
      projects: [...document.querySelectorAll(".project-item__copy strong")].map(
        (element) => element.textContent?.trim() || "",
      ),
      threads: [...document.querySelectorAll(".thread-item__title")].map(
        (element) => element.textContent?.trim() || "",
      ),
      projectIds: JSON.parse(
        localStorage.getItem("codex-desktop-pinned-projects") || "[]",
      ),
      threadIds: JSON.parse(
        localStorage.getItem("codex-desktop-pinned-threads") || "[]",
      ),
      divider: document.querySelector(".thread-list__divider")?.textContent || "",
    }));
    await page.waitForTimeout(4000);
    await page.screenshot({ path: path.join(screenshotDir, "10-pinned-sidebar.png") });

    const globalSearch = page.getByLabel("搜索项目和对话");
    await globalSearch.fill("Design");
    await page.waitForFunction(
      () =>
        document.querySelectorAll(".project-item").length === 1 &&
        document.querySelector(".project-item")?.textContent?.includes("Design Tokens"),
    );
    await page.waitForSelector(".search-result-group");
    await page.waitForSelector(".thread-item__snippet mark");
    const searchEnhancementState = await page.evaluate(() => ({
      group:
        document.querySelector(".search-result-group")?.textContent?.trim() ||
        "",
      highlighted:
        document.querySelector(".thread-item__snippet mark")?.textContent || "",
      header:
        document.querySelector(".sidebar-section--threads .sidebar-section__header")
          ?.textContent?.trim() || "",
    }));
    await page.screenshot({
      path: path.join(screenshotDir, "27-search-grouped-results.png"),
    });
    const projectSearchResult = await page.locator(".project-list").innerText();
    await globalSearch.fill("ZZZ_NO_SUCH_PROJECT_OR_THREAD");
    await page.waitForSelector(".project-search-empty");
    const emptyProjectSearch = await page.locator(".project-search-empty").innerText();
    await page.getByLabel("清空搜索").click();
    await page.waitForFunction(
      () => document.querySelectorAll(".project-item").length === 3,
    );

    const sidebarBoxBefore = await page.locator(".sidebar").boundingBox();
    const inspectorBoxBefore = await page.locator(".inspector").boundingBox();
    const sidebarHandle = page.locator(".resize-handle--sidebar");
    const inspectorHandle = page.locator(".resize-handle--inspector");
    const sidebarHandleBox = await sidebarHandle.boundingBox();
    await page.mouse.move(
      sidebarHandleBox.x + sidebarHandleBox.width / 2,
      sidebarHandleBox.y + 240,
    );
    await page.mouse.down();
    await page.waitForTimeout(60);
    await page.mouse.move(
      sidebarHandleBox.x + sidebarHandleBox.width / 2 + 52,
      sidebarHandleBox.y + 240,
      { steps: 8 },
    );
    await page.mouse.up();
    await page.waitForFunction(
      () => Number(localStorage.getItem("codex-desktop-sidebar-width")) >= 340,
    );
    const inspectorHandleBox = await inspectorHandle.boundingBox();
    await page.mouse.move(
      inspectorHandleBox.x + inspectorHandleBox.width / 2,
      inspectorHandleBox.y + 240,
    );
    await page.mouse.down();
    await page.waitForTimeout(60);
    await page.mouse.move(
      inspectorHandleBox.x + inspectorHandleBox.width / 2 - 46,
      inspectorHandleBox.y + 240,
      { steps: 8 },
    );
    await page.mouse.up();
    await page.waitForFunction(
      () => Number(localStorage.getItem("codex-desktop-inspector-width")) >= 450,
    );
    const sidebarBoxResized = await page.locator(".sidebar").boundingBox();
    const inspectorBoxResized = await page.locator(".inspector").boundingBox();
    await page.screenshot({
      path: path.join(screenshotDir, "11-resizable-panels.png"),
    });
    const resizedWidths = await page.evaluate(() => ({
      sidebar: Number(localStorage.getItem("codex-desktop-sidebar-width")),
      inspector: Number(localStorage.getItem("codex-desktop-inspector-width")),
    }));
    await sidebarHandle.dblclick();
    await inspectorHandle.dblclick();
    await page.waitForTimeout(180);
    const resetWidths = await page.evaluate(() => ({
      sidebar: Number(localStorage.getItem("codex-desktop-sidebar-width")),
      inspector: Number(localStorage.getItem("codex-desktop-inspector-width")),
    }));

    await page.getByTitle("重构工作台审批流", { exact: false }).click();
    await page.waitForSelector("text=已修复连续审批时的队列消费问题");
    await page.waitForSelector(".file-citation");
    const citationState = await page.evaluate(() => ({
      count: document.querySelectorAll(".file-citation").length,
      sourceLabel:
        document.querySelector('.file-citation[data-citation-purpose="source"]')
          ?.textContent || "",
      outputLabel:
        document.querySelector('.file-citation[data-citation-purpose="output"]')
          ?.textContent || "",
      rawDirectiveVisible: document
        .querySelector(".conversation")
        ?.textContent?.includes(":codex-file-citation{"),
    }));
    const firstCitation = page.locator(".file-citation").first();
    await firstCitation.scrollIntoViewIfNeeded();
    await firstCitation.click();
    await page.waitForFunction(() =>
      window.__mock.openedFiles?.includes(
        "D:/26Fall/航空航天概论/output/pdf/航空航天概论第一章_PPT要点总结.pdf",
      ),
    );
    const citationOpenState = await page.evaluate(() => ({
      openedFiles: window.__mock.openedFiles,
      errorState: document.querySelectorAll(".file-citation--error").length,
    }));
    await page.waitForTimeout(220);
    await page.screenshot({
      path: path.join(screenshotDir, "17-file-citations-dark.png"),
    });
    const firstTurnText = await page.locator(".turn").first().innerText();
    const firstTurnPills = await page.locator(".turn").first().locator(".status-pill").count();
    await page.evaluate(() => {
      const mock = window.__mock;
      const threadId = "019b-test-thread-approval-flow";
      mock.emitNotification("turn/started", {
        threadId,
        turn: { id: "turn-live-2", status: "inProgress", items: [] },
      });
      mock.emitNotification("item/commandExecution/outputDelta", {
        threadId,
        turnId: "turn-live-2",
        itemId: "cmd-live",
        delta: "src/components/ApprovalCenter.tsx: processed\n",
      });
      mock.emitNotification("turn/diff/updated", {
        threadId,
        turnId: "turn-live-2",
        diff: "── turn diff ──\n+export const approvalReady = true;",
      });
      mock.emitRequest("item/commandExecution/requestApproval", {
        kind: "command",
        threadId,
        turnId: "turn-live-2",
        itemId: "cmd-approval",
        startedAtMs: Date.now(),
        environmentId: null,
        reason: "需要在工作区运行审批回归测试。",
        command: "npm run test -- approval-center",
        cwd: "D:\\WuuHuu Harness",
        availableDecisions: ["accept", "acceptForSession", "decline", "cancel"],
      });
    });
    await page.waitForSelector(".approval-card");
    await page.waitForSelector("text=命令执行审批");
    const primaryApprovalId = await page.evaluate(() => window.__mock.lastRequestId);
    await page.waitForTimeout(4200);
    await page.screenshot({ path: path.join(screenshotDir, "02-approval-workbench-dark.png") });

    const backgroundApprovalId = await page.evaluate(() => {
      return window.__mock.emitRequest("item/fileChange/requestApproval", {
        threadId: "019b-test-thread-file-tree",
        turnId: "turn-other-live",
        itemId: "file-other",
        startedAtMs: Date.now(),
        reason: "后台会话请求修改工作台样式文件。",
        grantRoot: null,
      });
    });
    await page.waitForSelector(".approval-attention-bar");
    await page.waitForSelector(".approval-row-badge");
    await page.waitForFunction(() => document.title.startsWith("(2)"));
    const backgroundApprovalState = await page.evaluate(() => {
      const otherThreadRow = [...document.querySelectorAll(".thread-item")].find(
        (item) => item.textContent?.includes("文件树与 Diff 面板"),
      );
      const projectRow = [...document.querySelectorAll(".project-item")].find(
        (item) => item.textContent?.includes("WuuHuu Harness"),
      );
      return {
        title: document.title,
        attentionBar: document.querySelector(".approval-attention-bar")?.textContent || "",
        sidebarBanner: document.querySelector(".approval-jump-banner")?.textContent || "",
        pendingBadge: document.querySelector(".pending-badge")?.textContent || "",
        rowBadge: otherThreadRow?.querySelector(".approval-row-badge")?.textContent || "",
        projectBadge: projectRow?.querySelector(".project-approval-badge")?.textContent || "",
        activeTitle:
          document.querySelector(".thread-item.is-active .thread-item__title")?.textContent ||
          "",
      };
    });
    await page
      .locator(".toast button")
      .evaluateAll((buttons) => buttons.forEach((button) => button.click()));
    await page.waitForSelector(".toast", { state: "detached" });
    await page.waitForTimeout(320);
    await page.screenshot({
      path: path.join(screenshotDir, "14-background-approval-alert.png"),
    });
    await page.locator(".approval-attention-bar__action").click();
    await page.waitForFunction(
      () =>
        document.querySelector(".thread-item.is-active .thread-item__title")?.textContent ===
        "文件树与 Diff 面板",
    );
    await page.waitForSelector("text=文件修改审批");
    const approvalJumpState = await page.evaluate(() => ({
      activeTitle:
        document.querySelector(".thread-item.is-active .thread-item__title")?.textContent ||
        "",
      attentionBarVisible: Boolean(document.querySelector(".approval-attention-bar")),
      attentionBar: document.querySelector(".approval-attention-bar")?.textContent || "",
      approvalCard: document.querySelector(".approval-card")?.textContent || "",
    }));
    await page.evaluate((requestId) => window.__mock.emitResolved(requestId), backgroundApprovalId);
    await page.waitForSelector(".approval-card", { state: "detached" });
    await page.waitForFunction(
      () =>
        document.querySelector(".approval-jump-banner")?.textContent?.includes("重构工作台审批流"),
    );
    await page.locator(".approval-jump-banner").click();
    await page.waitForFunction(
      () =>
        document.querySelector(".thread-item.is-active .thread-item__title")?.textContent ===
        "重构工作台审批流",
    );
    await page.waitForSelector("text=命令执行审批");
    const sidebarJumpState = await page.evaluate(() => ({
      activeTitle:
        document.querySelector(".thread-item.is-active .thread-item__title")?.textContent ||
        "",
      title: document.title,
      attentionBarVisible: Boolean(document.querySelector(".approval-attention-bar")),
      approvalCard: document.querySelector(".approval-card")?.textContent || "",
    }));
    await page.waitForTimeout(200);

    await page.getByRole("tab", { name: "变更" }).click();
    await page
      .locator(".git-file-row")
      .filter({ hasText: "src/workbench/approval.ts" })
      .first()
      .waitFor();
    await page.screenshot({ path: path.join(screenshotDir, "03-changes-dark.png") });

    await page.getByTitle("切换到浅色主题").click();
    await page.waitForFunction(() => document.documentElement.dataset.theme === "light");
    await page.waitForTimeout(200);
    const lightStyles = await page.evaluate(() => {
      const read = (selector) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const style = getComputedStyle(element);
        return { background: style.backgroundColor, color: style.color };
      };
      const rootStyle = getComputedStyle(document.documentElement);
      return {
        theme: document.documentElement.dataset.theme,
        activeVariable: rootStyle.getPropertyValue("--active").trim(),
        accentSoft: rootStyle.getPropertyValue("--accent-soft").trim(),
        newThread: read(".new-thread-button"),
        activeProject: read(".project-item.is-active"),
        activeThread: read(".thread-item.is-active"),
        activeTab: read(".inspector__tabs button.is-active"),
        approval: read(".approval-card"),
      };
    });
    await page.screenshot({ path: path.join(screenshotDir, "04-approval-workbench-light.png") });

    await page.getByTitle("设置中心 (Ctrl+,)").click();
    await page.waitForSelector(".settings-center");
    await page.getByRole("button", { name: "常规与默认值" }).click();
    await page.waitForSelector("text=系统通知");
    const completionToggleRow = page
      .locator(".notification-toggle")
      .filter({ hasText: "后台对话完成" });
    await completionToggleRow.click();
    await page.waitForFunction(() => {
      const stored = JSON.parse(
        localStorage.getItem("codex-desktop-notification-preferences") || "{}",
      );
      return (
        stored.completion === false &&
        window.__mock.listeners.notificationPreferences?.completion === false
      );
    });
    const notificationPreferencesOff = await page.evaluate(() => ({
      stored: JSON.parse(
        localStorage.getItem("codex-desktop-notification-preferences") || "{}",
      ),
      main: window.__mock.listeners.notificationPreferences,
    }));
    await completionToggleRow.click();
    await page.waitForFunction(() => {
      const stored = JSON.parse(
        localStorage.getItem("codex-desktop-notification-preferences") || "{}",
      );
      return (
        stored.completion === true &&
        window.__mock.listeners.notificationPreferences?.completion === true
      );
    });
    const notificationPreferencesOn = await page.evaluate(() => ({
      stored: JSON.parse(
        localStorage.getItem("codex-desktop-notification-preferences") || "{}",
      ),
      main: window.__mock.listeners.notificationPreferences,
    }));
    await page.waitForTimeout(250);
    await page.screenshot({
      path: path.join(screenshotDir, "16-notification-settings-light.png"),
    });
    await page.getByRole("button", { name: "MCP Servers" }).click();
    await page.waitForSelector("text=github");
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(screenshotDir, "05-settings-light.png") });
    const mcpSettingsText = await page.locator(".settings-center").innerText();
    await page
      .locator(".capability-mcp-item")
      .filter({ hasText: "docs" })
      .locator("summary")
      .first()
      .click();
    await page
      .locator(".capability-mcp-item")
      .filter({ hasText: "docs" })
      .locator(".capability-tool-chip")
      .filter({ hasText: "search" })
      .click();
    await page
      .locator(".capability-test-box textarea")
      .fill('{"query":"plugins"}');
    await page.getByRole("button", { name: "执行测试" }).click();
    await page.waitForSelector("text=mock result docs/search");
    const mcpCapabilityState = await page.evaluate(() => ({
      text: document.querySelector(".settings-center")?.innerText || "",
      actions: [...window.__mock.listeners.capabilityActions],
      toolResult:
        document.querySelector(".capability-test-box .json-output")
          ?.textContent || "",
      docsStatus:
        Array.from(document.querySelectorAll(".capability-mcp-item"))
          .find((item) => item.textContent?.includes("docs"))
          ?.querySelector(".settings-list-item__meta")?.textContent || "",
    }));
    await page.waitForTimeout(180);
    await page.screenshot({
      path: path.join(screenshotDir, "23-mcp-capability-light.png"),
    });

    await page.getByRole("button", { name: "Skills", exact: true }).click();
    await page.waitForSelector("text=openai-docs");
    await page
      .locator(".skill-card")
      .filter({ hasText: "openai-docs" })
      .getByRole("button", { name: "停用" })
      .click();
    await page.waitForFunction(() =>
      window.__mock.listeners.capabilityActions.includes(
        "skill-toggle:openai-docs:false",
      ),
    );
    const skillsCapabilityState = await page.evaluate(() => ({
      text: document.querySelector(".settings-center")?.innerText || "",
      actions: [...window.__mock.listeners.capabilityActions],
    }));
    await page.waitForTimeout(180);
    await page.screenshot({
      path: path.join(screenshotDir, "24-skills-capability-light.png"),
    });

    await page.getByRole("button", { name: "Plugins", exact: true }).click();
    await page.waitForSelector("text=Marketplaces");
    await page
      .locator(".capability-search input")
      .fill("GitHub");
    await page
      .locator(".capability-search")
      .getByRole("button", { name: "搜索" })
      .click();
    await page.waitForSelector("text=GitHub Collab");
    const searchPluginItem = page
      .locator(".capability-plugin-item")
      .filter({ hasText: "GitHub Collab" })
      .first();
    await searchPluginItem.locator("summary").first().click();
    await searchPluginItem
      .getByRole("button", { name: "安装" })
      .click();
    await page.waitForFunction(() =>
      window.__mock.listeners.capabilityActions.includes(
        "plugin-install:GitHub Collab",
      ),
    );
    await page.waitForSelector("text=1 个关联应用仍需要登录");
    const pluginsCapabilityState = await page.evaluate(() => ({
      text: document.querySelector(".settings-center")?.innerText || "",
      actions: [...window.__mock.listeners.capabilityActions],
      marketplaces: Array.from(
        document.querySelectorAll(".capability-root-row strong"),
      ).map((item) => item.textContent || ""),
    }));
    await page.waitForTimeout(180);
    await page.screenshot({
      path: path.join(screenshotDir, "25-plugins-capability-light.png"),
    });

    await page
      .getByRole("button", { name: "实验与 Hooks", exact: true })
      .click();
    await page.waitForSelector("text=postToolUse");
    await page.waitForSelector("text=npm run lint");
    await page
      .locator(".feature-row")
      .filter({ hasText: "Realtime" })
      .getByRole("button", { name: "开启" })
      .click();
    await page.waitForFunction(() =>
      window.__mock.listeners.capabilityActions.some((action) =>
        action.includes("realtime_conversation"),
      ),
    );
    const featuresHooksState = await page.evaluate(() => ({
      text: document.querySelector(".settings-center")?.innerText || "",
      actions: [...window.__mock.listeners.capabilityActions],
      featureButton:
        document.querySelector(".feature-row button")?.textContent?.trim() || "",
    }));
    await page.waitForTimeout(180);
    await page.screenshot({
      path: path.join(screenshotDir, "26-features-hooks-light.png"),
    });

    await page.getByRole("button", { name: "主题与主题色" }).click();
    await page.waitForSelector("text=自定义主题色");
    await page.waitForTimeout(300);
    const presetCount = await page.locator(".accent-preset").count();
    await page.getByRole("button", { name: /极光青/ }).click();
    await page.waitForFunction(
      () => localStorage.getItem("codex-desktop-accent") === "#2dd4bf",
    );
    await page.waitForTimeout(250);
    const auroraPalette = await page.evaluate(() => ({
      stored: localStorage.getItem("codex-desktop-accent"),
      accent: getComputedStyle(document.documentElement)
        .getPropertyValue("--accent")
        .trim(),
      selectedName: document.querySelector(".accent-preset.is-active")?.textContent,
    }));
    await page.screenshot({ path: path.join(screenshotDir, "06-accent-presets-light.png") });

    const hexInput = page.getByLabel("十六进制色号");
    await hexInput.fill("#12ZZZZ");
    await page.getByRole("button", { name: "应用色号" }).click();
    await page.waitForSelector(".accent-field-error");
    const invalidAccent = await page.evaluate(() => ({
      stored: localStorage.getItem("codex-desktop-accent"),
      error: document.querySelector(".accent-field-error")?.textContent || "",
    }));

    await hexInput.fill("fb7185");
    await page.getByRole("button", { name: "应用色号" }).click();
    await page.waitForFunction(
      () =>
        localStorage.getItem("codex-desktop-accent") === "#fb7185" &&
        document.querySelector("#accent-hex-input")?.value === "#FB7185",
    );
    await page.waitForTimeout(250);
    const customPalette = await page.evaluate(() => ({
      stored: localStorage.getItem("codex-desktop-accent"),
      input: document.querySelector("#accent-hex-input")?.value,
      accent: getComputedStyle(document.documentElement)
        .getPropertyValue("--accent")
        .trim(),
      onAccent: getComputedStyle(document.documentElement)
        .getPropertyValue("--on-accent")
        .trim(),
    }));
    await page.screenshot({ path: path.join(screenshotDir, "07-accent-custom-light.png") });

    await page.getByRole("button", { name: /深色主题/ }).click();
    await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
    await page.waitForTimeout(250);
    const darkCustomPalette = await page.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      stored: localStorage.getItem("codex-desktop-accent"),
      accent: getComputedStyle(document.documentElement)
        .getPropertyValue("--accent")
        .trim(),
      onAccent: getComputedStyle(document.documentElement)
        .getPropertyValue("--on-accent")
        .trim(),
    }));
    await page.screenshot({ path: path.join(screenshotDir, "08-accent-custom-dark.png") });

    const backgroundButton = page.getByRole("button", { name: "选择背景图" });
    await backgroundButton.scrollIntoViewIfNeeded();
    await backgroundButton.click();
    await page.waitForSelector(".app-shell.has-background");
    await page.waitForFunction(() => {
      const accent = localStorage.getItem("codex-desktop-accent");
      return Boolean(accent && accent !== "#fb7185");
    });
    const defaultOpacity = await page.evaluate(() => ({
      stored: localStorage.getItem("codex-desktop-background-opacity"),
      applied: getComputedStyle(document.querySelector(".app-shell"), "::before").opacity,
    }));
    const opacitySlider = page.getByLabel("背景图可见度");
    await opacitySlider.fill("92");
    await page.waitForFunction(() => {
      return (
        localStorage.getItem("codex-desktop-background-opacity") === "92" &&
        getComputedStyle(document.querySelector(".app-shell"), "::before").opacity ===
          "0.92"
      );
    });
    await page.waitForTimeout(450);
    const backgroundState = await page.evaluate(() => ({
      className: document.querySelector(".app-shell")?.className || "",
      accent: localStorage.getItem("codex-desktop-accent"),
      opacity: localStorage.getItem("codex-desktop-background-opacity"),
      appliedOpacity: getComputedStyle(
        document.querySelector(".app-shell"),
        "::before",
      ).opacity,
      opacityLabel: document.querySelector(
        ".background-opacity-control output",
      )?.textContent,
      message: document.querySelector(".background-settings__status")?.textContent || "",
      thumbnail: Boolean(document.querySelector(".background-thumbnail img")),
      cssImage: getComputedStyle(document.querySelector(".app-shell")).getPropertyValue(
        "--app-background-image",
      ),
    }));
    await page.screenshot({
      path: path.join(screenshotDir, "12-background-settings-dark.png"),
    });
    const appearanceSettingsText = await page.locator(".settings-center").innerText();
    await page
      .locator(".toast button")
      .evaluateAll((buttons) => buttons.forEach((button) => button.click()));
    await page.waitForSelector(".toast", { state: "detached" });
    await page.getByRole("button", { name: "关闭设置" }).click();
    await page.waitForSelector(".settings-center", { state: "detached" });
    await page.waitForTimeout(250);
    await page.screenshot({
      path: path.join(screenshotDir, "13-workbench-background.png"),
    });

    const checks = {
      title: await page.title(),
      conversation: await page.locator(".conversation").textContent(),
      approval: await page.locator(".approval-card").innerText(),
      inspector: await page.locator(".inspector").innerText(),
      settings: appearanceSettingsText,
    };
    await page.evaluate((requestId) => window.__mock.emitResolved(requestId), primaryApprovalId);
    await page.waitForFunction(() => document.title === "Codex CLI Desktop");
    await page.waitForSelector(".approval-card", { state: "detached" });
    await page.waitForSelector(".approval-jump-banner", { state: "detached" });
    const clearedAttentionState = await page.evaluate(() => ({
      title: document.title,
      pendingBadge: Boolean(document.querySelector(".pending-badge")),
      approvalCards: document.querySelectorAll(".approval-card").length,
      approvalRows: document.querySelectorAll(".approval-row-badge").length,
      approvalProjects: document.querySelectorAll(".project-approval-badge").length,
      jumpBanner: Boolean(document.querySelector(".approval-jump-banner")),
    }));
    await page.evaluate(() => {
      window.__mock.emitNotification("turn/completed", {
        threadId: "019b-test-thread-file-tree",
        turn: {
          id: "turn-other-completed",
          status: "completed",
          items: [],
          error: null,
          startedAt: Math.floor(Date.now() / 1000) - 42,
          completedAt: Math.floor(Date.now() / 1000),
          durationMs: 42000,
        },
      });
    });
    await page.waitForSelector(".completion-jump-banner");
    await page.waitForSelector(".completion-attention-bar");
    await page.waitForSelector(".completion-row-badge");
    await page.waitForFunction(() =>
      document.title.startsWith("(1) 已完成"),
    );
    const completionAlertState = await page.evaluate(() => {
      const otherThreadRow = [...document.querySelectorAll(".thread-item")].find(
        (item) => item.textContent?.includes("文件树与 Diff 面板"),
      );
      const projectRow = [...document.querySelectorAll(".project-item")].find(
        (item) => item.textContent?.includes("WuuHuu Harness"),
      );
      return {
        title: document.title,
        sidebarBanner: document.querySelector(".completion-jump-banner")?.textContent || "",
        attentionBar: document.querySelector(".completion-attention-bar")?.textContent || "",
        rowBadge: otherThreadRow?.querySelector(".completion-row-badge")?.textContent || "",
        projectBadge:
          projectRow?.querySelector(".project-completion-badge")?.textContent || "",
        topBadge: document.querySelector(".completion-badge")?.textContent || "",
        systemNotifications: window.__mock.listeners.completionNotifications,
      };
    });
    await page.waitForTimeout(260);
    await page.screenshot({
      path: path.join(screenshotDir, "15-background-completion-alert.png"),
    });
    await page.locator(".completion-attention-bar__action").click();
    await page.waitForFunction(
      () =>
        document.querySelector(".thread-item.is-active .thread-item__title")?.textContent ===
        "文件树与 Diff 面板",
    );
    await page.waitForFunction(() => document.title === "Codex CLI Desktop");
    const completionJumpState = await page.evaluate(() => ({
      activeTitle:
        document.querySelector(".thread-item.is-active .thread-item__title")?.textContent ||
        "",
      title: document.title,
      sidebarBanner: Boolean(document.querySelector(".completion-jump-banner")),
      attentionBar: Boolean(document.querySelector(".completion-attention-bar")),
      completionRows: document.querySelectorAll(".completion-row-badge").length,
      completionProjects: document.querySelectorAll(".project-completion-badge").length,
      topBadge: Boolean(document.querySelector(".completion-badge")),
    }));
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector(".app-shell.has-background");
    await page.waitForFunction(
      (accent) =>
        localStorage.getItem("codex-desktop-accent") === accent &&
        document.querySelector(".background-thumbnail") === null,
      backgroundState.accent,
    );
    const restoredBackground = await page.evaluate(() => ({
      className: document.querySelector(".app-shell")?.className || "",
      accent: localStorage.getItem("codex-desktop-accent"),
      opacity: localStorage.getItem("codex-desktop-background-opacity"),
      appliedOpacity: getComputedStyle(
        document.querySelector(".app-shell"),
        "::before",
      ).opacity,
      pinnedProjects: JSON.parse(
        localStorage.getItem("codex-desktop-pinned-projects") || "[]",
      ),
      pinnedThreads: JSON.parse(
        localStorage.getItem("codex-desktop-pinned-threads") || "[]",
      ),
    }));
    const focusRequestId = await page.evaluate(() => {
      const id = window.__mock.emitRequest("item/tool/requestUserInput", {
        threadId: "019b-test-thread-file-tree",
        turnId: "turn-focus-test",
        itemId: "question-focus-test",
        isBlocking: true,
        autoResolutionMs: null,
        questions: [
          {
            id: "confirm",
            header: "继续执行",
            question: "后台任务需要你的确认，是否继续？",
            isOther: false,
            isSecret: false,
            options: [
              { label: "继续", description: "继续执行任务" },
              { label: "暂停", description: "保持暂停" },
            ],
          },
        ],
      });
      window.__mock.emitFocusThread("019b-test-thread-file-tree");
      return id;
    });
    await page.waitForFunction(
      () =>
        document.querySelector(".thread-item.is-active .thread-item__title")?.textContent ===
        "文件树与 Diff 面板",
    );
    await page.waitForSelector("text=Codex 需要你的输入");
    const focusRequestState = await page.evaluate(() => ({
      activeTitle:
        document.querySelector(".thread-item.is-active .thread-item__title")?.textContent ||
        "",
      title: document.title,
      approvalCard: document.querySelector(".approval-card")?.textContent || "",
    }));
    await page.evaluate((requestId) => window.__mock.emitResolved(requestId), focusRequestId);
    await page.waitForFunction(() => document.title === "Codex CLI Desktop");
    await page.waitForSelector(".approval-card", { state: "detached" });
    await page.getByLabel("查看已归档会话").click();
    await page.waitForTimeout(300);
    await page
      .locator(".thread-item")
      .filter({ hasText: "文件树与 Diff 面板" })
      .click();
    await page.waitForSelector(".archived-composer-guard");
    const archivedGuardState = await page.evaluate(() => ({
      text: document.querySelector(".archived-composer-guard")?.textContent || "",
      button:
        document.querySelector(".archived-composer-guard button")?.textContent || "",
      composerDisabled: document
        .querySelector('textarea[aria-label="发送给 Codex 的消息"]')
        ?.hasAttribute("disabled"),
      archivedRows: document.querySelectorAll(".thread-item").length,
    }));
    await page.waitForTimeout(180);
    await page.screenshot({
      path: path.join(screenshotDir, "18-archived-restore-guard.png"),
    });
    await page.getByRole("button", { name: "恢复会话并继续" }).click();
    await page.waitForSelector(".archived-composer-guard", { state: "detached" });
    await page.waitForFunction(
      () => window.__mock.listeners.unarchived.includes("019b-test-thread-file-tree"),
    );
    const restoredArchivedState = await page.evaluate(() => ({
      unarchived: window.__mock.listeners.unarchived,
      composerDisabled: document
        .querySelector('textarea[aria-label="发送给 Codex 的消息"]')
        ?.hasAttribute("disabled"),
      guardVisible: Boolean(document.querySelector(".archived-composer-guard")),
      activeListToggle: Boolean(
        document.querySelector('button[aria-label="查看已归档会话"]'),
      ),
    }));
    const outputScrollState = await page.evaluate(async () => {
      const threadId = "019b-test-thread-file-tree";
      const viewport = document.querySelector(".conversation-scroll");
      if (!viewport) {
        return null;
      }
      const samples = [];
      const delta =
        "\n\n" +
        "流式输出结果验证：正在整理最终结论、执行记录和文件引用。".repeat(24);
      for (let index = 0; index < 10; index += 1) {
        window.__mock.emitNotification("item/agentMessage/delta", {
          threadId,
          turnId: "turn-output-jitter",
          itemId: "agent-output-jitter",
          delta,
        });
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        samples.push({
          scrollTop: viewport.scrollTop,
          distance:
            viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight,
        });
      }
      const finalText = [
        "## 最终输出结果",
        "",
        "```ts",
        "export const outputStable = true;",
        "```",
        "",
        ...Array.from(
          { length: 18 },
          (_, index) => `- 输出项目 ${index + 1}：最终结果已写入会话。`,
        ),
      ].join("\n");
      window.__mock.emitNotification("item/completed", {
        threadId,
        turnId: "turn-output-jitter",
        item: {
          id: "agent-output-jitter",
          type: "agentMessage",
          text: finalText,
        },
      });
      const completedAt = Math.floor(Date.now() / 1000);
      window.__mock.emitNotification("turn/completed", {
        threadId,
        turn: {
          id: "turn-output-jitter",
          status: "completed",
          items: [],
          error: null,
          startedAt: completedAt - 2,
          completedAt,
          durationMs: 1200,
        },
      });
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      const style = getComputedStyle(viewport);
      const finalDistance =
        viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
      return {
        samples,
        finalDistance,
        scrollBehavior: style.scrollBehavior,
        overflowAnchor: style.overflowAnchor,
        finalTextVisible: Boolean(
          document
            .querySelector(".conversation")
            ?.textContent?.includes("最终输出结果"),
        ),
        monotonic: samples.every(
          (sample, index) =>
            index === 0 ||
            sample.scrollTop >= samples[index - 1].scrollTop - 1,
        ),
        maxDistance: Math.max(
          finalDistance,
          ...samples.map((sample) => sample.distance),
        ),
      };
    });
    await page.getByLabel("在当前目录打开终端").click();
    await page.waitForFunction(
      () => window.__mock.listeners.terminalOpens.length > 0,
    );
    const terminalLaunchState = await page.evaluate(() => ({
      paths: [...window.__mock.listeners.terminalOpens],
      buttonTitle:
        document
          .querySelector('button[aria-label="在当前目录打开终端"]')
          ?.getAttribute("title") || "",
    }));
    await page
      .locator(".inspector__tabs button")
      .filter({ hasText: "终端" })
      .click();
    await page.waitForSelector(".terminal-panel .xterm");
    await page.waitForFunction(
      () => window.__mock.listeners.terminalCreated.length === 1,
    );
    await page.waitForFunction(() =>
      document
        .querySelector(".xterm-rows")
        ?.textContent?.includes("Windows PowerShell"),
    );
    await page.locator(".terminal-host").click({ position: { x: 60, y: 40 } });
    await page.waitForFunction(() =>
      document.activeElement?.classList.contains("xterm-helper-textarea"),
    );
    await page.keyboard.type("echo MOCK_TERMINAL_OK");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() =>
      document
        .querySelector(".xterm-rows")
        ?.textContent?.includes("MOCK_TERMINAL_OK"),
    );
    await page
      .locator(".inspector__tabs button")
      .filter({ hasText: "过程" })
      .click();
    await page.waitForSelector(".inspector__terminal.is-hidden", {
      state: "attached",
    });
    await page
      .locator(".inspector__tabs button")
      .filter({ hasText: "终端" })
      .click();
    await page.waitForSelector(".terminal-panel:not(.is-hidden) .xterm");
    const terminalBeforeRestart = await page.evaluate(() => ({
      created: window.__mock.listeners.terminalCreated.length,
      disposed: window.__mock.listeners.terminalDisposed.length,
      text: document.querySelector(".xterm-rows")?.textContent || "",
    }));
    await page.waitForTimeout(180);
    await page.screenshot({
      path: path.join(screenshotDir, "32-embedded-terminal.png"),
    });
    await page.getByRole("button", { name: "重启终端" }).click();
    await page.waitForFunction(
      () => window.__mock.listeners.terminalCreated.length === 2,
    );
    await page.waitForSelector(".terminal-panel__status.is-running");
    const externalTerminalCount = terminalLaunchState.paths.length;
    await page.getByRole("button", { name: "在外部终端打开" }).click();
    await page.waitForFunction(
      (expected) => window.__mock.listeners.terminalOpens.length === expected,
      externalTerminalCount + 1,
    );
    const embeddedTerminalState = await page.evaluate(
      (beforeRestart) => ({
        beforeRestart,
        created: window.__mock.listeners.terminalCreated.map((item) => ({
          cwd: item.cwd,
          shell: item.shell,
        })),
        writes: window.__mock.listeners.terminalWrites
          .map((item) => item.data)
          .join(""),
        disposed: [...window.__mock.listeners.terminalDisposed],
        resized: window.__mock.listeners.terminalResizes.length > 0,
        externalOpens: [...window.__mock.listeners.terminalOpens],
        statusText:
          document.querySelector(".terminal-panel__status")?.textContent || "",
        helperText:
          document.querySelector(".terminal-panel__footer")?.textContent || "",
      }),
      terminalBeforeRestart,
    );
    await page.evaluate(() => {
      const markdown = [
        "## 文档渲染增强",
        "",
        "行内公式：$E = mc^2$。",
        "",
        "$$",
        "\\int_0^1 x^2 dx = \\frac{1}{3}",
        "$$",
        "",
        "```mermaid",
        "graph TD",
        "  A[用户问题] --> B[Codex 分析]",
        "  B --> C[生成图表与文档]",
        "```",
        "",
        "![架构预览](/test-preview.svg)",
      ].join("\n");
      window.__mock.emitNotification("item/completed", {
        threadId: "019b-test-thread-file-tree",
        turnId: "turn-output-jitter",
        item: {
          id: "doc-enhancement",
          type: "agentMessage",
          text: markdown,
        },
      });
    });
    await page.waitForSelector(".katex");
    await page.waitForSelector(".mermaid-diagram svg", { timeout: 30000 });
    await page.waitForSelector(".markdown-image-wrap img", { timeout: 15000 });
    const markdownEnhancementState = await page.evaluate(() => ({
      katexCount: document.querySelectorAll(".katex").length,
      displayMath: Boolean(document.querySelector(".katex-display")),
      mermaidSvg: Boolean(document.querySelector(".mermaid-diagram svg")),
      mermaidSource:
        document.querySelector(".mermaid-source")?.textContent || "",
      imageCount: document.querySelectorAll(".markdown-image-wrap img").length,
    }));
    await page.waitForTimeout(220);
    await page.screenshot({
      path: path.join(screenshotDir, "28-markdown-mermaid-math.png"),
    });
    await page.locator(".markdown-image-wrap").last().click();
    await page.waitForSelector(".image-lightbox");
    const lightboxState = await page.evaluate(() => ({
      open: Boolean(document.querySelector(".image-lightbox")),
      alt: document.querySelector(".image-lightbox > img")?.getAttribute("alt") || "",
      closeButton: Boolean(document.querySelector(".image-lightbox__close")),
    }));
    await page.waitForTimeout(180);
    await page.screenshot({
      path: path.join(screenshotDir, "29-image-lightbox.png"),
    });
    await page.keyboard.press("Escape");
    await page.waitForSelector(".image-lightbox", { state: "detached" });
    const exportMenuSummary = page.locator(".topbar-export-menu summary");
    await exportMenuSummary.click();
    await page.waitForSelector(".topbar-export-menu__items");
    await page.waitForTimeout(160);
    await page.screenshot({
      path: path.join(screenshotDir, "30-export-menu.png"),
    });
    for (const [label, expectedFormat] of [
      ["导出 Markdown", "markdown"],
      ["导出 HTML", "html"],
      ["导出 PDF", "pdf"],
    ]) {
      const menuOpen = await page
        .locator(".topbar-export-menu")
        .evaluate((element) => element.hasAttribute("open"));
      if (!menuOpen) {
        await exportMenuSummary.click();
      }
      const countBefore = await page.evaluate(
        () => window.__mock.listeners.exports.length,
      );
      await page
        .locator(".topbar-export-menu__items")
        .getByRole("button", { name: label })
        .click();
      await page.waitForFunction(
        (expectedCount) =>
          window.__mock.listeners.exports.length === expectedCount,
        countBefore + 1,
      );
      const exported = await page.evaluate(
        () => window.__mock.listeners.exports.at(-1),
      );
      if (exported.format !== expectedFormat) {
        throw new Error(
          `Export format mismatch: expected ${expectedFormat}, got ${exported.format}`,
        );
      }
    }
    const exportState = await page.evaluate(() => ({
      formats: window.__mock.listeners.exports.map((item) => item.format),
      markdown:
        window.__mock.listeners.exports.find(
          (item) => item.format === "markdown",
        )?.markdown || "",
      html:
        window.__mock.listeners.exports.find((item) => item.format === "html")
          ?.html || "",
      names: window.__mock.listeners.exports.map(
        (item) => item.suggestedName,
      ),
    }));

    await page.getByLabel("提示词模板").click();
    await page.waitForSelector(".template-picker");
    await page
      .locator(".template-card")
      .filter({ hasText: "代码审查" })
      .locator(".template-card__apply")
      .click();
    await page.waitForFunction(
      () =>
        document
          .querySelector('textarea[aria-label="发送给 Codex 的消息"]')
          ?.value?.includes("请审查当前变更"),
    );
    await page
      .locator('textarea[aria-label="发送给 Codex 的消息"]')
      .fill("请审查当前改动并给出风险排序");
    await page.getByLabel("提示词模板").click();
    await page.getByLabel("新模板名称").fill("我的改动审查");
    await page.getByRole("button", { name: "保存当前输入" }).click();
    await page.waitForFunction(() =>
      JSON.parse(
        localStorage.getItem("codex-desktop-prompt-templates") || "[]",
      ).some((item) => item.name === "我的改动审查"),
    );
    const promptTemplateState = await page.evaluate(() => ({
      pickerVisible: Boolean(document.querySelector(".template-picker")),
      builtinNames: Array.from(
        document.querySelectorAll(".template-card__apply strong"),
      ).map((item) => item.textContent || ""),
      stored: JSON.parse(
        localStorage.getItem("codex-desktop-prompt-templates") || "[]",
      ),
    }));
    await page.waitForTimeout(180);
    await page.screenshot({
      path: path.join(screenshotDir, "31-prompt-templates.png"),
    });
    await page.getByLabel("关闭提示词模板").click();
    await page
      .locator('textarea[aria-label="发送给 Codex 的消息"]')
      .fill("");
    const longApprovalRequestId = await page.evaluate(() => {
      const command = [
        "npm run test -- approval-center",
        ...Array.from(
          { length: 42 },
          (_, index) =>
            `--long-approval-argument-${String(index + 1).padStart(2, "0")}=approval-scrollbar-regression-segment`,
        ),
      ].join(" ");
      return window.__mock.emitRequest("item/commandExecution/requestApproval", {
        kind: "command",
        threadId: "019b-test-thread-file-tree",
        turnId: "turn-long-approval",
        itemId: "cmd-long-approval",
        startedAtMs: Date.now(),
        environmentId: null,
        reason: "验证超长命令不会挡住审批按钮，可拖动竖向滚动条查看。",
        command,
        cwd: "D:\\WuuHuu Harness",
        availableDecisions: ["accept", "acceptForSession", "decline", "cancel"],
      });
    });
    await page.waitForSelector(".approval-stack");
    await page.waitForSelector("text=命令执行审批");
    await page.waitForTimeout(180);
    const approvalScrollTopState = await page.evaluate(() => {
      const stack = document.querySelector(".approval-stack");
      const actions = stack?.querySelector(".approval-actions");
      const scrollbar = stack?.parentElement?.querySelector(
        ".approval-scrollbar",
      );
      const thumb = scrollbar?.querySelector(".approval-scrollbar__thumb");
      const stackRect = stack?.getBoundingClientRect();
      const actionsRect = actions?.getBoundingClientRect();
      const scrollbarRect = scrollbar?.getBoundingClientRect();
      const thumbRect = thumb?.getBoundingClientRect();
      return {
        clientHeight: stack?.clientHeight ?? 0,
        scrollHeight: stack?.scrollHeight ?? 0,
        scrollTop: stack?.scrollTop ?? 0,
        focusable: stack?.tabIndex ?? -1,
        scrollbarWidth: scrollbarRect?.width ?? 0,
        scrollbarHeight: scrollbarRect?.height ?? 0,
        thumbHeight: thumbRect?.height ?? 0,
        scrollbarValue: Number(scrollbar?.getAttribute("aria-valuenow") ?? -1),
        buttonsInitiallyHidden: Boolean(
          stackRect && actionsRect && actionsRect.bottom > stackRect.bottom + 1,
        ),
      };
    });
    await page.screenshot({
      path: path.join(
        screenshotDir,
        "21-approval-long-command-scroll-top.png",
      ),
    });
    const approvalStackBox = await page.locator(".approval-stack").boundingBox();
    if (approvalStackBox) {
      await page.mouse.move(
        approvalStackBox.x + approvalStackBox.width / 2,
        approvalStackBox.y + Math.min(90, approvalStackBox.height / 2),
      );
      await page.mouse.wheel(0, 480);
      await page.waitForTimeout(120);
    }
    const approvalScrollWheelState = await page.evaluate(() => ({
      scrollTop: document.querySelector(".approval-stack")?.scrollTop ?? 0,
    }));
    await page.evaluate(() => {
      const stack = document.querySelector(".approval-stack");
      if (stack) {
        stack.scrollTop = 0;
      }
    });
    await page.waitForTimeout(120);
    const scrollbarBox = await page.locator(".approval-scrollbar").boundingBox();
    const thumbBox = await page
      .locator(".approval-scrollbar__thumb")
      .boundingBox();
    if (scrollbarBox && thumbBox) {
      await page.mouse.move(
        thumbBox.x + thumbBox.width / 2,
        thumbBox.y + Math.min(18, thumbBox.height / 2),
      );
      await page.mouse.down();
      await page.mouse.move(
        scrollbarBox.x + scrollbarBox.width / 2,
        scrollbarBox.y + scrollbarBox.height - 8,
        { steps: 12 },
      );
      await page.mouse.up();
    }
    await page.waitForTimeout(180);
    const approvalScrollBottomState = await page.evaluate(() => {
      const stack = document.querySelector(".approval-stack");
      const actions = stack?.querySelector(".approval-actions");
      const scrollbar = stack?.parentElement?.querySelector(
        ".approval-scrollbar",
      );
      const thumb = scrollbar?.querySelector(".approval-scrollbar__thumb");
      const stackRect = stack?.getBoundingClientRect();
      const actionsRect = actions?.getBoundingClientRect();
      const scrollbarRect = scrollbar?.getBoundingClientRect();
      const thumbRect = thumb?.getBoundingClientRect();
      return {
        scrollTop: stack?.scrollTop ?? 0,
        maxScrollTop: stack
          ? Math.max(0, stack.scrollHeight - stack.clientHeight)
          : 0,
        scrollbarValue: Number(scrollbar?.getAttribute("aria-valuenow") ?? -1),
        thumbAtBottom: Boolean(
          scrollbarRect &&
            thumbRect &&
            Math.abs(scrollbarRect.bottom - thumbRect.bottom) <= 2,
        ),
        buttonsVisible: Boolean(
          stackRect &&
            actionsRect &&
            actionsRect.top >= stackRect.top - 1 &&
            actionsRect.bottom <= stackRect.bottom + 1,
        ),
        actionsText: actions?.textContent || "",
      };
    });
    await page.screenshot({
      path: path.join(
        screenshotDir,
        "22-approval-long-command-scroll-bottom.png",
      ),
    });
    await page.evaluate(
      (requestId) => window.__mock.emitResolved(requestId),
      longApprovalRequestId,
    );
    await page.waitForSelector(".approval-stack", { state: "detached" });
    await page.evaluate(() =>
      window.__mock.emitUpdateState({
        phase: "available",
        latestVersion: "0.4.3",
        releaseName: "v0.4.3",
        releaseDate: "2026-12-28T00:00:00.000Z",
        releaseNotes:
          "## 0.4.3 更新\n- 支持 GitHub Releases 一键更新\n- 显示完整功能简介\n- 安装前安全停止 Codex 任务",
        message: "发现新版本 v0.4.3。",
        checkedAt: Date.now(),
      }),
    );
    await page.waitForSelector(".update-banner");
    const updateBannerState = await page.evaluate(() => ({
      title:
        document.querySelector(".update-banner__copy strong")?.textContent || "",
      summary:
        document.querySelector(".update-banner__copy > span")?.textContent || "",
      buttons: Array.from(
        document.querySelectorAll(".update-banner button"),
      ).map((button) => button.textContent?.trim() || ""),
    }));
    await page.getByRole("button", { name: "查看说明" }).click();
    await page.waitForSelector(".update-settings-card");
    const updateSettingsState = await page.evaluate(() => ({
      activeTab:
        document.querySelector(".settings-nav button.is-active span")
          ?.textContent || "",
      card: document.querySelector(".update-settings-card")?.textContent || "",
      notes:
        document.querySelector(".update-release-notes__body")?.textContent || "",
    }));
    await page.waitForTimeout(180);
    await page.screenshot({
      path: path.join(screenshotDir, "19-update-settings-dark.png"),
    });
    await page.getByLabel("关闭设置").click();
    await page.waitForSelector(".update-settings-card", { state: "detached" });
    await page
      .locator(".update-banner")
      .getByRole("button", { name: "下载更新" })
      .click();
    await page.waitForSelector(".update-banner__progress");
    const updateDownloadingState = await page.evaluate(() => ({
      title:
        document.querySelector(".update-banner__copy strong")?.textContent || "",
      progressWidth:
        document.querySelector(".update-banner__progress i")?.style.width || "",
    }));
    await page.evaluate(() =>
      window.__mock.emitUpdateState({
        phase: "downloaded",
        progressPercent: 100,
        bytesPerSecond: null,
        transferred: 123417000,
        total: 123417000,
        message: "更新已下载完成，可以重启并安装。",
      }),
    );
    await page.getByRole("button", { name: "立即重启并安装" }).click();
    await page.waitForFunction(() => window.__mock.listeners.installedUpdates === 1);
    const updateInstallState = await page.evaluate(() => ({
      installedUpdates: window.__mock.listeners.installedUpdates,
      bannerText: document.querySelector(".update-banner")?.textContent || "",
      installingSpin: Boolean(document.querySelector(".update-banner .spin")),
    }));
    await page.waitForTimeout(180);
    await page.screenshot({
      path: path.join(screenshotDir, "20-update-installing-dark.png"),
    });
    await page.evaluate(() => {
      const threadId = "019b-test-thread-file-tree";
      const completedAt = Math.floor(Date.now() / 1000);
      for (let index = 0; index < 40; index += 1) {
        window.__mock.emitNotification("turn/completed", {
          threadId,
          turn: {
            id: `turn-window-${index}`,
            status: "completed",
            items: [],
            error: null,
            startedAt: completedAt - 1,
            completedAt,
            durationMs: 100,
          },
        });
      }
    });
    await page.waitForSelector(".turn-load-earlier");
    const turnWindowBefore = await page.evaluate(() => ({
      renderedTurns: document.querySelectorAll(".conversation .turn").length,
      buttonText:
        document.querySelector(".turn-load-earlier")?.textContent?.trim() || "",
    }));
    await page.locator(".turn-load-earlier").click();
    await page.waitForSelector(".turn-load-earlier", { state: "detached" });
    const turnWindowAfter = await page.evaluate(() => ({
      renderedTurns: document.querySelectorAll(".conversation .turn").length,
      buttonVisible: Boolean(document.querySelector(".turn-load-earlier")),
    }));
    const newYearPage = await browser.newPage({
      viewport: { width: 1520, height: 960 },
      deviceScaleFactor: 1,
    });
    newYearPage.on("pageerror", (error) =>
      errors.push(`new-year pageerror: ${error.message}`),
    );
    newYearPage.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(`new-year console: ${message.text()}`);
      }
    });
    await installMockClock(
      newYearPage,
      new Date(2026, 11, 31, 9, 0, 0).getTime(),
    );
    await installMockBridge(newYearPage, { markNewYearSeen: false });
    await newYearPage.goto("http://127.0.0.1:4173", {
      waitUntil: "networkidle",
    });
    await newYearPage.waitForSelector(".new-year-dialog");
    await newYearPage.waitForTimeout(450);
    const newYearInitial = await newYearPage.evaluate(() => ({
      visible: Boolean(document.querySelector(".new-year-dialog")),
      title: document.querySelector("#new-year-title")?.textContent || "",
      targetYear:
        document.querySelector(".new-year-dialog__emblem strong")?.textContent ||
        "",
      dates:
        document.querySelector(".new-year-dialog__dates")?.textContent || "",
      role: document.querySelector(".new-year-dialog")?.getAttribute("role"),
      modal: document
        .querySelector(".new-year-dialog")
        ?.getAttribute("aria-modal"),
      primary:
        document.querySelector(".new-year-dialog__primary")?.textContent || "",
      hasClose: Boolean(document.querySelector(".new-year-dialog__close")),
      focused:
        document.activeElement?.classList.contains("new-year-dialog__primary") ||
        false,
      text: document.querySelector(".new-year-dialog")?.textContent || "",
      seen: localStorage.getItem("codex-desktop-new-year-seen"),
    }));
    await newYearPage.screenshot({
      path: path.join(screenshotDir, "33-new-year-greeting.png"),
    });
    await newYearPage
      .getByRole("button", { name: "带着好运继续" })
      .click();
    await newYearPage.waitForSelector(".new-year-dialog", {
      state: "detached",
    });
    const newYearSeenAfterDismiss = await newYearPage.evaluate(() =>
      localStorage.getItem("codex-desktop-new-year-seen"),
    );

    await newYearPage.evaluate((nextNow) => {
      localStorage.setItem("__codex_ui_mock_now", String(nextNow));
    }, new Date(2027, 0, 1, 9, 0, 0).getTime());
    await newYearPage.reload({ waitUntil: "networkidle" });
    await newYearPage.waitForSelector(".app-shell");
    await newYearPage.waitForTimeout(180);
    const sameCampaignNextDayVisible = await newYearPage.evaluate(() =>
      Boolean(document.querySelector(".new-year-dialog")),
    );

    await newYearPage.evaluate((nextNow) => {
      localStorage.setItem("__codex_ui_mock_now", String(nextNow));
    }, new Date(2027, 11, 31, 9, 0, 0).getTime());
    await newYearPage.reload({ waitUntil: "networkidle" });
    await newYearPage.waitForSelector(".new-year-dialog");
    const nextYearGreeting = await newYearPage.evaluate(() => ({
      title: document.querySelector("#new-year-title")?.textContent || "",
      targetYear:
        document.querySelector(".new-year-dialog__emblem strong")?.textContent ||
        "",
    }));
    await newYearPage
      .getByRole("button", { name: "关闭新年祝福" })
      .click();
    await newYearPage.waitForSelector(".new-year-dialog", {
      state: "detached",
    });
    const nextYearSeen = await newYearPage.evaluate(() =>
      localStorage.getItem("codex-desktop-new-year-seen"),
    );

    await newYearPage.evaluate((nextNow) => {
      localStorage.setItem("__codex_ui_mock_now", String(nextNow));
    }, new Date(2028, 0, 5, 9, 0, 0).getTime());
    await newYearPage.reload({ waitUntil: "networkidle" });
    await newYearPage.waitForSelector(".app-shell");
    await newYearPage.waitForTimeout(180);
    const expiredCampaignVisible = await newYearPage.evaluate(() =>
      Boolean(document.querySelector(".new-year-dialog")),
    );
    await newYearPage.close();
    const newYearGreetingState = {
      initial: newYearInitial,
      seenAfterDismiss: newYearSeenAfterDismiss,
      sameCampaignNextDayVisible,
      nextYearGreeting,
      nextYearSeen,
      expiredCampaignVisible,
    };
    const required = [
      checks.title.includes("Codex CLI Desktop"),
      newYearGreetingState.initial.visible &&
        newYearGreetingState.initial.title.includes("新年快乐") &&
        newYearGreetingState.initial.targetYear === "2027" &&
        newYearGreetingState.initial.dates.includes("2026") &&
        newYearGreetingState.initial.dates.includes("2027") &&
        newYearGreetingState.initial.role === "dialog" &&
        newYearGreetingState.initial.modal === "true" &&
        newYearGreetingState.initial.primary.includes("带着好运继续") &&
        newYearGreetingState.initial.hasClose &&
        newYearGreetingState.initial.focused &&
        newYearGreetingState.initial.text.includes("2027") &&
        newYearGreetingState.initial.seen === null &&
        newYearGreetingState.seenAfterDismiss === "2026-new-year" &&
        newYearGreetingState.sameCampaignNextDayVisible === false &&
        newYearGreetingState.nextYearGreeting.title.includes("新年快乐") &&
        newYearGreetingState.nextYearGreeting.targetYear === "2028" &&
        newYearGreetingState.nextYearSeen === "2027-new-year" &&
        newYearGreetingState.expiredCampaignVisible === false,
      checks.conversation.includes("已修复连续审批时的队列消费问题"),
      checks.conversation.includes("正在核对"),
      citationState.count === 2 &&
        citationState.sourceLabel.includes("航空航天概论第一章_PPT要点总结.pdf") &&
        citationState.sourceLabel.includes("来源") &&
        citationState.outputLabel.includes("Question-Set-solution.pdf") &&
        citationState.outputLabel.includes("第 4 页") &&
        !citationState.rawDirectiveVisible &&
        citationOpenState.openedFiles.includes(
          "D:/26Fall/航空航天概论/output/pdf/航空航天概论第一章_PPT要点总结.pdf",
        ) &&
        citationOpenState.errorState === 0,
      !firstTurnText.includes("完成") &&
        !firstTurnText.includes("已应用") &&
        firstTurnPills === 0,
      checks.approval.includes("npm run test -- approval-center"),
      checks.inspector.includes("src/workbench/approval.ts"),
      mcpSettingsText.includes("docs") &&
        mcpSettingsText.includes("github") &&
        mcpCapabilityState.text.includes("添加 MCP Server") &&
        mcpCapabilityState.docsStatus.includes("已连接") &&
        !mcpCapabilityState.docsStatus.includes("未知状态") &&
        mcpCapabilityState.actions.includes("mcp-tool:docs:search") &&
        mcpCapabilityState.toolResult.includes("mock result docs/search") &&
        skillsCapabilityState.text.includes("添加扫描目录") &&
        skillsCapabilityState.actions.includes(
          "skill-toggle:openai-docs:false",
        ) &&
        pluginsCapabilityState.actions.includes(
          "plugin-install:GitHub Collab",
        ) &&
        pluginsCapabilityState.marketplaces.includes("openai-curated") &&
        pluginsCapabilityState.marketplaces.includes("team-local") &&
        featuresHooksState.text.includes("postToolUse") &&
        featuresHooksState.text.includes("npm run lint") &&
        featuresHooksState.actions.some((action) =>
          action.includes("realtime_conversation"),
        ),
      checks.settings.includes("预选主题色") &&
        checks.settings.includes("背景图与自动配色") &&
        checks.settings.includes("aurora-night.png"),
      lightStyles.theme === "light" &&
        lightStyles.activeTab.background === "rgb(255, 255, 255)" &&
        lightStyles.activeProject.background === "rgb(228, 235, 247)",
      presetCount === 11 &&
        auroraPalette.stored === "#2dd4bf" &&
        auroraPalette.accent.startsWith("#") &&
        auroraPalette.selectedName?.includes("极光青"),
      invalidAccent.stored === "#2dd4bf" &&
        invalidAccent.error.includes("3 位或 6 位十六进制色号"),
      customPalette.stored === "#fb7185" &&
        customPalette.input === "#FB7185" &&
        customPalette.accent !== auroraPalette.accent &&
        ["#07101e", "#ffffff"].includes(customPalette.onAccent),
      darkCustomPalette.theme === "dark" &&
        darkCustomPalette.stored === "#fb7185" &&
        darkCustomPalette.accent !== customPalette.accent &&
        ["#07101e", "#ffffff"].includes(darkCustomPalette.onAccent),
      backgroundApprovalState.title.startsWith("(2) 等待审批") &&
        backgroundApprovalState.attentionBar.includes("有一项后台操作正在等待你审批") &&
        backgroundApprovalState.attentionBar.includes("文件树与 Diff 面板") &&
        backgroundApprovalState.sidebarBanner.includes("2 项操作等待审批") &&
        backgroundApprovalState.pendingBadge.includes("2 项待审批") &&
        backgroundApprovalState.rowBadge.includes("待审批") &&
        backgroundApprovalState.projectBadge.includes("2") &&
        backgroundApprovalState.activeTitle === "重构工作台审批流",
      approvalJumpState.activeTitle === "文件树与 Diff 面板" &&
        approvalJumpState.attentionBarVisible &&
        approvalJumpState.attentionBar.includes("重构工作台审批流") &&
        approvalJumpState.approvalCard.includes("文件修改审批"),
      sidebarJumpState.activeTitle === "重构工作台审批流" &&
        !sidebarJumpState.attentionBarVisible &&
        sidebarJumpState.title.startsWith("(1) 等待审批") &&
        sidebarJumpState.approvalCard.includes("命令执行审批"),
      clearedAttentionState.title === "Codex CLI Desktop" &&
        !clearedAttentionState.pendingBadge &&
        clearedAttentionState.approvalCards === 0 &&
        clearedAttentionState.approvalRows === 0 &&
        clearedAttentionState.approvalProjects === 0 &&
        !clearedAttentionState.jumpBanner,
      notificationPreferencesOff.stored.completion === false &&
        notificationPreferencesOff.stored.approval === true &&
        notificationPreferencesOff.main.completion === false &&
        notificationPreferencesOff.main.approval === true &&
        notificationPreferencesOn.stored.completion === true &&
        notificationPreferencesOn.main.completion === true,
      completionAlertState.title.startsWith("(1) 已完成") &&
        completionAlertState.sidebarBanner.includes("后台对话已完成") &&
        completionAlertState.sidebarBanner.includes("文件树与 Diff 面板") &&
        completionAlertState.attentionBar.includes("有一个后台对话已完成") &&
        completionAlertState.attentionBar.includes("查看结果") &&
        completionAlertState.rowBadge.includes("已完成") &&
        completionAlertState.projectBadge.includes("1") &&
        completionAlertState.topBadge.includes("1 项已完成") &&
        completionAlertState.systemNotifications.some(
          (item) =>
            item.threadId === "019b-test-thread-file-tree" &&
            item.status === "completed" &&
            item.title === "文件树与 Diff 面板",
        ),
      completionJumpState.activeTitle === "文件树与 Diff 面板" &&
        completionJumpState.title === "Codex CLI Desktop" &&
        !completionJumpState.sidebarBanner &&
        !completionJumpState.attentionBar &&
        completionJumpState.completionRows === 0 &&
        completionJumpState.completionProjects === 0 &&
        !completionJumpState.topBadge,
      focusRequestState.activeTitle === "文件树与 Diff 面板" &&
        focusRequestState.title.startsWith("(1) 等待审批") &&
        focusRequestState.approvalCard.includes("Codex 需要你的输入"),
      archivedGuardState.text.includes("该对话已归档") &&
        archivedGuardState.text.includes("恢复后才能继续发送消息") &&
        archivedGuardState.button.includes("恢复会话并继续") &&
        archivedGuardState.composerDisabled === true &&
        restoredArchivedState.unarchived.includes("019b-test-thread-file-tree") &&
        !restoredArchivedState.composerDisabled &&
        !restoredArchivedState.guardVisible &&
        restoredArchivedState.activeListToggle,
      Boolean(outputScrollState) &&
        outputScrollState.monotonic &&
        outputScrollState.maxDistance <= 2 &&
        outputScrollState.finalDistance <= 2 &&
        outputScrollState.scrollBehavior === "auto" &&
        outputScrollState.overflowAnchor === "none" &&
        outputScrollState.finalTextVisible,
      terminalLaunchState.paths.includes("D:\\WuuHuu Harness") &&
        terminalLaunchState.buttonTitle.includes("D:\\WuuHuu Harness"),
      embeddedTerminalState.beforeRestart.created === 1 &&
        embeddedTerminalState.beforeRestart.disposed === 0 &&
        embeddedTerminalState.beforeRestart.text.includes("Windows PowerShell") &&
        embeddedTerminalState.beforeRestart.text.includes("MOCK_TERMINAL_OK") &&
        embeddedTerminalState.created.length === 2 &&
        embeddedTerminalState.created.every(
          (item) =>
            item.cwd === "D:\\WuuHuu Harness" &&
            item.shell === "powershell.exe",
        ) &&
        embeddedTerminalState.writes.includes("echo MOCK_TERMINAL_OK") &&
        embeddedTerminalState.disposed.length === 1 &&
        embeddedTerminalState.resized &&
        embeddedTerminalState.externalOpens.length ===
          terminalLaunchState.paths.length + 1 &&
        embeddedTerminalState.statusText.includes("运行中") &&
        embeddedTerminalState.helperText.includes("powershell.exe") &&
        embeddedTerminalState.helperText.includes("Ctrl+Shift+C"),
      searchEnhancementState.group.includes("WuuHuu Harness") &&
        searchEnhancementState.highlighted.toLowerCase() === "design" &&
        searchEnhancementState.header.includes("搜索结果"),
      markdownEnhancementState.katexCount >= 2 &&
        markdownEnhancementState.displayMath &&
        markdownEnhancementState.mermaidSvg &&
        markdownEnhancementState.mermaidSource.includes("graph TD") &&
        markdownEnhancementState.imageCount >= 1 &&
        lightboxState.open &&
        lightboxState.alt === "架构预览" &&
        lightboxState.closeButton,
      exportState.formats.join(",") === "markdown,html,pdf" &&
        exportState.markdown.includes("# 文件树与 Diff 面板") &&
        exportState.markdown.includes("文档渲染增强") &&
        exportState.html.includes("@media print") &&
        exportState.html.includes("文档渲染增强") &&
        exportState.names.every(
          (name) => name && !/[<>:"/\\|?*]/.test(name),
        ),
      promptTemplateState.pickerVisible &&
        promptTemplateState.builtinNames.includes("代码审查") &&
        promptTemplateState.stored.some(
          (item) => item.name === "我的改动审查",
        ),
      turnWindowBefore.renderedTurns === 30 &&
        turnWindowBefore.buttonText.includes("加载更早的回合") &&
        turnWindowAfter.renderedTurns > 30 &&
        !turnWindowAfter.buttonVisible,
      approvalScrollTopState.scrollHeight >
        approvalScrollTopState.clientHeight + 120 &&
        approvalScrollTopState.scrollbarWidth >= 10 &&
        approvalScrollTopState.scrollbarHeight >= 100 &&
        approvalScrollTopState.thumbHeight >= 48 &&
        approvalScrollTopState.thumbHeight <
          approvalScrollTopState.scrollbarHeight - 30 &&
        approvalScrollTopState.scrollbarValue === 0 &&
        approvalScrollTopState.focusable === 0 &&
        approvalScrollTopState.buttonsInitiallyHidden &&
        approvalScrollWheelState.scrollTop > 0 &&
        approvalScrollBottomState.maxScrollTop > 0 &&
        approvalScrollBottomState.scrollTop >=
          approvalScrollBottomState.maxScrollTop - 2 &&
        approvalScrollBottomState.scrollbarValue === 100 &&
        approvalScrollBottomState.thumbAtBottom &&
        approvalScrollBottomState.buttonsVisible &&
        approvalScrollBottomState.actionsText.includes("允许一次") &&
        approvalScrollBottomState.actionsText.includes("拒绝"),
      updateBannerState.title.includes("发现新版本 v0.4.3") &&
        updateBannerState.summary.includes("支持 GitHub Releases 一键更新") &&
        updateBannerState.buttons.includes("查看说明") &&
        updateBannerState.buttons.includes("下载更新") &&
        updateSettingsState.activeTab.includes("版本与更新") &&
        updateSettingsState.card.includes("v0.4.2") &&
        updateSettingsState.card.includes("v0.4.3") &&
        updateSettingsState.notes.includes("显示完整功能简介") &&
        updateDownloadingState.title.includes("18%") &&
        updateDownloadingState.progressWidth === "18%" &&
        updateInstallState.installedUpdates === 1 &&
        updateInstallState.bannerText.includes("正在重启并安装更新") &&
        updateInstallState.installingSpin,
      projectMenuText.includes("置顶项目") &&
        projectMenuText.includes("在此项目新建会话") &&
        projectMenuText.includes("打开项目目录") &&
        threadMenuText.includes("置顶对话") &&
        threadMenuText.includes("分叉对话") &&
        threadMenuText.includes("归档对话") &&
        threadMenuText.includes("复制会话 ID"),
      pinnedState.projectIds.includes("019b-test-project-design") &&
        pinnedState.threadIds.includes("019b-test-thread-file-tree") &&
        pinnedState.projects.indexOf("Design Tokens") <
          pinnedState.projects.indexOf("WuuHuu Harness") &&
        pinnedState.threads[0] === "文件树与 Diff 面板" &&
        pinnedState.divider.includes("其他对话"),
      projectSearchResult.includes("Design Tokens") &&
        !projectSearchResult.includes("WuuHuu Harness") &&
        emptyProjectSearch.includes("没有匹配的项目"),
      Boolean(sidebarBoxBefore) &&
        Boolean(inspectorBoxBefore) &&
        Boolean(sidebarBoxResized) &&
        Boolean(inspectorBoxResized) &&
        sidebarBoxResized.width >= sidebarBoxBefore.width + 30 &&
        inspectorBoxResized.width >= inspectorBoxBefore.width + 25 &&
        resizedWidths.sidebar >= 340 &&
        resizedWidths.inspector >= 450 &&
        Math.abs(resetWidths.sidebar - 292) <= 2 &&
        Math.abs(resetWidths.inspector - 410) <= 2,
      backgroundState.className.includes("has-background") &&
        /^#[0-9a-f]{6}$/.test(backgroundState.accent || "") &&
        backgroundState.accent !== "#fb7185" &&
        defaultOpacity.stored === "82" &&
        defaultOpacity.applied === "0.82" &&
        backgroundState.opacity === "92" &&
        backgroundState.appliedOpacity === "0.92" &&
        backgroundState.opacityLabel.includes("92%") &&
        backgroundState.message.includes("提取主题色") &&
        backgroundState.thumbnail &&
        backgroundState.cssImage.includes("blob:"),
      restoredBackground.className.includes("has-background") &&
        restoredBackground.accent === backgroundState.accent &&
        restoredBackground.opacity === "92" &&
        restoredBackground.appliedOpacity === "0.92" &&
        restoredBackground.pinnedProjects.includes("019b-test-project-design") &&
        restoredBackground.pinnedThreads.includes("019b-test-thread-file-tree"),
    ];
    if (errors.length > 0 || required.some((value) => !value)) {
      throw new Error(
        JSON.stringify(
          {
            errors,
            failedChecks: required
              .map((value, index) => ({ check: index + 1, passed: value }))
              .filter((item) => !item.passed),
            approvalJumpState,
            sidebarJumpState,
            clearedAttentionState,
            notificationPreferencesOff,
            notificationPreferencesOn,
            completionAlertState,
            completionJumpState,
            focusRequestState,
            citationState,
            citationOpenState,
            archivedGuardState,
            restoredArchivedState,
            outputScrollState,
            terminalLaunchState,
            embeddedTerminalState,
            newYearGreetingState,
            searchEnhancementState,
            markdownEnhancementState,
            lightboxState,
            exportState,
            promptTemplateState,
            turnWindowBefore,
            turnWindowAfter,
            approvalScrollTopState,
            approvalScrollWheelState,
            approvalScrollBottomState,
            mcpCapabilityState,
            skillsCapabilityState,
            pluginsCapabilityState,
            featuresHooksState,
            updateBannerState,
            updateSettingsState,
            updateDownloadingState,
            updateInstallState,
            defaultOpacity,
            backgroundState,
            restoredBackground,
            title: checks.title,
          },
          null,
          2,
        ),
      );
    }
    console.log(
      JSON.stringify(
        {
          ok: true,
          screenshots: [
            "01-empty-workbench-dark.png",
            "02-approval-workbench-dark.png",
            "03-changes-dark.png",
            "04-approval-workbench-light.png",
            "05-settings-light.png",
            "06-accent-presets-light.png",
            "07-accent-custom-light.png",
            "08-accent-custom-dark.png",
            "09-context-menu-project.png",
            "10-pinned-sidebar.png",
            "11-resizable-panels.png",
            "12-background-settings-dark.png",
            "13-workbench-background.png",
            "14-background-approval-alert.png",
            "15-background-completion-alert.png",
            "16-notification-settings-light.png",
            "17-file-citations-dark.png",
            "18-archived-restore-guard.png",
            "19-update-settings-dark.png",
            "20-update-installing-dark.png",
            "21-approval-long-command-scroll-top.png",
            "22-approval-long-command-scroll-bottom.png",
            "23-mcp-capability-light.png",
            "24-skills-capability-light.png",
            "25-plugins-capability-light.png",
            "26-features-hooks-light.png",
            "27-search-grouped-results.png",
            "28-markdown-mermaid-math.png",
            "29-image-lightbox.png",
            "30-export-menu.png",
            "31-prompt-templates.png",
            "32-embedded-terminal.png",
            "33-new-year-greeting.png",
          ],
          viewport: "1520x960",
          note: "Renderer smoke test used the typed in-browser test fixture. Backend protocol tests run separately against the installed official Codex CLI.",
        },
        null,
        2,
      ),
    );
  } finally {
    await browser.close();
    await new Promise((resolve) => server.httpServer.close(resolve));
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
