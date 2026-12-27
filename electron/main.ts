import path from "node:path";
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  Notification,
  shell,
} from "electron";
import type {
  CompletionNotificationPayload,
  ConfigWriteInput,
  ConversationExportInput,
  MarketplaceAddInput,
  McpResourceReadInput,
  McpServerConfigInput,
  McpToolCallInput,
  NotificationPreferences,
  PluginInstallInput,
  ProjectImportInput,
  ServerRequestEnvelope,
  SkillEnablementInput,
  TerminalCreateInput,
  ThreadListQuery,
  ThreadStartInput,
  TurnStartInput,
} from "../src/shared/contracts";
import { IPC_CHANNELS } from "../src/shared/contracts";
import { CodexService } from "./codex/codexService";
import { DesktopService } from "./desktop/desktopService";
import { TerminalService } from "./terminal/terminalService";
import { UpdateService } from "./updater/updateService";

const currentDirectory = __dirname;
const codexService = new CodexService();
const desktopService = new DesktopService();
const terminalService = new TerminalService({
  resolveCwd: (targetPath) => desktopService.resolveAuthorizedDirectory(targetPath),
});

let mainWindow: BrowserWindow | null = null;
let allowWindowClose = false;
let shutdownInProgress = false;
const pendingAttentionKeys = new Set<string>();
const attentionNotifications = new Map<string, Notification>();
let notificationPreferences: NotificationPreferences = {
  approval: true,
  completion: true,
};

app.setAppUserModelId("com.codexdesktop.app");
const updateService = new UpdateService();

function attentionKey(requestId: string | number): string {
  return `${typeof requestId}:${String(requestId)}`;
}

function isAttentionRequest(method: string): boolean {
  return (
    method.includes("requestApproval") ||
    method === "execCommandApproval" ||
    method === "applyPatchApproval" ||
    method === "item/tool/requestUserInput" ||
    method === "mcpServer/elicitation/request"
  );
}

function requestAttentionSummary(event: ServerRequestEnvelope): string {
  const params = event.params;
  const command =
    typeof params.command === "string"
      ? params.command
      : Array.isArray(params.command)
        ? params.command.map(String).join(" ")
        : "";
  const raw =
    event.method.includes("commandExecution") ||
    event.method === "execCommandApproval"
      ? `请求执行命令：${command || "终端命令"}`
      : event.method.includes("fileChange") || event.method === "applyPatchApproval"
        ? "请求应用文件修改，请检查 Diff 后决定。"
        : event.method === "item/permissions/requestApproval"
          ? "请求临时扩展沙箱权限。"
          : event.method === "item/tool/requestUserInput"
            ? "需要你回答问题后才能继续执行。"
            : event.method === "mcpServer/elicitation/request"
              ? "MCP Server 正在请求你的输入。"
              : "有新的官方审批请求等待处理。";
  return raw.length > 180 ? `${raw.slice(0, 177)}…` : raw;
}

function requestThreadId(params: Record<string, unknown>): string | null {
  if (typeof params.threadId === "string") {
    return params.threadId;
  }
  return typeof params.conversationId === "string" ? params.conversationId : null;
}

function stopTaskbarAttention(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.flashFrame(false);
  }
}

function focusThreadFromAttention(threadId: string | null): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.show();
    mainWindow.focus();
  }
  stopTaskbarAttention();
  if (threadId) {
    sendToRenderer(IPC_CHANNELS.focusThreadRequest, threadId);
  }
}

function isWindowInactive(): boolean {
  return Boolean(
    mainWindow &&
      !mainWindow.isDestroyed() &&
      (!mainWindow.isFocused() || mainWindow.isMinimized()),
  );
}

function setNotificationPreferences(preferences: NotificationPreferences): void {
  if (typeof preferences?.approval === "boolean") {
    notificationPreferences.approval = preferences.approval;
  }
  if (typeof preferences?.completion === "boolean") {
    notificationPreferences.completion = preferences.completion;
  }
}

