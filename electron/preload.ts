import { contextBridge, ipcRenderer } from "electron";
import {
  IPC_CHANNELS,
  type CodexDesktopApi,
  type CodexLogEntry,
  type NotificationEnvelope,
  type ResolvedServerRequest,
  type RuntimeStatus,
  type ServerRequestEnvelope,
} from "../src/shared/contracts";

function subscribe<T>(channel: string, listener: (value: T) => void): () => void {
  const wrapped = (_event: Electron.IpcRendererEvent, value: T) => listener(value);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

const api: CodexDesktopApi = {
  bootstrap: () => ipcRenderer.invoke(IPC_CHANNELS.bootstrap),
  reconnect: () => ipcRenderer.invoke(IPC_CHANNELS.reconnect),
  getRuntimeStatus: () => ipcRenderer.invoke(IPC_CHANNELS.getRuntimeStatus),
  listThreads: (query) => ipcRenderer.invoke(IPC_CHANNELS.listThreads, query),
  searchThreads: (searchTerm, archived) =>
    ipcRenderer.invoke(IPC_CHANNELS.searchThreads, searchTerm, archived),
  readThread: (threadId) => ipcRenderer.invoke(IPC_CHANNELS.readThread, threadId),
  startThread: (input) => ipcRenderer.invoke(IPC_CHANNELS.startThread, input),
  resumeThread: (threadId) => ipcRenderer.invoke(IPC_CHANNELS.resumeThread, threadId),
  sendTurn: (input) => ipcRenderer.invoke(IPC_CHANNELS.sendTurn, input),
  interruptTurn: (threadId, turnId) =>
    ipcRenderer.invoke(IPC_CHANNELS.interruptTurn, threadId, turnId),
  steerTurn: (threadId, turnId, text) =>
    ipcRenderer.invoke(IPC_CHANNELS.steerTurn, threadId, turnId, text),
  renameThread: (threadId, name) =>
    ipcRenderer.invoke(IPC_CHANNELS.renameThread, threadId, name),
  archiveThread: (threadId) =>
    ipcRenderer.invoke(IPC_CHANNELS.archiveThread, threadId),
  unarchiveThread: (threadId) =>
    ipcRenderer.invoke(IPC_CHANNELS.unarchiveThread, threadId),
  deleteThread: (threadId) =>
    ipcRenderer.invoke(IPC_CHANNELS.deleteThread, threadId),
  forkThread: (threadId) => ipcRenderer.invoke(IPC_CHANNELS.forkThread, threadId),
  updateThreadSettings: (threadId, input) =>
    ipcRenderer.invoke(IPC_CHANNELS.updateThreadSettings, threadId, input),
  listModels: () => ipcRenderer.invoke(IPC_CHANNELS.listModels),
  getAccount: () => ipcRenderer.invoke(IPC_CHANNELS.getAccount),
  startChatGptLogin: () => ipcRenderer.invoke(IPC_CHANNELS.startChatGptLogin),
  cancelLogin: (loginId) => ipcRenderer.invoke(IPC_CHANNELS.cancelLogin, loginId),
  logout: () => ipcRenderer.invoke(IPC_CHANNELS.logout),
  getConfig: (cwd) => ipcRenderer.invoke(IPC_CHANNELS.getConfig, cwd),
  writeConfig: (input) => ipcRenderer.invoke(IPC_CHANNELS.writeConfig, input),
  getSettingsSnapshot: (cwd) =>
    ipcRenderer.invoke(IPC_CHANNELS.getSettingsSnapshot, cwd),
  listMcpConfigs: () => ipcRenderer.invoke(IPC_CHANNELS.listMcpConfigs),
  saveMcpServer: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.saveMcpServer, input),
  deleteMcpServer: (name) =>
    ipcRenderer.invoke(IPC_CHANNELS.deleteMcpServer, name),
  reloadMcpServers: () => ipcRenderer.invoke(IPC_CHANNELS.reloadMcpServers),
  startMcpOauthLogin: (name) =>
    ipcRenderer.invoke(IPC_CHANNELS.startMcpOauthLogin, name),
  getMcpServerDetail: (name) =>
    ipcRenderer.invoke(IPC_CHANNELS.getMcpServerDetail, name),
  callMcpTool: (input) => ipcRenderer.invoke(IPC_CHANNELS.callMcpTool, input),
  readMcpResource: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.readMcpResource, input),
  reloadSkills: (cwd) => ipcRenderer.invoke(IPC_CHANNELS.reloadSkills, cwd),
  setSkillEnabled: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.setSkillEnabled, input),
  setSkillExtraRoots: (roots) =>
    ipcRenderer.invoke(IPC_CHANNELS.setSkillExtraRoots, roots),
  getPluginCatalog: (cwd, forceRefetch) =>
    ipcRenderer.invoke(IPC_CHANNELS.getPluginCatalog, cwd, forceRefetch),
  searchPlugins: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.searchPlugins, input),
  readPlugin: (input) => ipcRenderer.invoke(IPC_CHANNELS.readPlugin, input),
  installPlugin: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.installPlugin, input),
  uninstallPlugin: (pluginId) =>
    ipcRenderer.invoke(IPC_CHANNELS.uninstallPlugin, pluginId),
  reconcilePlugins: (reason) =>
    ipcRenderer.invoke(IPC_CHANNELS.reconcilePlugins, reason),
  addMarketplace: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.addMarketplace, input),
  removeMarketplace: (name) =>
    ipcRenderer.invoke(IPC_CHANNELS.removeMarketplace, name),
  upgradeMarketplace: (name) =>
    ipcRenderer.invoke(IPC_CHANNELS.upgradeMarketplace, name),
  setExperimentalFeatures: (enablement) =>
    ipcRenderer.invoke(IPC_CHANNELS.setExperimentalFeatures, enablement),
  getDiagnostics: () => ipcRenderer.invoke(IPC_CHANNELS.getDiagnostics),
  respondServerRequest: (requestId, response) =>
    ipcRenderer.invoke(IPC_CHANNELS.respondServerRequest, requestId, response),
  pickFolder: () => ipcRenderer.invoke(IPC_CHANNELS.pickFolder),
  pickImages: () => ipcRenderer.invoke(IPC_CHANNELS.pickImages),
  pickBackgroundImage: () => ipcRenderer.invoke(IPC_CHANNELS.pickBackgroundImage),
  importProject: (input) => ipcRenderer.invoke(IPC_CHANNELS.importProject, input),
  updateProject: (projectId, name) =>
    ipcRenderer.invoke(IPC_CHANNELS.updateProject, projectId, name),
  deleteProject: (projectId) =>
    ipcRenderer.invoke(IPC_CHANNELS.deleteProject, projectId),
  listProjects: () => ipcRenderer.invoke(IPC_CHANNELS.listProjects),
  readDirectory: (path) => ipcRenderer.invoke(IPC_CHANNELS.readDirectory, path),
  readFile: (path) => ipcRenderer.invoke(IPC_CHANNELS.readFile, path),
  getGitStatus: (path) => ipcRenderer.invoke(IPC_CHANNELS.getGitStatus, path),
  getGitDiff: (path, file) =>
    ipcRenderer.invoke(IPC_CHANNELS.getGitDiff, path, file),
  openInEditor: (path, preferredEditor) =>
    ipcRenderer.invoke(IPC_CHANNELS.openInEditor, path, preferredEditor),
  openTerminal: (path) =>
    ipcRenderer.invoke(IPC_CHANNELS.openTerminal, path),
  createTerminal: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.createTerminal, input),
  writeTerminal: (id, data) =>
    ipcRenderer.invoke(IPC_CHANNELS.writeTerminal, id, data),
  resizeTerminal: (id, cols, rows) =>
    ipcRenderer.invoke(IPC_CHANNELS.resizeTerminal, id, cols, rows),
  disposeTerminal: (id) =>
    ipcRenderer.invoke(IPC_CHANNELS.disposeTerminal, id),
  openFilePath: (path) => ipcRenderer.invoke(IPC_CHANNELS.openFilePath, path),
  revealPath: (path) => ipcRenderer.invoke(IPC_CHANNELS.revealPath, path),
  openExternal: (url) => ipcRenderer.invoke(IPC_CHANNELS.openExternal, url),
  copyText: (text) => ipcRenderer.invoke(IPC_CHANNELS.copyText, text),
  exportConversation: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.exportConversation, input),
  onRuntimeStatus: (listener: (status: RuntimeStatus) => void) =>
    subscribe(IPC_CHANNELS.runtimeStatus, listener),
  onNotification: (listener: (event: NotificationEnvelope) => void) =>
    subscribe(IPC_CHANNELS.notification, listener),
  onServerRequest: (listener: (request: ServerRequestEnvelope) => void) =>
    subscribe(IPC_CHANNELS.serverRequest, listener),
  onServerRequestResolved: (listener: (event: ResolvedServerRequest) => void) =>
    subscribe(IPC_CHANNELS.serverRequestResolved, listener),
  onLog: (listener: (entry: CodexLogEntry) => void) =>
    subscribe(IPC_CHANNELS.log, listener),
  onFocusThreadRequest: (listener: (threadId: string) => void) =>
    subscribe(IPC_CHANNELS.focusThreadRequest, listener),
  setNotificationPreferences: (preferences) =>
    ipcRenderer.invoke(IPC_CHANNELS.setNotificationPreferences, preferences),
  showCompletionNotification: (payload) =>
    ipcRenderer.invoke(IPC_CHANNELS.showCompletionNotification, payload),
  getUpdateState: () => ipcRenderer.invoke(IPC_CHANNELS.getUpdateState),
  checkForUpdates: () => ipcRenderer.invoke(IPC_CHANNELS.checkForUpdates),
  downloadUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.downloadUpdate),
  installUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.installUpdate),
  onUpdateState: (listener) =>
    subscribe(IPC_CHANNELS.updateState, listener),
  onTerminalData: (listener) =>
    subscribe(IPC_CHANNELS.terminalData, listener),
  onTerminalExit: (listener) =>
    subscribe(IPC_CHANNELS.terminalExit, listener),
};

contextBridge.exposeInMainWorld("codexDesktop", api);
