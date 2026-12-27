export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

export type ConnectionState =
  | "starting"
  | "ready"
  | "reconnecting"
  | "error"
  | "stopped";

export interface RuntimeStatus {
  state: ConnectionState;
  binaryPath: string | null;
  cliVersion: string | null;
  codexHome: string | null;
  serverUserAgent: string | null;
  reconnectAttempt: number;
  lastConnectedAt: number | null;
  error: string | null;
}

export interface CodexLogEntry {
  id: number;
  timestamp: number;
  level: "info" | "warn" | "error";
  source: "electron" | "codex-stdout" | "codex-stderr" | "rpc";
  message: string;
}

export interface NotificationEnvelope {
  sequence: number;
  receivedAt: number;
  connectionGeneration: number;
  method: string;
  params: Record<string, unknown>;
}

export interface ServerRequestEnvelope {
  id: string | number;
  method:
    | "item/commandExecution/requestApproval"
    | "item/fileChange/requestApproval"
    | "item/permissions/requestApproval"
    | "item/tool/requestUserInput"
    | "mcpServer/elicitation/request"
    | "applyPatchApproval"
    | "execCommandApproval"
    | string;
  params: Record<string, unknown>;
  receivedAt: number;
}

export interface ResolvedServerRequest {
  id: string | number;
  threadId: string;
}

export interface ModelOption {
  id: string;
  model: string;
  displayName: string;
  description: string;
  hidden: boolean;
  isDefault: boolean;
  defaultReasoningEffort: string;
  supportedReasoningEfforts: Array<{
    reasoningEffort: string;
    description: string;
  }>;
  inputModalities: string[];
}

export type AccountInfo =
  | { type: "apiKey" }
  | {
      type: "chatgpt";
      email: string | null;
      planType: string;
      workspaceName: string | null;
    }
  | { type: "amazonBedrock"; usesCodexManagedCredentials: boolean }
  | { type: "gcp" };

export interface AccountSnapshot {
  account: AccountInfo | null;
  userId: string | null;
  requiresOpenaiAuth: boolean;
}

export interface LoginStartResult {
  loginId: string;
  authUrl: string;
}

export interface NotificationPreferences {
  approval: boolean;
  completion: boolean;
}

export type UpdatePhase =
  | "idle"
  | "disabled"
  | "checking"
  | "available"
  | "not-available"
  | "downloading"
  | "downloaded"
  | "installing"
  | "error";

export interface UpdateState {
  supported: boolean;
  phase: UpdatePhase;
  currentVersion: string;
  latestVersion: string | null;
  releaseName: string | null;
  releaseDate: string | null;
  releaseNotes: string;
  progressPercent: number | null;
  bytesPerSecond: number | null;
  transferred: number | null;
  total: number | null;
  message: string | null;
  checkedAt: number | null;
}

export interface UpdateInstallResult {
  started: boolean;
  message: string;
}

export interface CompletionNotificationPayload {
  threadId: string;
  title: string;
  status: string;
}

export interface ProjectRoot {
  path: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  roots: ProjectRoot[];
  metadata: Record<string, string>;
  createdAt: number;
  updatedAt: number;
  recencyAt: number | null;
}

export interface ThreadStatus {
  type: "notLoaded" | "idle" | "systemError" | "active";
  activeFlags?: string[];
}

export interface UserInput {
  type: "text" | "image" | "localImage" | "audio" | "localAudio" | "skill" | "mention";
  text?: string;
  text_elements?: unknown[];
  url?: string;
  fileId?: string;
  path?: string;
  name?: string;
  detail?: string;
}

export interface ThreadItem {
  type: string;
  id: string;
  [key: string]: unknown;
}

export interface TurnError {
  message?: string;
  additionalDetails?: string | null;
  codexErrorInfo?: unknown;
  [key: string]: unknown;
}

export interface TurnRecord {
  id: string;
  clientTurnId?: string | null;
  rootTurnId?: string | null;
  items: ThreadItem[];
  itemsView?: string;
  status: string;
  error: TurnError | null;
  willRetry?: boolean;
  plan?: Array<{ step: string; status: string }>;
  planExplanation?: string | null;
  startedAt: number | null;
  completedAt: number | null;
  durationMs: number | null;
}

