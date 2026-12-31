import {
  AlertTriangle,
  ArchiveRestore,
  ArrowRight,
  CheckCircle2,
  FolderPlus,
  Info,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
  X,
  XCircle,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type {
  AccountSnapshot,
  BootstrapData,
  CodexLogEntry,
  ConversationExportFormat,
  DiagnosticsSnapshot,
  ModelOption,
  NotificationEnvelope,
  NotificationPreferences,
  PickedImage,
  ProjectRecord,
  RuntimeStatus,
  ServerRequestEnvelope,
  ThreadListResult,
  ThreadRecord,
  ThreadSearchResult,
  TurnStartInput,
  UpdateState,
} from "./shared/contracts";
import {
  activeTurnForThread,
  applyThreadNotification,
  notificationThreadId,
} from "./state/threadEvents";
import { ApprovalCenter, requestThreadId } from "./components/ApprovalCenter";
import { Composer } from "./components/Composer";
import { ConversationView } from "./components/ConversationView";
import { InspectorPanel } from "./components/InspectorPanel";
import { NewYearDialog } from "./components/NewYearDialog";
import { SettingsCenter } from "./components/SettingsCenter";
import { Sidebar } from "./components/Sidebar";
import { Topbar } from "./components/Topbar";
import { basename, shortPath, threadTitle } from "./lib/format";
import {
  ACCENT_STORAGE_KEY,
  DEFAULT_ACCENT_HEX,
  applyAccentPalette,
  normalizeHexColor,
  type ThemeMode,
} from "./lib/accentColor";
import {
  dataUrlToBlob,
  extractAccentFromImage,
  loadImageElement,
} from "./lib/backgroundPalette";
import {
  conversationToHtml,
  conversationToMarkdown,
  suggestedConversationFileName,
} from "./lib/conversationExport";
import {
  deleteStoredBackground,
  loadStoredBackground,
  saveStoredBackground,
} from "./lib/backgroundImage";
import {
  updateBannerTitle,
  updateNotesSummary,
} from "./lib/updatePresentation";
import {
  getPendingNewYearCampaign,
  markNewYearCampaignSeen,
  type NewYearCampaign,
} from "./lib/newYearCampaign";

type ToastTone = "info" | "success" | "error";

interface ToastMessage {
  id: number;
  tone: ToastTone;
  message: string;
}

type ModalState =
  | { type: "addProject"; path: string; name: string; createThreadAfter: boolean }
  | {
      type: "manageProject";
      projectId: string;
      name: string;
      root: string;
      confirmDelete: boolean;
    }
  | { type: "rename"; threadId: string; name: string }
  | { type: "delete"; threadId: string; title: string }
  | {
      type: "confirmSandbox";
      mode: "read-only" | "workspace-write" | "danger-full-access";
    }
  | null;

interface OptimisticMessage {
  text: string;
  images: PickedImage[];
}

interface AppBackground {
  url: string;
  fileName: string;
}

interface CompletionAlert {
  threadId: string;
  title: string;
  completedAt: number;
  turnId: string;
  status: string;
}

const INITIAL_RUNTIME: RuntimeStatus = {
  state: "starting",
  binaryPath: null,
  cliVersion: null,
  codexHome: null,
  serverUserAgent: null,
  reconnectAttempt: 0,
  lastConnectedAt: null,
  error: null,
};

const EMPTY_ACCOUNT: AccountSnapshot = {
  account: null,
  userId: null,
  requiresOpenaiAuth: false,
};

function sandboxPolicyFromMode(
  mode: "read-only" | "workspace-write" | "danger-full-access",
  workspacePath: string | null,
): TurnStartInput["sandboxPolicy"] {
  if (mode === "danger-full-access") {
    return { type: "dangerFullAccess" };
  }
  if (mode === "read-only") {
    return { type: "readOnly", networkAccess: false };
  }
  return {
    type: "workspaceWrite",
    writableRoots: workspacePath ? [workspacePath] : [],
    networkAccess: false,
    excludeTmpdirEnvVar: false,
    excludeSlashTmp: true,
  };
}

function mergeThreadLists(
  first: ThreadRecord[],
  second: ThreadRecord[],
): ThreadRecord[] {
  const byId = new Map<string, ThreadRecord>();
  for (const thread of [...first, ...second]) {
    if (!byId.has(thread.id)) {
      byId.set(thread.id, thread);
    }
  }
  return [...byId.values()].sort(
    (left, right) =>
      (right.recencyAt ?? right.updatedAt) - (left.recencyAt ?? left.updatedAt),
  );
}

const SIDEBAR_WIDTH_KEY = "codex-desktop-sidebar-width";
const INSPECTOR_WIDTH_KEY = "codex-desktop-inspector-width";
const PINNED_PROJECTS_KEY = "codex-desktop-pinned-projects";
const PINNED_THREADS_KEY = "codex-desktop-pinned-threads";
const NOTIFICATION_PREFERENCES_KEY = "codex-desktop-notification-preferences";
const DISMISSED_UPDATE_VERSION_KEY = "codex-desktop-dismissed-update-version";
const BACKGROUND_OPACITY_KEY = "codex-desktop-background-opacity";
const DEFAULT_BACKGROUND_OPACITY = 82;
const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  approval: true,
  completion: true,
};
const INITIAL_UPDATE_STATE: UpdateState = {
  supported: true,
  phase: "idle",
  currentVersion: "",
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

function clampNumber(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function defaultSidebarWidth(): number {
  if (window.innerWidth <= 1180) {
    return 242;
  }
  if (window.innerWidth <= 1380) {
    return 264;
  }
  return 292;
}

function defaultInspectorWidth(): number {
  if (window.innerWidth <= 1180) {
    return 330;
  }
  if (window.innerWidth <= 1380) {
    return 360;
  }
  return 410;
}

function storedPanelWidth(key: string, fallback: number, minimum: number, maximum: number): number {
  const stored = Number(localStorage.getItem(key));
  return Number.isFinite(stored) && stored > 0
    ? clampNumber(stored, minimum, maximum)
    : fallback;
}

function storedStringList(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    if (!Array.isArray(value)) {
      return [];
    }
    return [...new Set(value.filter((item): item is string => typeof item === "string"))];
  } catch {
    return [];
  }
}

function storedNotificationPreferences(): NotificationPreferences {
  try {
    const stored = JSON.parse(
      localStorage.getItem(NOTIFICATION_PREFERENCES_KEY) || "{}",
    ) as Partial<NotificationPreferences>;
    return {
      approval:
        typeof stored.approval === "boolean"
          ? stored.approval
          : DEFAULT_NOTIFICATION_PREFERENCES.approval,
      completion:
        typeof stored.completion === "boolean"
          ? stored.completion
          : DEFAULT_NOTIFICATION_PREFERENCES.completion,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
}

function storedBackgroundOpacity(): number {
  const raw = localStorage.getItem(BACKGROUND_OPACITY_KEY);
  if (raw === null || raw.trim() === "") {
    return DEFAULT_BACKGROUND_OPACITY;
  }
  const stored = Number(raw);
  return Number.isFinite(stored) && stored >= 0 && stored <= 100
    ? Math.round(stored)
    : DEFAULT_BACKGROUND_OPACITY;
}

export default function App() {
  const [runtime, setRuntime] = useState<RuntimeStatus>(INITIAL_RUNTIME);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [account, setAccount] = useState<AccountSnapshot>(EMPTY_ACCOUNT);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [threads, setThreads] = useState<ThreadRecord[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [thread, setThread] = useState<ThreadRecord | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ThreadSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchFocusSignal, setSearchFocusSignal] = useState(0);
  const [selectedModel, setSelectedModel] = useState("");
  const [effort, setEffort] = useState("medium");
  const [sandbox, setSandbox] = useState<
    "read-only" | "workspace-write" | "danger-full-access"
  >("workspace-write");
  const [approvalPolicy, setApprovalPolicy] = useState<
    "untrusted" | "on-request" | "never"
  >("on-request");
  const [events, setEvents] = useState<NotificationEnvelope[]>([]);
  const [logs, setLogs] = useState<CodexLogEntry[]>([]);
  const [requests, setRequests] = useState<ServerRequestEnvelope[]>([]);
  const [turnDiffs, setTurnDiffs] = useState<Record<string, string>>({});
  const [workspaceRefreshKey, setWorkspaceRefreshKey] = useState(0);
  const [optimisticMessage, setOptimisticMessage] = useState<OptimisticMessage | null>(
    null,
  );
  const [sending, setSending] = useState(false);
  const [creatingThread, setCreatingThread] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<
    "overview" | "updates"
  >("overview");
  const [updateState, setUpdateState] = useState<UpdateState>(
    INITIAL_UPDATE_STATE,
  );
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState(
    () => localStorage.getItem(DISMISSED_UPDATE_VERSION_KEY) || "",
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(() =>
    storedPanelWidth(SIDEBAR_WIDTH_KEY, defaultSidebarWidth(), 220, 460),
  );
  const [inspectorWidth, setInspectorWidth] = useState(() =>
    storedPanelWidth(INSPECTOR_WIDTH_KEY, defaultInspectorWidth(), 300, 620),
  );
  const [resizingPanel, setResizingPanel] = useState<"sidebar" | "inspector" | null>(
    null,
  );
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem("codex-desktop-theme");
    return saved === "light" ? "light" : "dark";
  });
  const [accentColor, setAccentColor] = useState(() => {
    const saved = normalizeHexColor(localStorage.getItem(ACCENT_STORAGE_KEY) || "");
    return saved ?? DEFAULT_ACCENT_HEX;
  });
  const [appBackground, setAppBackground] = useState<AppBackground | null>(null);
  const [backgroundBusy, setBackgroundBusy] = useState(false);
  const [backgroundMessage, setBackgroundMessage] = useState<string | null>(null);
  const [backgroundOpacity, setBackgroundOpacity] = useState(storedBackgroundOpacity);
  const [pinnedProjectIds, setPinnedProjectIds] = useState<string[]>(() =>
    storedStringList(PINNED_PROJECTS_KEY),
  );
  const [pinnedThreadIds, setPinnedThreadIds] = useState<string[]>(() =>
    storedStringList(PINNED_THREADS_KEY),
  );
  const [notificationPreferences, setNotificationPreferences] =
    useState<NotificationPreferences>(storedNotificationPreferences);
  const [completionAlerts, setCompletionAlerts] = useState<CompletionAlert[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [modal, setModal] = useState<ModalState>(null);
  const [newYearCampaign, setNewYearCampaign] =
    useState<NewYearCampaign | null>(() =>
      getPendingNewYearCampaign(new Date(), localStorage),
    );
  const [selectedThreadArchived, setSelectedThreadArchived] = useState(false);
  const [restoringArchived, setRestoringArchived] = useState(false);

  const selectedThreadIdRef = useRef<string | null>(null);
  const selectedProjectIdRef = useRef<string | null>(null);
  const showArchivedRef = useRef(false);
  const searchQueryRef = useRef("");
  const threadRef = useRef<ThreadRecord | null>(null);
  const projectsRef = useRef<ProjectRecord[]>([]);
  const runtimeRef = useRef<RuntimeStatus>(INITIAL_RUNTIME);
  const wasReadyRef = useRef(false);
  const nextToastId = useRef(1);
  const conversationScrollRef = useRef<HTMLDivElement>(null);
  const conversationScrollFrameRef = useRef<number | null>(null);
  const stickToBottomRef = useRef(true);
  const refreshThreadsRef = useRef<() => Promise<void>>(async () => {});
  const refreshSelectedThreadRef = useRef<() => Promise<void>>(async () => {});
  const newThreadRef = useRef<() => Promise<void>>(async () => {});
  const focusThreadRef = useRef<(threadId: string) => void>(() => {});
  const backgroundUrlRef = useRef<string | null>(null);
  const knownThreadsCacheRef = useRef(new Map<string, ThreadRecord>());

  selectedThreadIdRef.current = selectedThreadId;
  selectedProjectIdRef.current = selectedProjectId;
  showArchivedRef.current = showArchived;
  searchQueryRef.current = searchQuery;
  threadRef.current = thread;
  projectsRef.current = projects;
  runtimeRef.current = runtime;
  for (const item of threads) {
    knownThreadsCacheRef.current.set(item.id, item);
  }
  if (thread) {
    knownThreadsCacheRef.current.set(thread.id, thread);
  }

  const notify = useCallback((message: string, tone: ToastTone = "info") => {
    const id = nextToastId.current;
    nextToastId.current += 1;
    setToasts((current) => [...current.slice(-4), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, tone === "error" ? 6_000 : 3_800);
  }, []);

  const dismissNewYearCampaign = useCallback(() => {
    setNewYearCampaign((campaign) => {
      if (campaign) {
        markNewYearCampaignSeen(campaign, localStorage);
      }
      return null;
    });
  }, []);

  const scheduleScrollToBottom = useCallback(() => {
    if (!stickToBottomRef.current || conversationScrollFrameRef.current !== null) {
      return;
    }
    conversationScrollFrameRef.current = window.requestAnimationFrame(() => {
      conversationScrollFrameRef.current = null;
      const element = conversationScrollRef.current;
      if (!element || !stickToBottomRef.current) {
        return;
      }
      element.scrollTop = element.scrollHeight;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (conversationScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(conversationScrollFrameRef.current);
        conversationScrollFrameRef.current = null;
      }
    };
  }, []);

  const openSettings = useCallback(
    (tab: "overview" | "updates" = "overview") => {
      setSettingsInitialTab(tab);
      setSettingsOpen(true);
    },
    [],
  );

  const dismissUpdateBanner = useCallback(() => {
    if (!updateState.latestVersion) {
      return;
    }
    setDismissedUpdateVersion(updateState.latestVersion);
    localStorage.setItem(
      DISMISSED_UPDATE_VERSION_KEY,
      updateState.latestVersion,
    );
  }, [updateState.latestVersion]);

  const handleCheckForUpdates = async () => {
    try {
      const next = await window.codexDesktop.checkForUpdates();
      setUpdateState(next);
      if (next.phase === "disabled" && next.message) {
        notify(next.message, "info");
      }
    } catch (error) {
      notify(
        `检查更新失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const handleDownloadUpdate = async () => {
    try {
      const next = await window.codexDesktop.downloadUpdate();
      setUpdateState(next);
      if (next.phase === "available") {
        notify("当前没有可下载的更新包。", "info");
      }
    } catch (error) {
      notify(
        `下载更新失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const handleInstallUpdate = async () => {
    try {
      const result = await window.codexDesktop.installUpdate();
      if (!result.started) {
        notify(result.message, "info");
      }
    } catch (error) {
      notify(
        `安装更新失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  useEffect(() => {
    let cancelled = false;
    void window.codexDesktop
      .getUpdateState()
      .then((state) => {
        if (!cancelled) {
          setUpdateState(state);
        }
      })
      .catch(() => {
        // Updater state is optional in browser previews and older builds.
      });
    const unsubscribe = window.codexDesktop.onUpdateState((state) => {
      if (!cancelled) {
        setUpdateState(state);
      }
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const currentWorkspacePath = useMemo(() => {
    if (thread?.cwd) {
      return thread.cwd;
    }
    const project =
      projects.find((item) => item.id === selectedProjectId) ?? projects[0] ?? null;
    return project?.roots[0]?.path ?? null;
  }, [projects, selectedProjectId, thread?.cwd]);

  const selectedProject =
    projects.find((project) => project.id === selectedProjectId) ?? null;

  const applyBootstrap = useCallback((data: BootstrapData) => {
    setRuntime(data.runtime);
    runtimeRef.current = data.runtime;
    setModels(data.models);
    setAccount(data.account);
    setProjects(data.projects);
    projectsRef.current = data.projects;
    setThreads(data.threads.data);
    const config = data.config.config;
    const configuredModel =
      typeof config.model === "string" ? config.model : "";
    const defaultModel =
      data.models.find((model) => model.model === configuredModel) ??
      data.models.find((model) => model.isDefault) ??
      data.models[0] ??
      null;
    const nextModel = defaultModel?.model || configuredModel;
    setSelectedModel(nextModel);
    const configuredEffort =
      typeof config.model_reasoning_effort === "string"
        ? config.model_reasoning_effort
        : "";
    setEffort(configuredEffort || defaultModel?.defaultReasoningEffort || "medium");
    if (
      typeof config.approval_policy === "string" &&
      ["untrusted", "on-request", "never"].includes(config.approval_policy)
    ) {
      setApprovalPolicy(config.approval_policy as typeof approvalPolicy);
    }
    if (
      typeof config.sandbox_mode === "string" &&
      ["read-only", "workspace-write", "danger-full-access"].includes(
        config.sandbox_mode,
      )
    ) {
      setSandbox(config.sandbox_mode as typeof sandbox);
    }
  }, []);

  const loadThreads = useCallback(async () => {
    setLoadingThreads(true);
    try {
      const query = searchQueryRef.current.trim();
      const archived = showArchivedRef.current;
      if (query) {
        setSearching(true);
        const result = await window.codexDesktop.searchThreads(query, archived);
        setSearchResults(result.data);
        return;
      }
      setSearchResults([]);
      const projectId = selectedProjectIdRef.current;
      if (!projectId) {
        const result: ThreadListResult = await window.codexDesktop.listThreads({
          archived,
          limit: 100,
        });
        setThreads(result.data);
        return;
      }
      const project = projectsRef.current.find((item) => item.id === projectId);
      const [assigned, byCwd] = await Promise.all([
        window.codexDesktop.listThreads({
          projectId,
          archived,
          limit: 100,
        }),
        project?.roots[0]?.path
          ? window.codexDesktop.listThreads({
              cwd: project.roots[0].path,
              archived,
              limit: 100,
            })
          : Promise.resolve({ data: [], nextCursor: null } as ThreadListResult),
      ]);
      setThreads(mergeThreadLists(assigned.data, byCwd.data));
    } catch (error) {
      notify(
        `加载会话失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    } finally {
      setLoadingThreads(false);
      setSearching(false);
    }
  }, [notify]);

  refreshThreadsRef.current = loadThreads;

  const loadSelectedThread = useCallback(
    async (threadId?: string) => {
      const id = threadId ?? selectedThreadIdRef.current;
      if (!id) {
        return;
      }
      setThreadLoading(true);
      setThreadError(null);
      setOptimisticMessage(null);
      try {
        const loaded = await window.codexDesktop.readThread(id);
        if (selectedThreadIdRef.current !== id) {
          return;
        }
        setThread(loaded);
        threadRef.current = loaded;
        if (loaded.model) {
          setSelectedModel(loaded.model);
        }
        if (loaded.reasoningEffort) {
          setEffort(loaded.reasoningEffort);
        }
        setThreads((current) => {
          const index = current.findIndex((item) => item.id === loaded.id);
          if (index === -1) {
            return current;
          }
          const copy = [...current];
          copy[index] = { ...copy[index], ...loaded };
          return copy;
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        setThreadError(message);
        notify(`读取会话失败：${message}`, "error");
      } finally {
        if (selectedThreadIdRef.current === id) {
          setThreadLoading(false);
        }
      }
    },
    [notify],
  );

  refreshSelectedThreadRef.current = loadSelectedThread;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    applyAccentPalette(document.documentElement, accentColor, theme);
    localStorage.setItem("codex-desktop-theme", theme);
    localStorage.setItem(ACCENT_STORAGE_KEY, accentColor);
  }, [accentColor, theme]);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(Math.round(sidebarWidth)));
    localStorage.setItem(INSPECTOR_WIDTH_KEY, String(Math.round(inspectorWidth)));
  }, [inspectorWidth, sidebarWidth]);

  useEffect(() => {
    localStorage.setItem(PINNED_PROJECTS_KEY, JSON.stringify(pinnedProjectIds));
  }, [pinnedProjectIds]);

  useEffect(() => {
    localStorage.setItem(BACKGROUND_OPACITY_KEY, String(backgroundOpacity));
  }, [backgroundOpacity]);

  useEffect(() => {
    localStorage.setItem(PINNED_THREADS_KEY, JSON.stringify(pinnedThreadIds));
  }, [pinnedThreadIds]);

  useEffect(() => {
    const indicators: string[] = [];
    if (requests.length > 0) {
      indicators.push(`(${requests.length}) 等待审批`);
    }
    if (completionAlerts.length > 0) {
      indicators.push(`(${completionAlerts.length}) 已完成`);
    }
    document.title =
      indicators.length > 0
        ? `${indicators.join(" · ")} · Codex CLI Desktop`
        : "Codex CLI Desktop";
  }, [completionAlerts.length, requests.length]);

  useEffect(() => {
    localStorage.setItem(
      NOTIFICATION_PREFERENCES_KEY,
      JSON.stringify(notificationPreferences),
    );
    void window.codexDesktop
      .setNotificationPreferences(notificationPreferences)
      .catch(() => {
        // Notification preference sync is best-effort; the renderer still persists it.
      });
  }, [notificationPreferences]);

  useEffect(() => {
    if (resizingPanel) {
      return;
    }
    const fitPanelsToWindow = () => {
      let nextSidebar = clampNumber(sidebarWidth, 220, 460);
      let nextInspector = clampNumber(inspectorWidth, 300, 620);
      const allowedTotal = Math.max(520, window.innerWidth - 480);
      if (nextSidebar + nextInspector > allowedTotal) {
        let overflow = nextSidebar + nextInspector - allowedTotal;
        const inspectorReduction = Math.min(overflow, nextInspector - 300);
        nextInspector -= inspectorReduction;
        overflow -= inspectorReduction;
        if (overflow > 0) {
          nextSidebar = Math.max(220, nextSidebar - overflow);
        }
      }
      setSidebarWidth((current) =>
        Math.abs(current - nextSidebar) > 0.5 ? nextSidebar : current,
      );
      setInspectorWidth((current) =>
        Math.abs(current - nextInspector) > 0.5 ? nextInspector : current,
      );
    };
    fitPanelsToWindow();
    window.addEventListener("resize", fitPanelsToWindow);
    return () => window.removeEventListener("resize", fitPanelsToWindow);
  }, [inspectorWidth, resizingPanel, sidebarWidth]);

  useEffect(() => {
    if (!resizingPanel) {
      return;
    }
    const handlePointerMove = (event: PointerEvent) => {
      if (resizingPanel === "sidebar") {
        const reservedInspector = inspectorCollapsed ? 0 : inspectorWidth;
        const maximum = Math.max(
          220,
          Math.min(460, window.innerWidth - reservedInspector - 480),
        );
        setSidebarWidth(clampNumber(event.clientX, 220, maximum));
        return;
      }
      const reservedSidebar = sidebarCollapsed ? 0 : sidebarWidth;
      const maximum = Math.max(
        300,
        Math.min(620, window.innerWidth - reservedSidebar - 480),
      );
      setInspectorWidth(
        clampNumber(window.innerWidth - event.clientX, 300, maximum),
      );
    };
    const stopResizing = () => setResizingPanel(null);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResizing);
    window.addEventListener("pointercancel", stopResizing);
    window.addEventListener("blur", stopResizing);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResizing);
      window.removeEventListener("pointercancel", stopResizing);
      window.removeEventListener("blur", stopResizing);
    };
  }, [
    inspectorCollapsed,
    inspectorWidth,
    resizingPanel,
    sidebarCollapsed,
    sidebarWidth,
  ]);

  useEffect(() => {
    let cancelled = false;
    void loadStoredBackground()
      .then((stored) => {
        if (cancelled || !stored) {
          return;
        }
        const url = URL.createObjectURL(stored.blob);
        if (backgroundUrlRef.current) {
          URL.revokeObjectURL(backgroundUrlRef.current);
        }
        backgroundUrlRef.current = url;
        setAppBackground({ url, fileName: stored.fileName });
        setBackgroundMessage("已从本机恢复背景图。");
      })
      .catch(() => {
        // Background images are optional; an unavailable IndexedDB should not block startup.
      });
    return () => {
      cancelled = true;
      if (backgroundUrlRef.current) {
        URL.revokeObjectURL(backgroundUrlRef.current);
        backgroundUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const removeRuntime = window.codexDesktop.onRuntimeStatus((status) => {
      const previous = runtimeRef.current;
      runtimeRef.current = status;
      setRuntime(status);
      if (status.state !== "ready") {
        setRequests([]);
      }
      if (status.state === "ready" && !wasReadyRef.current) {
        wasReadyRef.current = true;
        window.setTimeout(() => {
          void refreshThreadsRef.current();
          void refreshSelectedThreadRef.current();
        }, 350);
      }
      if (status.state !== "ready") {
        wasReadyRef.current = false;
      }
      if (
        previous.state !== status.state &&
        status.state === "error" &&
        status.error
      ) {
        notify(status.error, "error");
      }
    });

    const removeNotification = window.codexDesktop.onNotification((event) => {
      setEvents((current) => [...current.slice(-499), event]);
      const params = event.params;
      const method = event.method;
      const threadId = notificationThreadId(params);
      const turnId = typeof params.turnId === "string" ? params.turnId : "";

      if (method === "turn/completed" && threadId) {
        const rawTurn =
          params.turn && typeof params.turn === "object"
            ? (params.turn as Record<string, unknown>)
            : {};
        const status =
          typeof rawTurn.status === "string" ? rawTurn.status : "completed";
        const knownThread = knownThreadsCacheRef.current.get(threadId);
        const title = knownThread
          ? threadTitle(knownThread)
          : `对话 ${threadId.slice(0, 8)}`;
        const isSubagent = Boolean(knownThread?.parentThreadId);
        if (!isSubagent) {
          const isCurrent = selectedThreadIdRef.current === threadId;
          if (status === "completed") {
            if (isCurrent) {
              notify(`任务已完成：${title}`, "success");
            } else {
              setCompletionAlerts((current) => [
                {
                  threadId,
                  title,
                  completedAt: Date.now(),
                  turnId: typeof rawTurn.id === "string" ? rawTurn.id : turnId,
                  status,
                },
                ...current.filter((item) => item.threadId !== threadId),
              ].slice(0, 50));
            }
          } else if (isCurrent) {
            notify(
              status === "interrupted" ? `任务已中断：${title}` : `任务执行失败：${title}`,
              status === "interrupted" ? "info" : "error",
            );
          }
          void window.codexDesktop
            .showCompletionNotification({ threadId, title, status })
            .catch(() => {
              // Native notifications are optional and may be disabled by the OS.
            });
        }
      }

      if (threadId && selectedThreadIdRef.current === threadId) {
        setThread((current) =>
          current && current.id === threadId
            ? applyThreadNotification(current, method, params)
            : current,
        );
        if (
          method === "turn/started" ||
          (method === "item/started" &&
            params.item &&
            typeof params.item === "object" &&
            (params.item as Record<string, unknown>).type === "userMessage")
        ) {
          setOptimisticMessage(null);
        }
        if (
          method === "turn/completed" ||
          (method === "item/completed" &&
            params.item &&
            typeof params.item === "object" &&
            (params.item as Record<string, unknown>).type === "fileChange")
        ) {
          setWorkspaceRefreshKey((value) => value + 1);
        }
      }

      if (method === "turn/diff/updated" && threadId && turnId) {
        setTurnDiffs((current) => ({
          ...current,
          [`${threadId}:${turnId}`]:
            typeof params.diff === "string" ? params.diff : "",
        }));
      }

      setThreads((current) => {
        let changed = false;
        let next = current.map((item) => {
          if (item.id !== threadId) {
            return item;
          }
          if (
            method === "thread/name/updated" ||
            method === "thread/status/changed" ||
            method === "turn/started" ||
            method === "turn/completed"
          ) {
            changed = true;
            return applyThreadNotification(item, method, params);
          }
          return item;
        });
        if (
          (method === "thread/archived" ||
            method === "thread/deleted" ||
            method === "thread/unarchived") &&
          threadId &&
          ((method === "thread/archived" && !showArchivedRef.current) ||
            method === "thread/deleted" ||
            (method === "thread/unarchived" && showArchivedRef.current))
        ) {
          next = next.filter((item) => item.id !== threadId);
          changed = true;
        }
        if (method === "thread/started") {
          const rawThread = params.thread;
          if (rawThread && typeof rawThread === "object") {
            const raw = rawThread as Record<string, unknown>;
            if (
              typeof raw.id === "string" &&
              !next.some((item) => item.id === raw.id)
            ) {
              changed = true;
            }
          }
        }
        return changed ? next : current;
      });

      if (method === "turn/completed") {
        window.setTimeout(() => void refreshThreadsRef.current(), 250);
      }
    });

    const removeServerRequest = window.codexDesktop.onServerRequest((request) => {
      setRequests((current) => {
        if (
          current.some(
            (item) => item.id === request.id && item.method === request.method,
          )
        ) {
          return current;
        }
        return [...current, request];
      });
      if (
        request.method.includes("requestApproval") ||
        request.method.includes("Approval")
      ) {
        notify("Codex 正在等待你的审批。", "info");
      } else {
        notify("Codex 需要你的输入。", "info");
      }
    });

    const removeResolved = window.codexDesktop.onServerRequestResolved((resolved) => {
      setRequests((current) => current.filter((item) => item.id !== resolved.id));
    });

    const removeLog = window.codexDesktop.onLog((entry) => {
      setLogs((current) => [...current.slice(-499), entry]);
    });
    const removeFocusThread = window.codexDesktop.onFocusThreadRequest((threadId) => {
      focusThreadRef.current(threadId);
    });

    void window.codexDesktop.getRuntimeStatus().then((status) => {
      runtimeRef.current = status;
      setRuntime(status);
    });

    void window.codexDesktop
      .bootstrap()
      .then((data) => {
        applyBootstrap(data);
        setBootError(null);
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        setBootError(message);
        setRuntime((current) => ({ ...current, state: "error", error: message }));
      })
      .finally(() => setBootstrapping(false));

    return () => {
      removeRuntime();
      removeNotification();
      removeServerRequest();
      removeResolved();
      removeLog();
      removeFocusThread();
    };
  }, [applyBootstrap, notify]);

  useEffect(() => {
    if (bootstrapping || bootError) {
      return;
    }
    const timer = window.setTimeout(() => {
      void loadThreads();
    }, 260);
    return () => window.clearTimeout(timer);
  }, [
    bootError,
    bootstrapping,
    loadThreads,
    searchQuery,
    selectedProjectId,
    showArchived,
  ]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (newYearCampaign) {
        if (event.key === "Escape") {
          event.preventDefault();
          dismissNewYearCampaign();
        }
        return;
      }
      const control = event.ctrlKey || event.metaKey;
      if (!control) {
        return;
      }
      if (event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSidebarCollapsed(false);
        setSearchFocusSignal((value) => value + 1);
      } else if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        void newThreadRef.current();
      } else if (event.key === ",") {
        event.preventDefault();
        openSettings();
      } else if (event.key.toLowerCase() === "b") {
        event.preventDefault();
        setSidebarCollapsed((value) => !value);
      } else if (event.key === "Escape") {
        if (modal) {
          setModal(null);
        } else if (settingsOpen) {
          setSettingsOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // The handler reads stable setters and refs; modal/settings are intentional dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dismissNewYearCampaign, modal, newYearCampaign, settingsOpen]);

  useEffect(() => {
    scheduleScrollToBottom();
  }, [thread, optimisticMessage, requests.length, scheduleScrollToBottom]);

  useEffect(() => {
    const viewport = conversationScrollRef.current;
    const content = viewport?.querySelector(".conversation");
    if (!viewport || !content || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => {
      scheduleScrollToBottom();
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [thread?.id, scheduleScrollToBottom]);

  const scrollConversationToSearchMatch = useCallback((query: string) => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return;
    }
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const viewport = conversationScrollRef.current;
        const conversation = viewport?.querySelector(".conversation");
        if (!viewport || !conversation) {
          return;
        }
        const walker = document.createTreeWalker(
          conversation,
          NodeFilter.SHOW_TEXT,
        );
        let node = walker.nextNode();
        while (node) {
          const text = node.textContent || "";
          const index = text.toLowerCase().indexOf(normalized);
          if (index !== -1) {
            const range = document.createRange();
            range.setStart(node, index);
            range.setEnd(node, index + normalized.length);
            const matchRect = range.getBoundingClientRect();
            const viewportRect = viewport.getBoundingClientRect();
            const targetTop =
              viewport.scrollTop +
              matchRect.top -
              viewportRect.top -
              viewport.clientHeight / 2;
            viewport.scrollTop = Math.max(0, targetTop);
            return;
          }
          node = walker.nextNode();
        }
      });
    });
  }, []);

  const handleSelectThread = async (threadId: string, archived = showArchived) => {
    stickToBottomRef.current = true;
    selectedThreadIdRef.current = threadId;
    setSelectedThreadId(threadId);
    setSelectedThreadArchived(archived);
    setCompletionAlerts((current) =>
      current.filter((item) => item.threadId !== threadId),
    );
    const searchQuery = searchQueryRef.current.trim();
    await loadSelectedThread(threadId);
    if (searchQuery) {
      scrollConversationToSearchMatch(searchQuery);
    }
  };

  const handleSelectProject = (projectId: string | null) => {
    selectedProjectIdRef.current = projectId;
    setSelectedProjectId(projectId);
    setSelectedThreadId(null);
    selectedThreadIdRef.current = null;
    setThread(null);
    threadRef.current = null;
    setOptimisticMessage(null);
    void loadThreads();
  };

  const createThread = useCallback(
    async (project: ProjectRecord): Promise<ThreadRecord | null> => {
      const root = project.roots[0]?.path;
      if (!root) {
        notify("该项目没有可用工作目录。", "error");
        return null;
      }
      setCreatingThread(true);
      try {
        const result = await window.codexDesktop.startThread({
          cwd: root,
          projectId: project.id,
          model: selectedModel || null,
          approvalPolicy,
          sandbox,
        });
        let nextThread = result.thread;
        if (effort) {
          try {
            await window.codexDesktop.updateThreadSettings(result.thread.id, { effort });
            nextThread = { ...nextThread, reasoningEffort: effort };
          } catch {
            // The first turn will still carry the selected effort override.
          }
        }
        setThreads((current) => [
          nextThread,
          ...current.filter((item) => item.id !== nextThread.id),
        ]);
        stickToBottomRef.current = true;
        selectedThreadIdRef.current = nextThread.id;
        setSelectedThreadId(nextThread.id);
        setSelectedThreadArchived(false);
        setThread(nextThread);
        threadRef.current = nextThread;
        setThreadError(null);
        setOptimisticMessage(null);
        return nextThread;
      } catch (error) {
        notify(
          `创建会话失败：${error instanceof Error ? error.message : String(error)}`,
          "error",
        );
        return null;
      } finally {
        setCreatingThread(false);
      }
    },
    [approvalPolicy, effort, notify, sandbox, selectedModel],
  );

  const handleNewThread = useCallback(async () => {
    const project =
      projectsRef.current.find(
        (item) => item.id === selectedProjectIdRef.current,
      ) ?? projectsRef.current[0];
    if (!project) {
      const selectedPath = await window.codexDesktop.pickFolder();
      if (selectedPath) {
        setModal({
          type: "addProject",
          path: selectedPath,
          name: basename(selectedPath),
          createThreadAfter: true,
        });
      }
      return;
    }
    await createThread(project);
  }, [createThread]);
  newThreadRef.current = handleNewThread;

  const handleAddProject = async (createThreadAfter = false) => {
    const selectedPath = await window.codexDesktop.pickFolder();
    if (!selectedPath) {
      return;
    }
    setModal({
      type: "addProject",
      path: selectedPath,
      name: basename(selectedPath),
      createThreadAfter,
    });
  };

  const confirmAddProject = async () => {
    if (modal?.type !== "addProject") {
      return;
    }
    const name = modal.name.trim() || basename(modal.path);
    try {
      const project = await window.codexDesktop.importProject({
        name,
        root: modal.path,
      });
      setProjects((current) => [
        project,
        ...current.filter((item) => item.id !== project.id),
      ]);
      projectsRef.current = [project, ...projectsRef.current];
      selectedProjectIdRef.current = project.id;
      setSelectedProjectId(project.id);
      const createAfter = modal.createThreadAfter;
      setModal(null);
      notify(`已添加项目：${project.name}`, "success");
      await loadThreads();
      if (createAfter) {
        await createThread(project);
      }
    } catch (error) {
      notify(
        `添加项目失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const confirmManageProject = async () => {
    if (modal?.type !== "manageProject") {
      return;
    }
    const name = modal.name.trim();
    if (!name) {
      return;
    }
    try {
      const updated = await window.codexDesktop.updateProject(modal.projectId, name);
      setProjects((current) =>
        current.map((project) => (project.id === updated.id ? updated : project)),
      );
      projectsRef.current = projectsRef.current.map((project) =>
        project.id === updated.id ? updated : project,
      );
      setModal(null);
      notify("项目名称已更新。", "success");
    } catch (error) {
      notify(
        `更新项目失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const confirmDeleteProject = async () => {
    if (modal?.type !== "manageProject") {
      return;
    }
    try {
      await window.codexDesktop.deleteProject(modal.projectId);
      const nextProjects = projectsRef.current.filter(
        (project) => project.id !== modal.projectId,
      );
      projectsRef.current = nextProjects;
      setProjects(nextProjects);
      setPinnedProjectIds((current) =>
        current.filter((item) => item !== modal.projectId),
      );
      if (selectedProjectIdRef.current === modal.projectId) {
        selectedProjectIdRef.current = null;
        setSelectedProjectId(null);
        selectedThreadIdRef.current = null;
        setSelectedThreadId(null);
        setThread(null);
        threadRef.current = null;
      }
      setModal(null);
      notify("已移除项目记录；本地目录与官方会话历史未被删除。", "success");
      await loadThreads();
    } catch (error) {
      notify(
        `移除项目失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const applyBackgroundBlob = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    if (backgroundUrlRef.current) {
      URL.revokeObjectURL(backgroundUrlRef.current);
    }
    backgroundUrlRef.current = url;
    setAppBackground({ url, fileName });
  };

  const handleChooseBackground = async () => {
    if (backgroundBusy) {
      return;
    }
    setBackgroundBusy(true);
    try {
      const picked = await window.codexDesktop.pickBackgroundImage();
      if (!picked) {
        return;
      }
      setBackgroundMessage("正在分析背景图主色...");
      const image = await loadImageElement(picked.dataUrl);
      const extracted = extractAccentFromImage(
        image,
        image.naturalWidth || image.width,
        image.naturalHeight || image.height,
      );
      const blob = await dataUrlToBlob(picked.dataUrl);
      await saveStoredBackground({ blob, fileName: picked.name });
      applyBackgroundBlob(blob, picked.name);
      setAccentColor(extracted);
      const message = `已应用背景图，并从图片提取主题色 ${extracted.toUpperCase()}。`;
      setBackgroundMessage(message);
      notify(message, "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setBackgroundMessage(`背景图处理失败：${message}`);
      notify(`背景图处理失败：${message}`, "error");
    } finally {
      setBackgroundBusy(false);
    }
  };

  const handleExtractBackgroundAccent = async () => {
    if (!appBackground || backgroundBusy) {
      return;
    }
    setBackgroundBusy(true);
    try {
      setBackgroundMessage("正在重新分析背景图主色...");
      const image = await loadImageElement(appBackground.url);
      const extracted = extractAccentFromImage(
        image,
        image.naturalWidth || image.width,
        image.naturalHeight || image.height,
      );
      setAccentColor(extracted);
      const message = `已从背景图重新提取主题色 ${extracted.toUpperCase()}。`;
      setBackgroundMessage(message);
      notify(message, "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setBackgroundMessage(`无法从背景图提取主题色：${message}`);
      notify(`无法从背景图提取主题色：${message}`, "error");
    } finally {
      setBackgroundBusy(false);
    }
  };

  const handleRemoveBackground = async () => {
    if (backgroundBusy) {
      return;
    }
    setBackgroundBusy(true);
    try {
      await deleteStoredBackground();
      if (backgroundUrlRef.current) {
        URL.revokeObjectURL(backgroundUrlRef.current);
        backgroundUrlRef.current = null;
      }
      setAppBackground(null);
      setBackgroundMessage("背景图已移除，当前主题色会继续保留。");
      notify("已移除背景图；主题色保持不变。", "success");
    } catch (error) {
      notify(
        `移除背景图失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    } finally {
      setBackgroundBusy(false);
    }
  };

  const handleSend = async (
    text: string,
    images: PickedImage[],
  ): Promise<boolean> => {
    let currentThread = threadRef.current;
    if (!currentThread) {
      const project =
        projectsRef.current.find(
          (item) => item.id === selectedProjectIdRef.current,
        ) ?? projectsRef.current[0];
      if (!project) {
        notify("请先添加一个本地项目。", "error");
        return false;
      }
      currentThread = await createThread(project);
      if (!currentThread) {
        return false;
      }
    }

    if (
      selectedThreadArchived &&
      threadRef.current?.id === currentThread.id
    ) {
      notify("该对话已归档，请先点击“恢复会话并继续”。", "info");
      return false;
    }

    const activeTurn = activeTurnForThread(currentThread);
    if (activeTurn) {
      if (images.length > 0) {
        notify("任务运行中仅支持追加文本指令。", "info");
        return false;
      }
      if (!text.trim()) {
        return false;
      }
      try {
        await window.codexDesktop.steerTurn(currentThread.id, activeTurn.id, text);
        notify("指令已追加到当前回合。", "success");
        return true;
      } catch (error) {
        notify(
          `追加指令失败：${error instanceof Error ? error.message : String(error)}`,
          "error",
        );
        return false;
      }
    }

    setOptimisticMessage({ text, images });
    setSending(true);
    try {
      await window.codexDesktop.sendTurn({
        threadId: currentThread.id,
        text,
        localImages: images.map((image) => image.path),
        model: selectedModel || null,
        effort: effort || null,
        approvalPolicy,
        sandboxPolicy: sandboxPolicyFromMode(sandbox, currentThread.cwd),
        cwd: currentThread.cwd,
      });
      return true;
    } catch (error) {
      setOptimisticMessage(null);
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("[THREAD_ARCHIVED]")) {
        setSelectedThreadArchived(true);
        notify("该对话已归档，请先点击“恢复会话并继续”。", "info");
        return false;
      }
      notify(
        `发送失败：${message}`,
        "error",
      );
      return false;
    } finally {
      setSending(false);
    }
  };

  const handleInterrupt = async () => {
    const current = threadRef.current;
    const activeTurn = activeTurnForThread(current);
    if (!current || !activeTurn) {
      return;
    }
    try {
      await window.codexDesktop.interruptTurn(current.id, activeTurn.id);
      notify("已发送中断请求。", "info");
    } catch (error) {
      notify(
        `中断失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const handleRespondServerRequest = async (
    requestId: string | number,
    response: unknown,
  ) => {
    try {
      await window.codexDesktop.respondServerRequest(requestId, response as never);
      setRequests((current) => current.filter((item) => item.id !== requestId));
    } catch (error) {
      notify(
        `提交审批结果失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const updateCurrentThreadSettings = async (patch: {
    model?: string;
    effort?: string;
    approvalPolicy?: "untrusted" | "on-request" | "never";
    sandbox?: "read-only" | "workspace-write" | "danger-full-access";
  }) => {
    const current = threadRef.current;
    if (!current) {
      return;
    }
    const nextSandbox = patch.sandbox ?? sandbox;
    try {
      await window.codexDesktop.updateThreadSettings(current.id, {
        model: patch.model ?? selectedModel,
        effort: patch.effort ?? effort,
        approvalPolicy: patch.approvalPolicy ?? approvalPolicy,
        sandboxPolicy: sandboxPolicyFromMode(nextSandbox, current.cwd),
      });
      setThread((existing) =>
        existing
          ? {
              ...existing,
              model: patch.model ?? existing.model,
              reasoningEffort: patch.effort ?? existing.reasoningEffort,
            }
          : existing,
      );
    } catch {
      // Turn-start overrides still ensure the user's selection takes effect on the next turn.
    }
  };

  const handleModelChange = (model: string) => {
    setSelectedModel(model);
    const info = models.find((item) => item.model === model);
    if (info) {
      setEffort(info.defaultReasoningEffort || effort);
      void updateCurrentThreadSettings({
        model,
        effort: info.defaultReasoningEffort || effort,
      });
    } else {
      void updateCurrentThreadSettings({ model });
    }
  };

  const handleEffortChange = (nextEffort: string) => {
    setEffort(nextEffort);
    void updateCurrentThreadSettings({ effort: nextEffort });
  };

  const applySandboxChange = (
    mode: "read-only" | "workspace-write" | "danger-full-access",
  ) => {
    setSandbox(mode);
    void updateCurrentThreadSettings({ sandbox: mode });
    if (mode === "danger-full-access") {
      notify("已启用 danger-full-access；高风险操作仍遵循官方审批策略。", "info");
    }
  };

  const handleSandboxChange = (
    mode: "read-only" | "workspace-write" | "danger-full-access",
  ) => {
    if (mode === "danger-full-access" && sandbox !== "danger-full-access") {
      setModal({ type: "confirmSandbox", mode });
      return;
    }
    applySandboxChange(mode);
  };

  const handleApprovalPolicyChange = (
    mode: "untrusted" | "on-request" | "never",
  ) => {
    setApprovalPolicy(mode);
    void updateCurrentThreadSettings({ approvalPolicy: mode });
  };

  const togglePinnedProject = (projectId: string) => {
    const willPin = !pinnedProjectIds.includes(projectId);
    setPinnedProjectIds((current) =>
      current.includes(projectId)
        ? current.filter((item) => item !== projectId)
        : [...current, projectId],
    );
    notify(willPin ? "项目已置顶。" : "已取消置顶项目。", "success");
  };

  const togglePinnedThread = (threadId: string) => {
    const willPin = !pinnedThreadIds.includes(threadId);
    setPinnedThreadIds((current) =>
      current.includes(threadId)
        ? current.filter((item) => item !== threadId)
        : [...current, threadId],
    );
    notify(willPin ? "对话已置顶。" : "已取消置顶对话。", "success");
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await window.codexDesktop.copyText(text);
      notify(`${label}已复制到剪贴板。`, "success");
    } catch (error) {
      notify(
        `复制失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const handleExportConversation = async (format: ConversationExportFormat) => {
    const current = threadRef.current;
    if (!current) {
      return;
    }
    try {
      const result = await window.codexDesktop.exportConversation({
        format,
        title: threadTitle(current),
        suggestedName: suggestedConversationFileName(current),
        markdown: conversationToMarkdown(current),
        html: conversationToHtml(current),
      });
      if (result.saved) {
        notify(
          `对话已导出：${result.filePath || threadTitle(current)}`,
          "success",
        );
      }
    } catch (error) {
      notify(
        `导出失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const handleRevealPath = async (targetPath: string) => {
    try {
      await window.codexDesktop.revealPath(targetPath);
    } catch (error) {
      notify(
        `无法打开目录：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const handleOpenTerminal = async (targetPath: string) => {
    try {
      const opened = await window.codexDesktop.openTerminal(targetPath);
      if (!opened) {
        throw new Error("未找到可用的 Windows 终端程序。");
      }
      notify(`已在终端打开：${shortPath(targetPath, 64)}`, "success");
    } catch (error) {
      notify(
        `无法打开终端：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const openRenameThread = (target: ThreadRecord | null) => {
    if (!target) {
      return;
    }
    setModal({
      type: "rename",
      threadId: target.id,
      name: target.name || threadTitle(target),
    });
  };

  const handleRename = () => openRenameThread(threadRef.current);

  const confirmRename = async () => {
    if (modal?.type !== "rename") {
      return;
    }
    const name = modal.name.trim();
    if (!name) {
      return;
    }
    try {
      await window.codexDesktop.renameThread(modal.threadId, name);
      setThread((current) =>
        current?.id === modal.threadId ? { ...current, name } : current,
      );
      setThreads((current) =>
        current.map((item) =>
          item.id === modal.threadId ? { ...item, name } : item,
        ),
      );
      setModal(null);
      notify("会话已重命名。", "success");
    } catch (error) {
      notify(
        `重命名失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const forkThreadTarget = async (target: ThreadRecord | null) => {
    if (!target || target.ephemeral) {
      return;
    }
    try {
      const forked = await window.codexDesktop.forkThread(target.id);
      setThreads((current) => [forked, ...current.filter((item) => item.id !== forked.id)]);
      stickToBottomRef.current = true;
      selectedThreadIdRef.current = forked.id;
      setSelectedThreadId(forked.id);
      setThread(forked);
      threadRef.current = forked;
      setSelectedThreadArchived(false);
      notify("已从当前会话分叉新会话。", "success");
    } catch (error) {
      notify(
        `分叉失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const handleFork = async () => forkThreadTarget(threadRef.current);

  const archiveThreadTarget = async (target: ThreadRecord | null, archived: boolean) => {
    if (!target || target.ephemeral) {
      return;
    }
    try {
      if (archived) {
        await window.codexDesktop.unarchiveThread(target.id);
        if (selectedThreadIdRef.current === target.id) {
          setSelectedThreadArchived(false);
        }
        notify("会话已恢复到活动列表。", "success");
      } else {
        await window.codexDesktop.archiveThread(target.id);
        notify("会话已归档。", "success");
        if (selectedThreadIdRef.current === target.id) {
          selectedThreadIdRef.current = null;
          setSelectedThreadId(null);
          setThread(null);
          threadRef.current = null;
        }
      }
      await loadThreads();
    } catch (error) {
      notify(
        `${archived ? "恢复" : "归档"}失败：${
          error instanceof Error ? error.message : String(error)
        }`,
        "error",
      );
    }
  };

  const handleArchiveToggle = async () =>
    archiveThreadTarget(threadRef.current, selectedThreadArchived);

  const handleRestoreSelectedThread = async () => {
    const current = threadRef.current;
    if (!current || restoringArchived) {
      return;
    }
    setRestoringArchived(true);
    try {
      await window.codexDesktop.unarchiveThread(current.id);
      setSelectedThreadArchived(false);
      if (showArchivedRef.current) {
        showArchivedRef.current = false;
        setShowArchived(false);
      }
      notify("对话已恢复，可以继续发送消息。", "success");
      await loadThreads();
    } catch (error) {
      notify(
        `恢复会话失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    } finally {
      setRestoringArchived(false);
    }
  };

  const confirmDelete = async () => {
    if (modal?.type !== "delete") {
      return;
    }
    try {
      await window.codexDesktop.deleteThread(modal.threadId);
      setThreads((current) => current.filter((item) => item.id !== modal.threadId));
      setPinnedThreadIds((current) =>
        current.filter((item) => item !== modal.threadId),
      );
      setCompletionAlerts((current) =>
        current.filter((item) => item.threadId !== modal.threadId),
      );
      if (selectedThreadIdRef.current === modal.threadId) {
        selectedThreadIdRef.current = null;
        setSelectedThreadId(null);
        setThread(null);
        threadRef.current = null;
      }
      setModal(null);
      notify("会话已从官方历史中删除。", "success");
      await loadThreads();
    } catch (error) {
      notify(
        `删除失败：${error instanceof Error ? error.message : String(error)}`,
        "error",
      );
    }
  };

  const handleReconnect = async () => {
    try {
      const status = await window.codexDesktop.reconnect();
      setRuntime(status);
      runtimeRef.current = status;
      setBootError(null);
      if (status.state === "ready") {
        const data = await window.codexDesktop.bootstrap();
        applyBootstrap(data);
        notify("已重新连接官方 Codex App Server。", "success");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setBootError(message);
      notify(`重连失败：${message}`, "error");
    }
  };

  const openApprovalThread = async (threadId: string) => {
    setInspectorCollapsed(false);
    await handleSelectThread(threadId, false);
  };
  focusThreadRef.current = (threadId) => {
    void openApprovalThread(threadId);
  };

  const currentRequests = useMemo(() => {
    if (!selectedThreadId) {
      return requests.filter((request) => !requestThreadId(request));
    }
    return requests.filter((request) => {
      const requestThread = requestThreadId(request);
      return !requestThread || requestThread === selectedThreadId;
    });
  }, [requests, selectedThreadId]);

  const backgroundRequests = useMemo(
    () =>
      requests.filter((request) => {
        const requestThread = requestThreadId(request);
        return Boolean(requestThread && requestThread !== selectedThreadId);
      }),
    [requests, selectedThreadId],
  );
  const firstBackgroundRequest = backgroundRequests[0] ?? null;
  const firstBackgroundThreadId = firstBackgroundRequest
    ? requestThreadId(firstBackgroundRequest)
    : null;
  const firstBackgroundThread =
    (firstBackgroundThreadId && thread?.id === firstBackgroundThreadId
      ? thread
      : threads.find((item) => item.id === firstBackgroundThreadId)) ?? null;

  const activeTurn = activeTurnForThread(thread);
  const activeThreadRunning = Boolean(activeTurn);
  const updateBannerVisible =
    updateState.supported &&
    ["available", "downloading", "downloaded", "installing"].includes(
      updateState.phase,
    ) &&
    updateState.latestVersion !== dismissedUpdateVersion;
  const updateSummary =
    updateNotesSummary(updateState) ||
    updateState.message ||
    "包含新功能与问题修复。";

  if (bootstrapping) {
    return (
      <div className="splash-screen">
        <div className="splash-logo">C</div>
        <h1>Codex CLI Desktop</h1>
        <p>正在定位本机官方 Codex CLI 并连接 App Server...</p>
        <div className="splash-progress">
          <span />
        </div>
        <code>{runtime.binaryPath || "搜索 CODEX_BIN / standalone / npm / PATH"}</code>
      </div>
    );
  }

  if (bootError && models.length === 0 && !thread && projects.length === 0) {
    return (
      <div className="fatal-screen">
        <div className="fatal-card">
          <div className="fatal-card__icon"><AlertTriangle size={26} /></div>
          <h1>无法连接 Codex App Server</h1>
          <p>{bootError}</p>
          <div className="fatal-card__hint">
            <strong>排查建议</strong>
            <span>确认本机已安装官方 @openai/codex，并设置 CODEX_HOME 或 CODEX_BIN。</span>
            <span>Codex CLI Desktop 不会修改或替换已有 CLI 安装与配置。</span>
          </div>
          <button
            type="button"
            className="button button--primary"
            onClick={() => void handleReconnect()}
          >
            <RefreshCw size={15} />
            重新连接
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""} ${
        inspectorCollapsed ? "inspector-collapsed" : ""
      } ${appBackground ? "has-background" : ""} ${
        resizingPanel ? `is-resizing is-resizing-${resizingPanel}` : ""
      }`}
      style={
        {
          "--sidebar-width": `${sidebarWidth}px`,
          "--inspector-width": `${inspectorWidth}px`,
          "--app-background-image": appBackground
            ? `url("${appBackground.url}")`
            : "none",
          "--app-background-opacity": String(backgroundOpacity / 100),
        } as CSSProperties
      }
    >
      {!sidebarCollapsed && (
        <Sidebar
          projects={projects}
          selectedProjectId={selectedProjectId}
          threads={threads}
          searchResults={searchResults}
          searchQuery={searchQuery}
          searching={searching}
          showArchived={showArchived}
          selectedThreadId={selectedThreadId}
          loadingThreads={loadingThreads}
          theme={theme}
          pinnedProjectIds={pinnedProjectIds}
          pinnedThreadIds={pinnedThreadIds}
          approvalRequests={requests}
          completionAlerts={completionAlerts}
          currentThread={thread}
          onSelectProject={handleSelectProject}
          onAddProject={() => void handleAddProject(false)}
          onManageProject={(project) =>
            setModal({
              type: "manageProject",
              projectId: project.id,
              name: project.name,
              root: project.roots[0]?.path ?? "",
              confirmDelete: false,
            })
          }
          onRefreshThreads={() => void loadThreads()}
          onNewThread={() => void handleNewThread()}
          onSelectThread={(threadId) => void handleSelectThread(threadId)}
          onSearchChange={setSearchQuery}
          onToggleArchived={() => setShowArchived((value) => !value)}
          onThemeToggle={() =>
            setTheme((current) => (current === "dark" ? "light" : "dark"))
          }
          onCollapse={() => setSidebarCollapsed(true)}
          onToggleProjectPin={togglePinnedProject}
          onToggleThreadPin={togglePinnedThread}
          onNewThreadInProject={(project) => {
            selectedProjectIdRef.current = project.id;
            setSelectedProjectId(project.id);
            void createThread(project);
          }}
          onRenameThread={openRenameThread}
          onForkThread={(target) => void forkThreadTarget(target)}
          onArchiveThreadToggle={(target, archived) =>
            void archiveThreadTarget(target, archived)
          }
          onDeleteThread={(target) =>
            setModal({
              type: "delete",
              threadId: target.id,
              title: threadTitle(target),
            })
          }
          onRevealPath={(targetPath) => void handleRevealPath(targetPath)}
          onCopyText={(text, label) => void handleCopyText(text, label)}
          onOpenTerminal={(targetPath) => void handleOpenTerminal(targetPath)}
          onOpenApproval={(threadId) => {
            if (threadId) {
              void openApprovalThread(threadId);
            } else {
              setInspectorCollapsed(false);
            }
          }}
          onOpenCompletion={(threadId) => void openApprovalThread(threadId)}
          searchFocusSignal={searchFocusSignal}
        />
      )}

      {!sidebarCollapsed && (
        <div
          className={`resize-handle resize-handle--sidebar ${
            resizingPanel === "sidebar" ? "is-active" : ""
          }`}
          role="separator"
          aria-orientation="vertical"
          aria-label="调整左侧栏宽度"
          title="拖动调整侧栏宽度，双击恢复默认"
          onPointerDown={(event: ReactPointerEvent<HTMLDivElement>) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            setResizingPanel("sidebar");
          }}
          onDoubleClick={() => setSidebarWidth(defaultSidebarWidth())}
        />
      )}

      <div className="main-shell">
        <Topbar
          runtime={runtime}
          thread={thread}
          project={selectedProject}
          models={models}
          selectedModel={selectedModel}
          effort={effort}
          sandbox={sandbox}
          approvalPolicy={approvalPolicy}
          sidebarCollapsed={sidebarCollapsed}
          inspectorCollapsed={inspectorCollapsed}
          pendingCount={requests.length}
          onOpenNextApproval={() => {
            const nextRequest = backgroundRequests[0] ?? requests[0];
            const targetThread = nextRequest ? requestThreadId(nextRequest) : null;
            if (targetThread) {
              void openApprovalThread(targetThread);
            } else {
              setInspectorCollapsed(false);
            }
          }}
          completionCount={completionAlerts.length}
          onOpenNextCompletion={() => {
            const nextCompletion = completionAlerts[0];
            if (nextCompletion) {
              void openApprovalThread(nextCompletion.threadId);
            }
          }}
          threadArchived={selectedThreadArchived}
          onToggleSidebar={() => setSidebarCollapsed((value) => !value)}
          onToggleInspector={() => setInspectorCollapsed((value) => !value)}
          onModelChange={handleModelChange}
          onEffortChange={handleEffortChange}
          onSandboxChange={handleSandboxChange}
          onApprovalChange={handleApprovalPolicyChange}
          onReconnect={() => void handleReconnect()}
          onOpenSettings={() => openSettings()}
          onRename={handleRename}
          onFork={() => void handleFork()}
          onArchive={() => void handleArchiveToggle()}
          onExport={(format) => void handleExportConversation(format)}
          onDelete={() => {
            if (thread) {
              setModal({
                type: "delete",
                threadId: thread.id,
                title: threadTitle(thread),
              });
            }
          }}
        />

        <div className="workspace-layout">
          <main className="conversation-panel">
            {runtime.state !== "ready" && (
              <div className="connection-banner">
                {runtime.state === "reconnecting" || runtime.state === "starting" ? (
                  <LoaderCircle size={15} className="spin" />
                ) : (
                  <AlertTriangle size={15} />
                )}
                <div>
                  <strong>
                    {runtime.state === "reconnecting"
                      ? "App Server 已断开，正在自动重连"
                      : runtime.state === "starting"
                        ? "正在启动 Codex App Server"
                        : "Codex App Server 当前不可用"}
                  </strong>
                  <span>{runtime.error || "已运行的任务会等待连接恢复或被官方内核中断。"}</span>
                </div>
                {runtime.state !== "reconnecting" && runtime.state !== "starting" && (
                  <button
                    type="button"
                    className="button button--small"
                    onClick={() => void handleReconnect()}
                  >
                    <RefreshCw size={13} />
                    重连
                  </button>
                )}
              </div>
            )}

            {backgroundRequests.length > 0 && firstBackgroundThreadId && (
              <div className="approval-attention-bar" role="alert">
                <span className="approval-attention-bar__icon">
                  <ShieldAlert size={19} />
                  <i />
                </span>
                <div className="approval-attention-bar__copy">
                  <strong>
                    {backgroundRequests.length === 1
                      ? "有一项后台操作正在等待你审批"
                      : `${backgroundRequests.length} 项后台操作正在等待你审批`}
                  </strong>
                  <span>
                    《{firstBackgroundThread ? threadTitle(firstBackgroundThread) : "后台对话"}》
                    已暂停，处理前不会继续执行。
                  </span>
                </div>
                <button
                  type="button"
                  className="approval-attention-bar__action"
                  onClick={() => void openApprovalThread(firstBackgroundThreadId)}
                >
                  立即查看
                  <ArrowRight size={15} />
                </button>
              </div>
            )}

            {completionAlerts.length > 0 && (
              <div
                className="approval-attention-bar completion-attention-bar"
                role="status"
              >
                <span className="approval-attention-bar__icon completion-attention-bar__icon">
                  <CheckCircle2 size={19} />
                </span>
                <div className="approval-attention-bar__copy">
                  <strong>
                    {completionAlerts.length === 1
                      ? "有一个后台对话已完成"
                      : `${completionAlerts.length} 个后台对话已完成`}
                  </strong>
                  <span>
                    《{completionAlerts[0].title}》已完成，点击查看结果。
                    {completionAlerts.length > 1
                      ? ` 另有 ${completionAlerts.length - 1} 个已完成对话。`
                      : ""}
                  </span>
                </div>
                <button
                  type="button"
                  className="approval-attention-bar__action completion-attention-bar__action"
                  onClick={() => void openApprovalThread(completionAlerts[0].threadId)}
                >
                  查看结果
                  <ArrowRight size={15} />
                </button>
              </div>
            )}

            {updateBannerVisible && (
              <div
                className={`update-banner update-banner--${updateState.phase}`}
                role="status"
              >
                <span className="update-banner__icon">
                  {updateState.phase === "downloaded" ? (
                    <CheckCircle2 size={19} />
                  ) : updateState.phase === "downloading" ||
                    updateState.phase === "installing" ? (
                    <LoaderCircle size={19} className="spin" />
                  ) : (
                    <RefreshCw size={19} />
                  )}
                </span>
                <div className="update-banner__copy">
                  <strong>{updateBannerTitle(updateState)}</strong>
                  <span>{updateSummary}</span>
                  {updateState.phase === "downloading" && (
                    <div
                      className="update-banner__progress"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={updateState.progressPercent ?? undefined}
                    >
                      <i
                        style={{
                          width: `${updateState.progressPercent ?? 8}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
                {updateState.phase === "available" && (
                  <>
                    <button
                      type="button"
                      className="update-banner__button"
                      onClick={() => openSettings("updates")}
                    >
                      查看说明
                    </button>
                    <button
                      type="button"
                      className="button button--primary button--small"
                      onClick={() => void handleDownloadUpdate()}
                    >
                      下载更新
                    </button>
                    <button
                      type="button"
                      className="icon-button icon-button--small"
                      onClick={dismissUpdateBanner}
                      aria-label="稍后提醒更新"
                      title="稍后提醒"
                    >
                      <X size={14} />
                    </button>
                  </>
                )}
                {updateState.phase === "downloaded" && (
                  <>
                    <button
                      type="button"
                      className="button button--primary button--small"
                      onClick={() => void handleInstallUpdate()}
                    >
                      立即重启并安装
                    </button>
                    <button
                      type="button"
                      className="icon-button icon-button--small"
                      onClick={dismissUpdateBanner}
                      aria-label="稍后安装更新"
                      title="稍后安装"
                    >
                      <X size={14} />
                    </button>
                  </>
                )}
              </div>
            )}

            <div
              className="conversation-scroll"
              ref={conversationScrollRef}
              onScroll={(event) => {
                const element = event.currentTarget;
                stickToBottomRef.current =
                  element.scrollHeight - element.scrollTop - element.clientHeight <
                  64;
              }}
            >
              {threadLoading ? (
                <div className="thread-loading-screen">
                  <LoaderCircle size={22} className="spin" />
                  <span>读取官方会话历史...</span>
                </div>
              ) : threadError ? (
                <div className="thread-error-screen">
                  <AlertTriangle size={22} />
                  <strong>无法读取该会话</strong>
                  <p>{threadError}</p>
                  <button
                    type="button"
                    className="button button--small"
                    onClick={() => void loadSelectedThread()}
                  >
                    <RefreshCw size={13} />
                    重试
                  </button>
                </div>
              ) : (
                <ConversationView
                  thread={thread}
                  optimisticMessage={optimisticMessage}
                />
              )}
            </div>

            <div className="conversation-bottom">
              {selectedThreadArchived && thread && (
                <div className="archived-composer-guard" role="status">
                  <span className="archived-composer-guard__icon">
                    <ArchiveRestore size={19} />
                  </span>
                  <div className="archived-composer-guard__copy">
                    <strong>该对话已归档</strong>
                    <span>
                      恢复后才能继续发送消息；历史记录与项目文件不会受到影响。
                    </span>
                  </div>
                  <button
                    type="button"
                    className="button button--primary"
                    onClick={() => void handleRestoreSelectedThread()}
                    disabled={restoringArchived}
                  >
                    {restoringArchived ? (
                      <LoaderCircle size={14} className="spin" />
                    ) : (
                      <ArchiveRestore size={14} />
                    )}
                    {restoringArchived ? "正在恢复..." : "恢复会话并继续"}
                  </button>
                </div>
              )}
              {currentRequests.length > 0 && (
                <ApprovalCenter
                  requests={currentRequests}
                  thread={thread}
                  onRespond={(id, response) =>
                    void handleRespondServerRequest(id, response)
                  }
                />
              )}
              <Composer
                disabled={
                  runtime.state !== "ready" ||
                  sending ||
                  creatingThread ||
                  selectedThreadArchived ||
                  restoringArchived
                }
                activeTurnId={activeTurn?.id ?? null}
                running={activeThreadRunning || creatingThread}
                placeholder={
                  selectedThreadArchived
                    ? "该对话已归档，恢复会话后才能继续发送消息..."
                    : projects.length === 0
                    ? "请先添加本地项目，然后向 Codex 描述任务..."
                    : thread
                      ? "向 Codex 描述下一步任务..."
                      : "输入任务，将自动创建新会话并发送..."
                }
                onSend={handleSend}
                onInterrupt={() => void handleInterrupt()}
              />
            </div>
          </main>

          {!inspectorCollapsed && (
            <div
              className={`resize-handle resize-handle--inspector ${
                resizingPanel === "inspector" ? "is-active" : ""
              }`}
              role="separator"
              aria-orientation="vertical"
              aria-label="调整右侧面板宽度"
              title="拖动调整 Inspector 宽度，双击恢复默认"
              onPointerDown={(event: ReactPointerEvent<HTMLDivElement>) => {
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                setResizingPanel("inspector");
              }}
              onDoubleClick={() => setInspectorWidth(defaultInspectorWidth())}
            />
          )}

          {!inspectorCollapsed && (
            <InspectorPanel
              workspacePath={currentWorkspacePath}
              thread={thread}
              events={events}
              requests={requests}
              turnDiffs={turnDiffs}
              refreshKey={workspaceRefreshKey}
              onRespond={(id, response) =>
                void handleRespondServerRequest(id, response)
              }
              onOpenSettings={() => openSettings()}
              onOpenExternalTerminal={(path) => void handleOpenTerminal(path)}
            />
          )}
        </div>
      </div>

      {settingsOpen && (
        <SettingsCenter
          initialTab={settingsInitialTab}
          runtime={runtime}
          models={models}
          workspacePath={currentWorkspacePath}
          activeThreadId={thread?.id ?? null}
          theme={theme}
          accentColor={accentColor}
          appBackgroundUrl={appBackground?.url ?? null}
          backgroundFileName={appBackground?.fileName ?? null}
          backgroundBusy={backgroundBusy}
          backgroundMessage={backgroundMessage}
          backgroundOpacity={backgroundOpacity}
          notificationPreferences={notificationPreferences}
          updateState={updateState}
          onThemeChange={setTheme}
          onAccentColorChange={(color) => {
            const normalized = normalizeHexColor(color);
            if (normalized) {
              setAccentColor(normalized);
            }
          }}
          onChooseBackground={() => void handleChooseBackground()}
          onExtractBackgroundAccent={() => void handleExtractBackgroundAccent()}
          onRemoveBackground={() => void handleRemoveBackground()}
          onBackgroundOpacityChange={setBackgroundOpacity}
          onNotificationPreferenceChange={setNotificationPreferences}
          onCheckForUpdates={() => void handleCheckForUpdates()}
          onDownloadUpdate={() => void handleDownloadUpdate()}
          onInstallUpdate={() => void handleInstallUpdate()}
          onClose={() => setSettingsOpen(false)}
          onRuntimeRefresh={async () => {
            const status = await window.codexDesktop.getRuntimeStatus();
            setRuntime(status);
            runtimeRef.current = status;
          }}
        />
      )}

      {modal && (
        <div
          className="modal-backdrop modal-backdrop--small"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setModal(null);
            }
          }}
        >
          <div className="dialog-card" role="dialog" aria-modal="true">
            {modal.type === "addProject" && (
              <>
                <div className="dialog-card__icon"><FolderPlus size={20} /></div>
                <h2>添加本地项目</h2>
                <p>项目记录将写入官方 Codex App Server，原始目录与代码不会被修改。</p>
                <label className="field">
                  <span>项目名称</span>
                  <input
                    autoFocus
                    value={modal.name}
                    onChange={(event) =>
                      setModal({ ...modal, name: event.target.value })
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        void confirmAddProject();
                      }
                    }}
                  />
                </label>
                <label className="field">
                  <span>工作目录</span>
                  <code>{modal.path}</code>
                </label>
                <div className="dialog-card__actions">
                  <button type="button" className="button" onClick={() => setModal(null)}>
                    取消
                  </button>
                  <button
                    type="button"
                    className="button button--primary"
                    onClick={() => void confirmAddProject()}
                  >
                    添加项目
                  </button>
                </div>
              </>
            )}
            {modal.type === "rename" && (
              <>
                <h2>重命名会话</h2>
                <p>名称会通过官方 thread/name/set 写入 Codex 会话历史。</p>
                <label className="field">
                  <span>会话名称</span>
                  <input
                    autoFocus
                    value={modal.name}
                    onChange={(event) =>
                      setModal({ ...modal, name: event.target.value })
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        void confirmRename();
                      }
                    }}
                  />
                </label>
                <div className="dialog-card__actions">
                  <button type="button" className="button" onClick={() => setModal(null)}>
                    取消
                  </button>
                  <button
                    type="button"
                    className="button button--primary"
                    onClick={() => void confirmRename()}
                  >
                    保存名称
                  </button>
                </div>
              </>
            )}
            {modal.type === "manageProject" && (
              <>
                <div className="dialog-card__icon"><FolderPlus size={20} /></div>
                <h2>{modal.confirmDelete ? "移除项目记录？" : "管理项目"}</h2>
                {modal.confirmDelete ? (
                  <p>
                    此操作只会删除官方 App Server 中的项目记录，不会删除本地目录、源码或已有的官方会话历史。
                  </p>
                ) : (
                  <>
                    <p>重命名仅更新官方项目记录，不会重命名或移动本地目录。</p>
                    <label className="field">
                      <span>项目名称</span>
                      <input
                        autoFocus
                        value={modal.name}
                        onChange={(event) =>
                          setModal({ ...modal, name: event.target.value })
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            void confirmManageProject();
                          }
                        }}
                      />
                    </label>
                    <label className="field">
                      <span>项目根目录</span>
                      <code>{modal.root}</code>
                    </label>
                  </>
                )}
                <div className="dialog-card__actions dialog-card__actions--split">
                  {modal.confirmDelete ? (
                    <>
                      <button
                        type="button"
                        className="button"
                        onClick={() => setModal({ ...modal, confirmDelete: false })}
                      >
                        返回
                      </button>
                      <button
                        type="button"
                        className="button button--danger-solid"
                        onClick={() => void confirmDeleteProject()}
                      >
                        确认移除
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="button button--danger"
                        onClick={() => setModal({ ...modal, confirmDelete: true })}
                      >
                        移除项目
                      </button>
                      <span className="dialog-card__spacer" />
                      <button type="button" className="button" onClick={() => setModal(null)}>
                        取消
                      </button>
                      <button
                        type="button"
                        className="button button--primary"
                        onClick={() => void confirmManageProject()}
                      >
                        保存名称
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
            {modal.type === "delete" && (
              <>
                <div className="dialog-card__icon dialog-card__icon--danger">
                  <AlertTriangle size={21} />
                </div>
                <h2>永久删除会话？</h2>
                <p>
                  《{shortPath(modal.title, 56)}》将从本机官方 Codex 历史中永久删除，且无法在应用内恢复。
                </p>
                <div className="dialog-card__actions">
                  <button type="button" className="button" onClick={() => setModal(null)}>
                    取消
                  </button>
                  <button
                    type="button"
                    className="button button--danger-solid"
                    onClick={() => void confirmDelete()}
                  >
                    永久删除
                  </button>
                </div>
              </>
            )}
            {modal.type === "confirmSandbox" && (
              <>
                <div className="dialog-card__icon dialog-card__icon--danger">
                  <AlertTriangle size={21} />
                </div>
                <h2>启用完全访问沙箱？</h2>
                <p>
                  danger-full-access 允许命令访问工作区之外的系统资源。Codex 仍会按当前官方审批策略请求确认，但这是高风险配置。
                </p>
                <div className="dialog-card__actions">
                  <button type="button" className="button" onClick={() => setModal(null)}>
                    保持当前沙箱
                  </button>
                  <button
                    type="button"
                    className="button button--danger-solid"
                    onClick={() => {
                      const mode = modal.mode;
                      setModal(null);
                      applySandboxChange(mode);
                    }}
                  >
                    启用完全访问
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {newYearCampaign && (
        <NewYearDialog
          campaign={newYearCampaign}
          onDismiss={dismissNewYearCampaign}
        />
      )}

      <div className="toast-stack" aria-live="polite">
        {toasts.map((toast) => (
          <div className={`toast toast--${toast.tone}`} key={toast.id}>
            {toast.tone === "success" ? (
              <CheckCircle2 size={16} />
            ) : toast.tone === "error" ? (
              <XCircle size={16} />
            ) : (
              <Info size={16} />
            )}
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() =>
                setToasts((current) =>
                  current.filter((item) => item.id !== toast.id),
                )
              }
              aria-label="关闭通知"
            >
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