function showCompletionNotification(payload: CompletionNotificationPayload): void {
  if (
    !notificationPreferences.completion ||
    !payload?.threadId ||
    !Notification.isSupported() ||
    !isWindowInactive()
  ) {
    return;
  }
  const completed = payload.status === "completed";
  const title = completed
    ? "Codex 对话已完成"
    : payload.status === "interrupted"
      ? "Codex 对话已中断"
      : "Codex 对话执行失败";
  const body = completed
    ? `《${payload.title || payload.threadId.slice(0, 8)}》已完成，点击查看结果。`
    : `《${payload.title || payload.threadId.slice(0, 8)}》已结束，点击查看详情。`;
  const notification = new Notification({
    title,
    body,
    silent: false,
  });
  notification.on("click", () => {
    focusThreadFromAttention(payload.threadId);
    notification.close();
  });
  notification.show();
}

function closeAttentionNotification(key: string): void {
  const notification = attentionNotifications.get(key);
  if (notification) {
    attentionNotifications.delete(key);
    notification.close();
  }
}

function clearApprovalAttention(requestId?: string | number): void {
  if (requestId !== undefined) {
    const key = attentionKey(requestId);
    pendingAttentionKeys.delete(key);
    closeAttentionNotification(key);
  } else {
    for (const key of [...attentionNotifications.keys()]) {
      closeAttentionNotification(key);
    }
    pendingAttentionKeys.clear();
  }
  if (pendingAttentionKeys.size === 0) {
    stopTaskbarAttention();
  }
}

function registerApprovalAttention(event: ServerRequestEnvelope): void {
  if (!isAttentionRequest(event.method)) {
    return;
  }
  const key = attentionKey(event.id);
  pendingAttentionKeys.add(key);
  closeAttentionNotification(key);
  const threadId = requestThreadId(event.params);
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isFocused()) {
    mainWindow.flashFrame(true);
  }
  if (
    !notificationPreferences.approval ||
    !Notification.isSupported() ||
    !isWindowInactive()
  ) {
    return;
  }
  const notification = new Notification({
    title:
      event.method === "item/tool/requestUserInput"
        ? "Codex 正在等待你的输入"
        : "Codex 正在等待审批",
    body: requestAttentionSummary(event),
    silent: false,
  });
  notification.on("click", () => {
    focusThreadFromAttention(threadId);
    closeAttentionNotification(key);
  });
  notification.on("close", () => {
    if (attentionNotifications.get(key) === notification) {
      attentionNotifications.delete(key);
    }
  });
  attentionNotifications.set(key, notification);
  notification.show();
}