export interface ThreadRecord {
  id: string;
  sessionId?: string;
  forkedFromId?: string | null;
  parentThreadId?: string | null;
  preview: string;
  name: string | null;
  cwd: string;
  projectId: string | null;
  model: string | null;
  modelProvider?: string;
  reasoningEffort: string | null;
  status: ThreadStatus;
  ephemeral?: boolean;
  createdAt: number;
  updatedAt: number;
  recencyAt: number | null;
  cliVersion?: string;
  source?: unknown;
  canAcceptDirectInput?: boolean | null;
  turns: TurnRecord[];
}

export interface ThreadSearchResult {
  thread: ThreadRecord;
  snippet: string;
}

export interface ThreadListResult {
  data: ThreadRecord[];
  nextCursor: string | null;
  backwardsCursor?: string | null;
  readStates?: Record<string, unknown> | null;
}

export interface ThreadSearchResultPage {
  data: ThreadSearchResult[];
  nextCursor: string | null;
}

export interface ActivePermissionProfile {
  id?: string;
  description?: string | null;
  [key: string]: unknown;
}

export interface ThreadStartInput {
  cwd?: string | null;
  projectId?: string | null;
  model?: string | null;
  approvalPolicy?: "untrusted" | "on-request" | "never";
  sandbox?: "read-only" | "workspace-write" | "danger-full-access";
  ephemeral?: boolean;
}

export interface ThreadStartResult {
  thread: ThreadRecord;
  model: string;
  modelProvider: string;
  cwd: string;
  approvalPolicy: string | Record<string, unknown>;
  sandbox: Record<string, unknown>;
  activePermissionProfile: ActivePermissionProfile | null;
  reasoningEffort: string | null;
}

export interface TurnStartInput {
  threadId: string;
  text: string;
  localImages?: string[];
  model?: string | null;
  effort?: string | null;
  approvalPolicy?: "untrusted" | "on-request" | "never";
  sandboxPolicy?:
    | { type: "dangerFullAccess" }
    | { type: "readOnly"; networkAccess: boolean }
    | {
        type: "workspaceWrite";
        writableRoots: string[];
        networkAccess: boolean;
        excludeTmpdirEnvVar: boolean;
        excludeSlashTmp: boolean;
      };
  cwd?: string | null;
}

export interface TurnStartResult {
  turn: TurnRecord;
}

export interface ConfigSnapshot {
  config: Record<string, unknown>;
  origins: Record<string, unknown>;
  layers: Array<{
    name: unknown;
    version: string;
    config: unknown;
    disabledReason: string | null;
  }> | null;
}

export interface PermissionProfile {
  id: string;
  description: string | null;
  allowed: boolean;
}

export interface SkillRecord {
  name: string;
  description: string;
  shortDescription?: string;
  path: string;
  scope: string;
  enabled: boolean;
  pluginId: string | null;
  interface?: unknown;
}

export interface SkillGroup {
  cwd: string;
  skills: SkillRecord[];
  errors: Array<{ path: string; message: string }>;
}

export interface SkillEnablementInput {
  name?: string | null;
  path?: string | null;
  enabled: boolean;
}

export interface McpServerRecord {
  name: string;
  runtimeStatus: string | null;
  pluginId: string | null;
  httpOrigin: string | null;
  serverInfo: Record<string, unknown> | null;
  tools: Record<string, unknown>;
  resources: unknown[];
  resourceTemplates: unknown[];
  authStatus: string;
  toolsError: string | null;
}

export interface McpServerConfigRecord {
  name: string;
  transport: "stdio" | "http" | "unknown";
  command: string | null;
  args: string[];
  cwd: string | null;
  url: string | null;
  envKeys: string[];
  httpHeaderKeys: string[];
  bearerTokenEnvVar: string | null;
  startupTimeoutSec: number | null;
  toolTimeoutSec: number | null;
  enabled: boolean;
  required: boolean;
}

export interface McpServerConfigInput {
  name: string;
  transport: "stdio" | "http";
  command?: string | null;
  args?: string[];
  cwd?: string | null;
  url?: string | null;
  envPatch?: Record<string, string | null>;
  httpHeadersPatch?: Record<string, string | null>;
  bearerTokenEnvVar?: string | null;
  startupTimeoutSec?: number | null;
  toolTimeoutSec?: number | null;
  enabled?: boolean;
  required?: boolean;
}

export interface McpOauthLoginResult {
  authorizationUrl: string;
}

export interface McpToolCallInput {
  threadId: string;
  server: string;
  tool: string;
  arguments?: JsonValue;
}

export interface McpResourceReadInput {
  server: string;
  uri: string;
  threadId?: string | null;
}

export interface PluginRecord {
  id: string;
  name: string;
  version: string | null;
  localVersion: string | null;
  installed: boolean;
  enabled: boolean;
  description?: string | null;
  keywords: string[];
  marketplace: string;
  availability: unknown;
}

export interface PluginSearchRecord extends PluginRecord {
  marketplacePath: string | null;
}

export interface PluginSearchResultPage {
  data: PluginSearchRecord[];
  nextCursor: string | null;
}

export interface PluginDetailRecord {
  summary: PluginRecord;
  marketplacePath: string | null;
  description: string | null;
  skills: string[];
  mcpServers: string[];
  apps: string[];
  hooks: string[];
  scheduledTasks: number | null;
}

export interface PluginInstallInput {
  pluginName: string;
  marketplacePath?: string | null;
  remoteMarketplaceName?: string | null;
}

export interface PluginInstallResult {
  appsNeedingAuth: Array<{
    id: string;
    name: string;
    description: string | null;
    installUrl: string | null;
  }>;
  authPolicy: string | null;
}

export interface MarketplaceRecord {
  name: string;
  path: string | null;
  pluginCount: number;
}

export interface MarketplaceAddInput {
  source: string;
  refName?: string | null;
  sparsePaths?: string[] | null;
}

export interface MarketplaceAddResult {
  marketplaceName: string;
  alreadyAdded: boolean;
  installedRoot: string;
}

export interface PluginCatalogSnapshot {
  plugins: PluginRecord[];
  marketplaces: MarketplaceRecord[];
  errors: Array<{ marketplace: string; message: string }>;
}

export interface FeatureRecord {
  name: string;
  stage: string;
  displayName: string | null;
  description: string | null;
  enabled: boolean;
  defaultEnabled: boolean;
}

export interface HookRecord {
  key: string;
  eventName: string;
  handlerType: string;
  command: string | null;
  server: string | null;
  tool: string | null;
  enabled: boolean;
  trustStatus: string;
  source: string;
  sourcePath: string;
  pluginId: string | null;
  isManaged: boolean;
  timeoutSec: number;
}

export interface HookGroup {
  cwd: string;
  hooks: HookRecord[];
  errors: Array<{ path: string; message: string }>;
  warnings: string[];
}

export interface SettingsSnapshot {
  config: ConfigSnapshot;
  account: AccountSnapshot;
  permissionProfiles: PermissionProfile[];
  skills: SkillGroup[];
  mcpServers: McpServerRecord[];
  plugins: PluginRecord[];
  features: FeatureRecord[];
  hooks: HookGroup[];
  warnings: string[];
}

export interface DiagnosticsSnapshot {
  runtime: RuntimeStatus;
  server: Record<string, unknown> | null;
  logs: CodexLogEntry[];
}

export interface BootstrapData {
  runtime: RuntimeStatus;
  models: ModelOption[];
  account: AccountSnapshot;
  projects: ProjectRecord[];
  threads: ThreadListResult;
  config: ConfigSnapshot;
}

export interface FileTreeEntry {
  name: string;
  path: string;
  kind: "directory" | "file" | "symlink";
  size: number | null;
  modifiedAt: number | null;
  children?: FileTreeEntry[];
}

export interface FilePreview {
  path: string;
  name: string;
  size: number;
  binary: boolean;
  truncated: boolean;
  content: string;
  language: string;
}

export interface GitStatusEntry {
  path: string;
  index: string;
  worktree: string;
}