function sendToRenderer(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.bootstrap, async () => {
    const data = await codexService.bootstrap();
    desktopService.registerProjects(data.projects);
    return data;
  });

  ipcMain.handle(IPC_CHANNELS.reconnect, () => codexService.reconnect());
  ipcMain.handle(IPC_CHANNELS.getRuntimeStatus, () => codexService.status);

  ipcMain.handle(IPC_CHANNELS.listThreads, (_event, query?: ThreadListQuery) =>
    codexService.listThreads(query),
  );
  ipcMain.handle(
    IPC_CHANNELS.searchThreads,
    (_event, searchTerm: string, archived?: boolean) =>
      codexService.searchThreads(searchTerm, archived),
  );
  ipcMain.handle(IPC_CHANNELS.readThread, (_event, threadId: string) =>
    codexService.readThread(threadId),
  );
  ipcMain.handle(IPC_CHANNELS.startThread, (_event, input: ThreadStartInput) =>
    codexService.startThread(input),
  );
  ipcMain.handle(IPC_CHANNELS.resumeThread, (_event, threadId: string) =>
    codexService.resumeThread(threadId),
  );
  ipcMain.handle(IPC_CHANNELS.sendTurn, (_event, input: TurnStartInput) =>
    codexService.sendTurn(input),
  );
  ipcMain.handle(
    IPC_CHANNELS.interruptTurn,
    (_event, threadId: string, turnId: string) =>
      codexService.interruptTurn(threadId, turnId),
  );
  ipcMain.handle(
    IPC_CHANNELS.steerTurn,
    (_event, threadId: string, turnId: string, text: string) =>
      codexService.steerTurn(threadId, turnId, text),
  );
  ipcMain.handle(
    IPC_CHANNELS.renameThread,
    (_event, threadId: string, name: string) =>
      codexService.renameThread(threadId, name),
  );
  ipcMain.handle(IPC_CHANNELS.archiveThread, (_event, threadId: string) =>
    codexService.archiveThread(threadId),
  );
  ipcMain.handle(IPC_CHANNELS.unarchiveThread, (_event, threadId: string) =>
    codexService.unarchiveThread(threadId),
  );
  ipcMain.handle(IPC_CHANNELS.deleteThread, (_event, threadId: string) =>
    codexService.deleteThread(threadId),
  );
  ipcMain.handle(IPC_CHANNELS.forkThread, (_event, threadId: string) =>
    codexService.forkThread(threadId),
  );
  ipcMain.handle(
    IPC_CHANNELS.updateThreadSettings,
    (
      _event,
      threadId: string,
      input: {
        cwd?: string;
        model?: string;
        effort?: string;
        approvalPolicy?: "untrusted" | "on-request" | "never";
        sandboxPolicy?: TurnStartInput["sandboxPolicy"];
      },
    ) => codexService.updateThreadSettings(threadId, input),
  );
  ipcMain.handle(IPC_CHANNELS.listModels, () => codexService.listModels());
  ipcMain.handle(IPC_CHANNELS.getAccount, () => codexService.getAccount());
  ipcMain.handle(IPC_CHANNELS.startChatGptLogin, () =>
    codexService.startChatGptLogin(),
  );
  ipcMain.handle(IPC_CHANNELS.cancelLogin, (_event, loginId: string) =>
    codexService.cancelLogin(loginId),
  );
  ipcMain.handle(IPC_CHANNELS.logout, () => codexService.logout());
  ipcMain.handle(IPC_CHANNELS.getConfig, (_event, cwd?: string | null) =>
    codexService.getConfig(cwd),
  );
  ipcMain.handle(IPC_CHANNELS.writeConfig, (_event, input: ConfigWriteInput) =>
    codexService.writeConfig(input),
  );
  ipcMain.handle(IPC_CHANNELS.getSettingsSnapshot, (_event, cwd?: string | null) =>
    codexService.getSettingsSnapshot(cwd),
  );
  ipcMain.handle(IPC_CHANNELS.listMcpConfigs, () =>
    codexService.listMcpConfigs(),
  );
  ipcMain.handle(
    IPC_CHANNELS.saveMcpServer,
    (_event, input: McpServerConfigInput) => codexService.saveMcpServer(input),
  );
  ipcMain.handle(IPC_CHANNELS.deleteMcpServer, (_event, name: string) =>
    codexService.deleteMcpServer(name),
  );
  ipcMain.handle(IPC_CHANNELS.reloadMcpServers, () =>
    codexService.reloadMcpServers(),
  );
  ipcMain.handle(IPC_CHANNELS.startMcpOauthLogin, (_event, name: string) =>
    codexService.startMcpOauthLogin(name),
  );
  ipcMain.handle(IPC_CHANNELS.getMcpServerDetail, (_event, name: string) =>
    codexService.getMcpServerDetail(name),
  );
  ipcMain.handle(
    IPC_CHANNELS.callMcpTool,
    (_event, input: McpToolCallInput) => codexService.callMcpTool(input),
  );
  ipcMain.handle(
    IPC_CHANNELS.readMcpResource,
    (_event, input: McpResourceReadInput) =>
      codexService.readMcpResource(input),
  );
  ipcMain.handle(IPC_CHANNELS.reloadSkills, (_event, cwd?: string | null) =>
    codexService.reloadSkills(cwd),
  );
  ipcMain.handle(
    IPC_CHANNELS.setSkillEnabled,
    (_event, input: SkillEnablementInput) => codexService.setSkillEnabled(input),
  );
  ipcMain.handle(
    IPC_CHANNELS.setSkillExtraRoots,
    (_event, roots: string[]) => codexService.setSkillExtraRoots(roots),
  );
  ipcMain.handle(
    IPC_CHANNELS.getPluginCatalog,
    (_event, cwd?: string | null, forceRefetch?: boolean) =>
      codexService.getPluginCatalog(cwd, forceRefetch),
  );
  ipcMain.handle(
    IPC_CHANNELS.searchPlugins,
    (
      _event,
      input: { searchTerm: string; cwd?: string | null; limit?: number },
    ) => codexService.searchPlugins(input),
  );
  ipcMain.handle(
    IPC_CHANNELS.readPlugin,
    (
      _event,
      input: {
        pluginName: string;
        marketplacePath?: string | null;
        remoteMarketplaceName?: string | null;
      },
    ) => codexService.readPlugin(input),
  );
  ipcMain.handle(
    IPC_CHANNELS.installPlugin,
    (_event, input: PluginInstallInput) => codexService.installPlugin(input),
  );
  ipcMain.handle(IPC_CHANNELS.uninstallPlugin, (_event, pluginId: string) =>
    codexService.uninstallPlugin(pluginId),
  );
  ipcMain.handle(IPC_CHANNELS.reconcilePlugins, (_event, reason?: string | null) =>
    codexService.reconcilePlugins(reason),
  );
  ipcMain.handle(
    IPC_CHANNELS.addMarketplace,
    (_event, input: MarketplaceAddInput) =>
      codexService.addMarketplace(input),
  );
  ipcMain.handle(IPC_CHANNELS.removeMarketplace, (_event, name: string) =>
    codexService.removeMarketplace(name),
  );
  ipcMain.handle(IPC_CHANNELS.upgradeMarketplace, (_event, name?: string | null) =>
    codexService.upgradeMarketplace(name),
  );
  ipcMain.handle(
    IPC_CHANNELS.setExperimentalFeatures,
    (_event, enablement: Record<string, boolean>) =>
      codexService.setExperimentalFeatures(enablement),
  );
  ipcMain.handle(IPC_CHANNELS.getDiagnostics, () => codexService.getDiagnostics());
  ipcMain.handle(
    IPC_CHANNELS.respondServerRequest,
    (_event, requestId: string | number, response: unknown) => {
      codexService.respondServerRequest(requestId, response as never);
      clearApprovalAttention(requestId);
    },
  );
  ipcMain.handle(IPC_CHANNELS.listProjects, async () => {
    const projects = await codexService.listProjects();
    desktopService.registerProjects(projects);
    return projects;
  });

  ipcMain.handle(IPC_CHANNELS.pickFolder, async () => {
    const selected = await desktopService.pickFolder();
    if (selected) {
      desktopService.registerRoot(selected);
    }
    return selected;
  });
  ipcMain.handle(IPC_CHANNELS.pickImages, () => desktopService.pickImages());
  ipcMain.handle(IPC_CHANNELS.pickBackgroundImage, () =>
    desktopService.pickBackgroundImage(),
  );
  ipcMain.handle(
    IPC_CHANNELS.importProject,
    async (_event, input: ProjectImportInput) => {
      desktopService.registerRoot(input.root);
      const project = await codexService.importProject(input);
      desktopService.registerProjects([project]);
      return project;
    },
  );
  ipcMain.handle(
    IPC_CHANNELS.updateProject,
    async (_event, projectId: string, name: string) => {
      const project = await codexService.updateProject(projectId, name);
      desktopService.registerProjects([project]);
      return project;
    },
  );
  ipcMain.handle(IPC_CHANNELS.deleteProject, async (_event, projectId: string) => {
    await codexService.deleteProject(projectId);
  });
  ipcMain.handle(IPC_CHANNELS.readDirectory, (_event, targetPath: string) =>
    desktopService.readDirectory(targetPath),
  );
  ipcMain.handle(IPC_CHANNELS.readFile, (_event, targetPath: string) =>
    desktopService.readFile(targetPath),
  );
  ipcMain.handle(IPC_CHANNELS.getGitStatus, (_event, workspacePath: string) =>
    desktopService.getGitStatus(workspacePath),
  );
  ipcMain.handle(
    IPC_CHANNELS.getGitDiff,
    (_event, workspacePath: string, file?: string | null) =>
      desktopService.getGitDiff(workspacePath, file),
  );
  ipcMain.handle(
    IPC_CHANNELS.openInEditor,
    (_event, targetPath: string, preferredEditor?: string) =>
      desktopService.openInEditor(targetPath, preferredEditor),
  );
  ipcMain.handle(IPC_CHANNELS.openTerminal, (_event, targetPath: string) =>
    desktopService.openTerminal(targetPath),
  );
  ipcMain.handle(
    IPC_CHANNELS.createTerminal,
    (_event, input: TerminalCreateInput) => terminalService.create(input),
  );
  ipcMain.handle(
    IPC_CHANNELS.writeTerminal,
    (_event, id: string, data: string) => terminalService.write(id, data),
  );
  ipcMain.handle(
    IPC_CHANNELS.resizeTerminal,
    (_event, id: string, cols: number, rows: number) =>
      terminalService.resize(id, cols, rows),
  );
  ipcMain.handle(IPC_CHANNELS.disposeTerminal, (_event, id: string) =>
    terminalService.dispose(id),
  );
  ipcMain.handle(IPC_CHANNELS.openFilePath, (_event, targetPath: string) =>
    desktopService.openFilePath(targetPath),
  );
  ipcMain.handle(IPC_CHANNELS.revealPath, (_event, targetPath: string) =>
    desktopService.revealPath(targetPath),
  );
  ipcMain.handle(IPC_CHANNELS.openExternal, (_event, url: string) =>
    desktopService.openExternal(url),
  );
  ipcMain.handle(IPC_CHANNELS.copyText, (_event, text: string) => {
    clipboard.writeText(text);
  });
  ipcMain.handle(
    IPC_CHANNELS.exportConversation,
    (_event, input: ConversationExportInput) =>
      desktopService.exportConversation(input),
  );
  ipcMain.handle(
    IPC_CHANNELS.setNotificationPreferences,
    (_event, preferences: NotificationPreferences) => {
      setNotificationPreferences(preferences);
    },
  );
  ipcMain.handle(
    IPC_CHANNELS.showCompletionNotification,
    (_event, payload: CompletionNotificationPayload) => {
      showCompletionNotification(payload);
    },
  );
  ipcMain.handle(IPC_CHANNELS.getUpdateState, () => updateService.state);
  ipcMain.handle(IPC_CHANNELS.checkForUpdates, () =>
    updateService.checkForUpdates(),
  );
  ipcMain.handle(IPC_CHANNELS.downloadUpdate, () =>
    updateService.downloadUpdate(),
  );
  ipcMain.handle(IPC_CHANNELS.installUpdate, async () => {
    if (updateService.state.phase !== "downloaded") {
      return {
        started: false,
        message: "更新尚未下载完成，请稍候。",
      };
    }
    if (shutdownInProgress) {
      return {
        started: false,
        message: "应用正在退出，无法重复安装更新。",
      };
    }

    if (codexService.hasActiveTurns || pendingAttentionKeys.size > 0) {
      const activeTurns = codexService.recentlyInterruptedTurns.length;
      const waitingRequests = pendingAttentionKeys.size;
      const dialogOptions: Electron.MessageBoxOptions = {
        type: "warning",
        title: "安装更新前需要重启",
        message: "当前仍有 Codex 任务或待处理请求。",
        detail: `检测到 ${activeTurns} 个运行中的回合、${waitingRequests} 项待处理请求。继续安装更新会中断这些任务并关闭 Codex App Server。`,
        buttons: ["返回工作台", "停止任务并安装更新"],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      };
      const dialogResult = mainWindow
        ? await dialog.showMessageBox(mainWindow, dialogOptions)
        : await dialog.showMessageBox(dialogOptions);
      if (dialogResult.response !== 1) {
        return {
          started: false,
          message: "已取消更新，当前任务会继续运行。",
        };
      }
      await codexService.interruptActiveTurns();
      clearApprovalAttention();
    }

    shutdownInProgress = true;
    allowWindowClose = true;
    try {
      await codexService.stop();
    } catch (error) {
      shutdownInProgress = false;
      allowWindowClose = false;
      return {
        started: false,
        message: `无法停止 Codex App Server：${
          error instanceof Error ? error.message : String(error)
        }`,
      };
    }
    return updateService.installDownloadedUpdate();
  });
}