export interface GitStatus {
  isRepository: boolean;
  branch: string | null;
  ahead: number;
  behind: number;
  entries: GitStatusEntry[];
  error: string | null;
}

export interface GitDiff {
  isRepository: boolean;
  staged: string;
  unstaged: string;
  combined: string;
  error: string | null;
}

export interface PickedImage {
  path: string;
  name: string;
  dataUrl: string;
  size: number;
}

export interface ProjectImportInput {
  name: string;
  root: string;
}

export interface ConfigWriteInput {
  keyPath: string;
  value: JsonValue;
  mergeStrategy?: "replace" | "upsert";
}

export type ConversationExportFormat = "markdown" | "html" | "pdf";

export interface ConversationExportInput {
  format: ConversationExportFormat;
  title: string;
  suggestedName: string;
  markdown: string;
  html: string;
}

export interface ConversationExportResult {
  saved: boolean;
  filePath: string | null;
}

export interface TerminalCreateInput {
  cwd: string;
  cols: number;
  rows: number;
}

export interface TerminalSessionInfo {
  id: string;
  cwd: string;
  shell: string;
}

export interface TerminalDataEvent {
  id: string;
  data: string;
}

export interface TerminalExitEvent {
  id: string;
  exitCode: number;
  signal: number | null;
}

export interface ThreadListQuery {
  searchTerm?: string;
  projectId?: string | null;
  cwd?: string | null;
  archived?: boolean;
  limit?: number;
  cursor?: string | null;
}

export interface ThreadResumeResult {
  thread: ThreadRecord;
}

export interface CodexDesktopApi {
  bootstrap(): Promise<BootstrapData>;
  reconnect(): Promise<RuntimeStatus>;
  getRuntimeStatus(): Promise<RuntimeStatus>;
  listThreads(query?: ThreadListQuery): Promise<ThreadListResult>;
  searchThreads(searchTerm: string, archived?: boolean): Promise<ThreadSearchResultPage>;
  readThread(threadId: string): Promise<ThreadRecord>;
  startThread(input: ThreadStartInput): Promise<ThreadStartResult>;
  resumeThread(threadId: string): Promise<ThreadResumeResult>;
  sendTurn(input: TurnStartInput): Promise<TurnStartResult>;
  interruptTurn(threadId: string, turnId: string): Promise<void>;
  steerTurn(threadId: string, turnId: string, text: string): Promise<{ turnId: string }>;
  renameThread(threadId: string, name: string): Promise<void>;
  archiveThread(threadId: string): Promise<void>;
  unarchiveThread(threadId: string): Promise<void>;
  deleteThread(threadId: string): Promise<void>;
  forkThread(threadId: string): Promise<ThreadRecord>;
  updateThreadSettings(
    threadId: string,
    input: {
      cwd?: string;
      model?: string;
      effort?: string;
      approvalPolicy?: "untrusted" | "on-request" | "never";
      sandboxPolicy?:
        | { type: "dangerFullAccess" }
        | { type: "readOnly"; networkAccess: boolean }
        | {
            type: "workspaceWrite";
            writableRoots: string[];
            networkAccess: boolean;
            excludeTmpdirEnvVar: boolean;
            excludeSlashTmp: boolean;
          };
    },
  ): Promise<void>;
  listModels(): Promise<ModelOption[]>;
  getAccount(): Promise<AccountSnapshot>;
  startChatGptLogin(): Promise<LoginStartResult>;
  cancelLogin(loginId: string): Promise<void>;
  logout(): Promise<void>;
  getConfig(cwd?: string | null): Promise<ConfigSnapshot>;
  writeConfig(input: ConfigWriteInput): Promise<Record<string, unknown>>;
  getSettingsSnapshot(cwd?: string | null): Promise<SettingsSnapshot>;
  listMcpConfigs(): Promise<McpServerConfigRecord[]>;
  saveMcpServer(input: McpServerConfigInput): Promise<void>;
  deleteMcpServer(name: string): Promise<void>;
  reloadMcpServers(): Promise<void>;
  startMcpOauthLogin(name: string): Promise<McpOauthLoginResult>;
  getMcpServerDetail(name: string): Promise<McpServerRecord>;
  callMcpTool(input: McpToolCallInput): Promise<JsonValue>;
  readMcpResource(input: McpResourceReadInput): Promise<JsonValue>;
  reloadSkills(cwd?: string | null): Promise<void>;
  setSkillEnabled(input: SkillEnablementInput): Promise<void>;
  setSkillExtraRoots(roots: string[]): Promise<void>;
  getPluginCatalog(cwd?: string | null, forceRefetch?: boolean): Promise<PluginCatalogSnapshot>;
  searchPlugins(input: {
    searchTerm: string;
    cwd?: string | null;
    limit?: number;
  }): Promise<PluginSearchResultPage>;
  readPlugin(input: {
    pluginName: string;
    marketplacePath?: string | null;
    remoteMarketplaceName?: string | null;
  }): Promise<PluginDetailRecord>;
  installPlugin(input: PluginInstallInput): Promise<PluginInstallResult>;
  uninstallPlugin(pluginId: string): Promise<void>;
  reconcilePlugins(reason?: string | null): Promise<void>;
  addMarketplace(input: MarketplaceAddInput): Promise<MarketplaceAddResult>;
  removeMarketplace(name: string): Promise<void>;
  upgradeMarketplace(name?: string | null): Promise<void>;
  setExperimentalFeatures(enablement: Record<string, boolean>): Promise<void>;
  getDiagnostics(): Promise<DiagnosticsSnapshot>;
  respondServerRequest(requestId: string | number, response: JsonValue): Promise<void>;
  pickFolder(): Promise<string | null>;
  pickImages(): Promise<PickedImage[]>;
  pickBackgroundImage(): Promise<PickedImage | null>;
  importProject(input: ProjectImportInput): Promise<ProjectRecord>;
  updateProject(projectId: string, name: string): Promise<ProjectRecord>;
  deleteProject(projectId: string): Promise<void>;
  listProjects(): Promise<ProjectRecord[]>;
  readDirectory(path: string): Promise<FileTreeEntry[]>;
  readFile(path: string): Promise<FilePreview>;
  getGitStatus(path: string): Promise<GitStatus>;
  getGitDiff(path: string, file?: string | null): Promise<GitDiff>;
  openInEditor(path: string, preferredEditor?: string): Promise<boolean>;
  openTerminal(path: string): Promise<boolean>;
  createTerminal(input: TerminalCreateInput): Promise<TerminalSessionInfo>;
  writeTerminal(id: string, data: string): Promise<void>;
  resizeTerminal(id: string, cols: number, rows: number): Promise<void>;
  disposeTerminal(id: string): Promise<void>;
  openFilePath(path: string): Promise<void>;
  revealPath(path: string): Promise<void>;
  openExternal(url: string): Promise<void>;
  copyText(text: string): Promise<void>;
  exportConversation(input: ConversationExportInput): Promise<ConversationExportResult>;
  onRuntimeStatus(listener: (status: RuntimeStatus) => void): () => void;
  onNotification(listener: (event: NotificationEnvelope) => void): () => void;
  onServerRequest(listener: (request: ServerRequestEnvelope) => void): () => void;
  onServerRequestResolved(listener: (event: ResolvedServerRequest) => void): () => void;
  onLog(listener: (entry: CodexLogEntry) => void): () => void;
  onFocusThreadRequest(listener: (threadId: string) => void): () => void;
  setNotificationPreferences(preferences: NotificationPreferences): Promise<void>;
  showCompletionNotification(payload: CompletionNotificationPayload): Promise<void>;
  getUpdateState(): Promise<UpdateState>;
  checkForUpdates(): Promise<UpdateState>;
  downloadUpdate(): Promise<UpdateState>;
  installUpdate(): Promise<UpdateInstallResult>;
  onUpdateState(listener: (state: UpdateState) => void): () => void;
  onTerminalData(listener: (event: TerminalDataEvent) => void): () => void;
  onTerminalExit(listener: (event: TerminalExitEvent) => void): () => void;
}