function bindServiceEvents(): void {
  codexService.on("runtime", (status) => {
    sendToRenderer(IPC_CHANNELS.runtimeStatus, status);
    if (status.state !== "ready") {
      clearApprovalAttention();
    }
  });
  codexService.on("notification", (event) => {
    sendToRenderer(IPC_CHANNELS.notification, event);
  });
  codexService.on("serverRequest", (event) => {
    sendToRenderer(IPC_CHANNELS.serverRequest, event);
    registerApprovalAttention(event);
  });
  codexService.on("serverRequestResolved", (event) => {
    sendToRenderer(IPC_CHANNELS.serverRequestResolved, event);
    clearApprovalAttention(event.id);
  });
  codexService.on("log", (entry) => {
    sendToRenderer(IPC_CHANNELS.log, entry);
  });
  updateService.on("state", (state) => {
    sendToRenderer(IPC_CHANNELS.updateState, state);
  });
  terminalService.on("data", (event) => {
    sendToRenderer(IPC_CHANNELS.terminalData, event);
  });
  terminalService.on("exit", (event) => {
    sendToRenderer(IPC_CHANNELS.terminalExit, event);
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1520,
    height: 960,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    backgroundColor: "#0d1016",
    autoHideMenuBar: true,
    title: "Codex CLI Desktop",
    webPreferences: {
      preload: path.join(currentDirectory, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.on("focus", stopTaskbarAttention);
  mainWindow.on("blur", () => {
    if (
      pendingAttentionKeys.size > 0 &&
      mainWindow &&
      !mainWindow.isDestroyed()
    ) {
      mainWindow.flashFrame(true);
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    const developmentUrl = process.env.VITE_DEV_SERVER_URL;
    const allowedDevelopmentOrigin = developmentUrl ? new URL(developmentUrl).origin : null;
    const target = new URL(url);
    if (
      (allowedDevelopmentOrigin && target.origin === allowedDevelopmentOrigin) ||
      target.protocol === "file:"
    ) {
      return;
    }
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
  });

  mainWindow.on("close", (event) => {
    if (allowWindowClose) {
      return;
    }
    if (!codexService.hasActiveTurns) {
      allowWindowClose = true;
      void codexService.stop();
      return;
    }

    event.preventDefault();
    if (shutdownInProgress) {
      return;
    }
    shutdownInProgress = true;
    const dialogOptions: Electron.MessageBoxOptions = {
        type: "warning",
        title: "仍有任务正在运行",
        message: "Codex 当前仍在执行任务。",
        detail: "停止并退出会向所有运行中的回合发送中断请求，再关闭 App Server。",
        buttons: ["返回工作台", "停止任务并退出"],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      };
    const dialogPromise = mainWindow
      ? dialog.showMessageBox(mainWindow, dialogOptions)
      : dialog.showMessageBox(dialogOptions);
    void dialogPromise
      .then(async ({ response }) => {
        shutdownInProgress = false;
        if (response !== 1) {
          return;
        }
        await codexService.interruptActiveTurns();
        await codexService.stop();
        allowWindowClose = true;
        mainWindow?.destroy();
        app.quit();
      });
  });

  mainWindow.on("closed", () => {
    clearApprovalAttention();
    terminalService.disposeAll();
    mainWindow = null;
  });

  const developmentUrl = process.env.VITE_DEV_SERVER_URL;
  if (developmentUrl) {
    void mainWindow.loadURL(developmentUrl);
  } else {
    void mainWindow.loadFile(path.join(currentDirectory, "..", "dist", "index.html"));
  }
}

const singleInstanceLock = app.requestSingleInstanceLock();
if (!singleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    registerIpcHandlers();
    bindServiceEvents();
    void codexService.connect().catch(() => {
      // Runtime status is sent to the renderer. The user can retry from the UI.
    });
    createWindow();
    updateService.startPeriodicChecks();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on("before-quit", () => {
    allowWindowClose = true;
    updateService.stopPeriodicChecks();
    clearApprovalAttention();
    terminalService.disposeAll();
    void codexService.stop();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}