export const IPC_CHANNELS = {
  bootstrap: "codex:bootstrap",
  reconnect: "codex:reconnect",
  getRuntimeStatus: "codex:getRuntimeStatus",
  listThreads: "codex:listThreads",
  searchThreads: "codex:searchThreads",
  readThread: "codex:readThread",
  startThread: "codex:startThread",
  resumeThread: "codex:resumeThread",
  sendTurn: "codex:sendTurn",
  interruptTurn: "codex:interruptTurn",
  steerTurn: "codex:steerTurn",
  renameThread: "codex:renameThread",
  archiveThread: "codex:archiveThread",
  unarchiveThread: "codex:unarchiveThread",
  deleteThread: "codex:deleteThread",
  forkThread: "codex:forkThread",
  updateThreadSettings: "codex:updateThreadSettings",
  listModels: "codex:listModels",
  getAccount: "codex:getAccount",
  startChatGptLogin: "codex:startChatGptLogin",
  cancelLogin: "codex:cancelLogin",
  logout: "codex:logout",
  getConfig: "codex:getConfig",
  writeConfig: "codex:writeConfig",
  getSettingsSnapshot: "codex:getSettingsSnapshot",
  listMcpConfigs: "codex:listMcpConfigs",
  saveMcpServer: "codex:saveMcpServer",
  deleteMcpServer: "codex:deleteMcpServer",
  reloadMcpServers: "codex:reloadMcpServers",
  startMcpOauthLogin: "codex:startMcpOauthLogin",
  getMcpServerDetail: "codex:getMcpServerDetail",
  callMcpTool: "codex:callMcpTool",
  readMcpResource: "codex:readMcpResource",
  reloadSkills: "codex:reloadSkills",
  setSkillEnabled: "codex:setSkillEnabled",
  setSkillExtraRoots: "codex:setSkillExtraRoots",
  getPluginCatalog: "codex:getPluginCatalog",
  searchPlugins: "codex:searchPlugins",
  readPlugin: "codex:readPlugin",
  installPlugin: "codex:installPlugin",
  uninstallPlugin: "codex:uninstallPlugin",
  reconcilePlugins: "codex:reconcilePlugins",
  addMarketplace: "codex:addMarketplace",
  removeMarketplace: "codex:removeMarketplace",
  upgradeMarketplace: "codex:upgradeMarketplace",
  setExperimentalFeatures: "codex:setExperimentalFeatures",
  getDiagnostics: "codex:getDiagnostics",
  respondServerRequest: "codex:respondServerRequest",
  pickFolder: "desktop:pickFolder",
  pickImages: "desktop:pickImages",
  pickBackgroundImage: "desktop:pickBackgroundImage",
  importProject: "desktop:importProject",
  updateProject: "desktop:updateProject",
  deleteProject: "desktop:deleteProject",
  listProjects: "codex:listProjects",
  readDirectory: "desktop:readDirectory",
  readFile: "desktop:readFile",
  getGitStatus: "desktop:getGitStatus",
  getGitDiff: "desktop:getGitDiff",
  openInEditor: "desktop:openInEditor",
  openTerminal: "desktop:openTerminal",
  createTerminal: "terminal:create",
  writeTerminal: "terminal:write",
  resizeTerminal: "terminal:resize",
  disposeTerminal: "terminal:dispose",
  openFilePath: "desktop:openFilePath",
  revealPath: "desktop:revealPath",
  openExternal: "desktop:openExternal",
  copyText: "desktop:copyText",
  exportConversation: "desktop:exportConversation",
  runtimeStatus: "event:runtimeStatus",
  notification: "event:notification",
  serverRequest: "event:serverRequest",
  serverRequestResolved: "event:serverRequestResolved",
  log: "event:log",
  focusThreadRequest: "event:focusThreadRequest",
  setNotificationPreferences: "desktop:setNotificationPreferences",
  showCompletionNotification: "desktop:showCompletionNotification",
  getUpdateState: "updater:getState",
  checkForUpdates: "updater:check",
  downloadUpdate: "updater:download",
  installUpdate: "updater:install",
  updateState: "event:updateState",
  terminalData: "event:terminalData",
  terminalExit: "event:terminalExit",
} as const;
