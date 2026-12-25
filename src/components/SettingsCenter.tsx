import {
  BellRing,
  Blocks,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Cpu,
  FileCog,
  FolderOpen,
  ImagePlus,
  KeyRound,
  ListTree,
  LoaderCircle,
  LogIn,
  LogOut,
  Logs,
  Moon,
  Package,
  Palette,
  Pipette,
  Puzzle,
  RefreshCw,
  RotateCcw,
  ServerCog,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type {
  ConfigWriteInput,
  DiagnosticsSnapshot,
  ModelOption,
  NotificationPreferences,
  RuntimeStatus,
  SettingsSnapshot,
  UpdateState,
} from "../shared/contracts";
import {
  formatClock,
  formatTimestamp,
  prettyJson,
  shortPath,
} from "../lib/format";
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT_HEX,
  normalizeHexColor,
  type ThemeMode,
} from "../lib/accentColor";
import {
  formatUpdateBytes,
  updateBannerTitle,
  updatePhaseLabel,
} from "../lib/updatePresentation";

type SettingsTab =
  | "overview"
  | "updates"
  | "appearance"
  | "account"
  | "config"
  | "mcp"
  | "skills"
  | "plugins"
  | "features"
  | "diagnostics";

const TABS: Array<{ id: SettingsTab; label: string; icon: ReactNode }> = [
  { id: "overview", label: "常规与默认值", icon: <Settings2 size={15} /> },
  { id: "updates", label: "版本与更新", icon: <RefreshCw size={15} /> },
  { id: "appearance", label: "主题与主题色", icon: <Palette size={15} /> },
  { id: "account", label: "账户与认证", icon: <KeyRound size={15} /> },
  { id: "config", label: "配置与 Profiles", icon: <FileCog size={15} /> },
  { id: "mcp", label: "MCP Servers", icon: <ServerCog size={15} /> },
  { id: "skills", label: "Skills", icon: <Sparkles size={15} /> },
  { id: "plugins", label: "Plugins", icon: <Puzzle size={15} /> },
  { id: "features", label: "功能开关", icon: <Blocks size={15} /> },
  { id: "diagnostics", label: "诊断与日志", icon: <Logs size={15} /> },
];

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function formatUpdateDate(value: string | null): string {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatUpdateCheckTime(value: number | null): string {
  if (!value) {
    return "尚未检查";
  }
  return new Date(value).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function AccountSummary({ snapshot }: { snapshot: SettingsSnapshot | null }) {
  const account = snapshot?.account.account;
  if (!account) {
    return (
      <div className="settings-card settings-card--warning">
        <div className="settings-card__heading">
          <KeyRound size={18} />
          <div>
            <h3>未检测到 Codex 认证信息</h3>
            <p>当前官方 App Server 没有返回已登录账户。请先在本机 Codex CLI 中完成登录。</p>
          </div>
        </div>
        <div className="settings-code-hint">
          <span>终端登录命令</span>
          <code>codex login</code>
        </div>
        <p className="settings-note">
          为保护认证安全，Codex CLI Desktop 不读取、不复制、不在界面展示 token 或 auth.json 内容。
        </p>
      </div>
    );
  }
  if (account.type === "chatgpt") {
    return (
      <div className="settings-card">
        <div className="settings-card__heading">
          <CheckCircle2 size={18} className="text-success" />
          <div>
            <h3>ChatGPT 账户已连接</h3>
            <p>认证由本机官方 Codex CLI 管理。</p>
          </div>
        </div>
        <dl className="context-list">
          <div><dt>邮箱</dt><dd>{account.email || "未提供"}</dd></div>
          <div><dt>套餐</dt><dd>{account.planType}</dd></div>
          <div><dt>Workspace</dt><dd>{account.workspaceName || "默认"}</dd></div>
          <div><dt>User ID</dt><dd className="mono">{snapshot?.account.userId || "未提供"}</dd></div>
        </dl>
      </div>
    );
  }
  if (account.type === "apiKey") {
    return (
      <div className="settings-card">
        <div className="settings-card__heading">
          <CheckCircle2 size={18} className="text-success" />
          <div>
            <h3>API Key 认证</h3>
            <p>官方 Codex CLI 已检测到 API Key 认证；密钥不会发送到渲染进程。</p>
          </div>
        </div>
      </div>
    );
  }
  if (account.type === "amazonBedrock") {
    return (
      <div className="settings-card">
        <div className="settings-card__heading">
          <CheckCircle2 size={18} className="text-success" />
          <div>
            <h3>Amazon Bedrock</h3>
            <p>
              {account.usesCodexManagedCredentials
                ? "使用 Codex 托管凭据。"
                : "使用外部 Bedrock 凭据。"}
            </p>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="settings-card">
      <div className="settings-card__heading">
        <CheckCircle2 size={18} className="text-success" />
        <div>
          <h3>GCP 认证</h3>
          <p>官方 Codex CLI 已配置 GCP 认证。</p>
        </div>
      </div>
    </div>
  );
}

function SettingsLoading({ label = "读取官方设置..." }: { label?: string }) {
  return (
    <div className="settings-loading">
      <LoaderCircle size={18} className="spin" />
      {label}
    </div>
  );
}

function UpdateReleaseNotesView({ notes }: { notes: string }) {
  const plainText = (value: string) =>
    value
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .trim();
  const lines = notes.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length === 0) {
    return (
      <div className="update-release-notes__body is-empty">
        发布后，GitHub Release 正文中的更新摘要会显示在这里。
      </div>
    );
  }
  return (
    <div className="update-release-notes__body">
      {lines.map((line, index) => {
        const heading = line.match(/^#{1,6}\s+(.+)$/);
        if (heading) {
          return (
            <strong className="update-release-notes__title" key={index}>
              {plainText(heading[1])}
            </strong>
          );
        }
        const bullet = line.match(/^[-*+]\s+(.+)$/);
        if (bullet) {
          return (
            <span className="update-release-notes__item" key={index}>
              <i aria-hidden="true" />
              {plainText(bullet[1])}
            </span>
          );
        }
        return (
          <p className="update-release-notes__paragraph" key={index}>
            {plainText(line)}
          </p>
        );
      })}
    </div>
  );
}

export function SettingsCenter({
  initialTab = "overview",
  runtime,
  models,
  workspacePath,
  theme,
  accentColor,
  appBackgroundUrl,
  backgroundFileName,
  backgroundBusy,
  backgroundMessage,
  backgroundOpacity,
  notificationPreferences,
  updateState,
  onThemeChange,
  onAccentColorChange,
  onChooseBackground,
  onExtractBackgroundAccent,
  onRemoveBackground,
  onBackgroundOpacityChange,
  onNotificationPreferenceChange,
  onCheckForUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onClose,
  onRuntimeRefresh,
}: {
  initialTab?: "overview" | "updates";
  runtime: RuntimeStatus;
  models: ModelOption[];
  workspacePath: string | null;
  theme: ThemeMode;
  accentColor: string;
  appBackgroundUrl: string | null;
  backgroundFileName: string | null;
  backgroundBusy: boolean;
  backgroundMessage: string | null;
  backgroundOpacity: number;
  notificationPreferences: NotificationPreferences;
  updateState: UpdateState;
  onThemeChange: (theme: ThemeMode) => void;
  onAccentColorChange: (color: string) => void;
  onChooseBackground: () => void;
  onExtractBackgroundAccent: () => void;
  onRemoveBackground: () => void;
  onBackgroundOpacityChange: (opacity: number) => void;
  onNotificationPreferenceChange: (preferences: NotificationPreferences) => void;
  onCheckForUpdates: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
  onClose: () => void;
  onRuntimeRefresh: () => Promise<void>;
}) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [snapshot, setSnapshot] = useState<SettingsSnapshot | null>(null);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [diagnosticsLoading, setDiagnosticsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [loginState, setLoginState] = useState<{
    status: "idle" | "pending" | "success" | "error";
    loginId?: string;
    authUrl?: string;
    message?: string;
  }>({ status: "idle" });
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [accentInput, setAccentInput] = useState(accentColor.toUpperCase());
  const [accentError, setAccentError] = useState<string | null>(null);

  const [defaultModel, setDefaultModel] = useState("");
  const [defaultEffort, setDefaultEffort] = useState("");
  const [defaultApproval, setDefaultApproval] = useState("on-request");
  const [defaultSandbox, setDefaultSandbox] = useState("workspace-write");

  const applySnapshot = (nextSnapshot: SettingsSnapshot) => {
    setSnapshot(nextSnapshot);
    const config = nextSnapshot.config.config;
    setDefaultModel(stringValue(config.model));
    setDefaultEffort(
      stringValue(config.model_reasoning_effort, stringValue(config.model_reasoning_summary)),
    );
    setDefaultApproval(
      typeof config.approval_policy === "string" ? config.approval_policy : "on-request",
    );
    setDefaultSandbox(
      typeof config.sandbox_mode === "string" ? config.sandbox_mode : "workspace-write",
    );
  };

  const loadSettings = async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await window.codexDesktop.getSettingsSnapshot(workspacePath);
      applySnapshot(next);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspacePath]);

  useEffect(() => {
    setAccentInput(accentColor.toUpperCase());
    setAccentError(null);
  }, [accentColor]);

  useEffect(() => {
    return window.codexDesktop.onNotification((event) => {
      if (event.method !== "account/login/completed") {
        return;
      }
      const success = Boolean(event.params.success);
      const error = typeof event.params.error === "string" ? event.params.error : null;
      setLoginState((current) => ({
        ...current,
        status: success ? "success" : "error",
        message: success ? "ChatGPT 账户登录成功。" : error || "浏览器登录未完成。",
      }));
      if (success) {
        void loadSettings();
        void onRuntimeRefresh();
      }
    });
    // The modal is short-lived; subscription only depends on the stable preload bridge.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (tab !== "diagnostics" || diagnostics) {
      return;
    }
    setDiagnosticsLoading(true);
    void window.codexDesktop
      .getDiagnostics()
      .then(setDiagnostics)
      .catch((loadError) => {
        setError(loadError instanceof Error ? loadError.message : String(loadError));
      })
      .finally(() => setDiagnosticsLoading(false));
  }, [tab, diagnostics]);

  const selectedModelOption = models.find((model) => model.model === defaultModel);
  const effortOptions =
    selectedModelOption?.supportedReasoningEfforts.map((option) => option.reasoningEffort) ??
    ["low", "medium", "high", "xhigh"];
  const originalConfig = snapshot?.config.config ?? {};

  const pendingWrites: ConfigWriteInput[] = useMemo(() => {
    const writes: ConfigWriteInput[] = [];
    if (defaultModel !== stringValue(originalConfig.model)) {
      writes.push({ keyPath: "model", value: defaultModel, mergeStrategy: "replace" });
    }
    if (defaultEffort !== stringValue(originalConfig.model_reasoning_effort)) {
      writes.push({
        keyPath: "model_reasoning_effort",
        value: defaultEffort,
        mergeStrategy: "replace",
      });
    }
    if (defaultApproval !== stringValue(originalConfig.approval_policy)) {
      writes.push({
        keyPath: "approval_policy",
        value: defaultApproval,
        mergeStrategy: "replace",
      });
    }
    if (defaultSandbox !== stringValue(originalConfig.sandbox_mode)) {
      writes.push({
        keyPath: "sandbox_mode",
        value: defaultSandbox,
        mergeStrategy: "replace",
      });
    }
    return writes;
  }, [
    defaultApproval,
    defaultEffort,
    defaultModel,
    defaultSandbox,
    originalConfig.approval_policy,
    originalConfig.model,
    originalConfig.model_reasoning_effort,
    originalConfig.sandbox_mode,
  ]);

  const saveDefaults = async () => {
    if (pendingWrites.length === 0) {
      return;
    }
    setSaving(true);
    setSaveState(null);
    try {
      for (const write of pendingWrites) {
        await window.codexDesktop.writeConfig(write);
      }
      setSaveState({
        tone: "success",
        message: `已通过官方 config/value/write 写入 ${pendingWrites.length} 项默认值。`,
      });
      await loadSettings();
    } catch (saveError) {
      setSaveState({
        tone: "error",
        message: saveError instanceof Error ? saveError.message : String(saveError),
      });
    } finally {
      setSaving(false);
    }
  };

  const applyAccentInput = () => {
    const normalized = normalizeHexColor(accentInput);
    if (!normalized) {
      setAccentError("请输入 3 位或 6 位十六进制色号，例如 #2DD4BF 或 #09F。");
      return;
    }
    setAccentError(null);
    onAccentColorChange(normalized);
    setAccentInput(normalized.toUpperCase());
  };

  const beginChatGptLogin = async () => {
    setConfirmLogout(false);
    setLoginState({ status: "pending", message: "正在向官方 App Server 申请登录地址..." });
    try {
      const result = await window.codexDesktop.startChatGptLogin();
      setLoginState({
        status: "pending",
        loginId: result.loginId,
        authUrl: result.authUrl,
        message: "请在系统浏览器中完成官方 ChatGPT 登录，完成后本页会自动刷新账户状态。",
      });
      await window.codexDesktop.openExternal(result.authUrl);
    } catch (loginError) {
      setLoginState({
        status: "error",
        message: loginError instanceof Error ? loginError.message : String(loginError),
      });
    }
  };

  const cancelPendingLogin = async () => {
    if (loginState.loginId) {
      try {
        await window.codexDesktop.cancelLogin(loginState.loginId);
      } catch {
        // The official flow may already have completed or timed out.
      }
    }
    setLoginState({ status: "idle" });
  };

  const signOut = async () => {
    if (!confirmLogout) {
      setConfirmLogout(true);
      return;
    }
    setSaving(true);
    try {
      await window.codexDesktop.logout();
      setConfirmLogout(false);
      setLoginState({ status: "idle", message: "已退出当前 Codex 账户。" });
      await loadSettings();
      await onRuntimeRefresh();
    } catch (logoutError) {
      setLoginState({
        status: "error",
        message: logoutError instanceof Error ? logoutError.message : String(logoutError),
      });
    } finally {
      setSaving(false);
    }
  };

  const configEntries = snapshot
    ? Object.entries(snapshot.config.config).filter(
        ([, value]) =>
          value !== null && typeof value !== "object" && !Array.isArray(value),
      )
    : [];
  const updateBusy =
    updateState.phase === "checking" ||
    updateState.phase === "downloading" ||
    updateState.phase === "installing";
  const updateCanCheck = updateState.supported && !updateBusy;
  const updateCanDownload =
    updateState.supported &&
    (updateState.phase === "available" ||
      (updateState.phase === "error" &&
        Boolean(updateState.latestVersion)));
  const updateCanInstall =
    updateState.supported && updateState.phase === "downloaded";
  const updateTransferParts = [
    updateState.transferred !== null
      ? `${formatUpdateBytes(updateState.transferred)} ${
          updateState.total !== null
            ? `/ ${formatUpdateBytes(updateState.total)}`
            : ""
        }`.trim()
      : "",
    updateState.bytesPerSecond !== null
      ? `${formatUpdateBytes(updateState.bytesPerSecond)}/s`
      : "",
  ].filter(Boolean);

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) {
        onClose();
      }
    }}>
      <div className="settings-center" role="dialog" aria-modal="true" aria-label="Codex 设置中心">
        <div className="settings-center__header">
          <div>
            <span className="settings-center__eyebrow">Official Codex Configuration</span>
            <h2>Codex 设置中心</h2>
          </div>
          <div className="settings-center__header-actions">
            <button
              type="button"
              className="button button--small"
              onClick={() => {
                void loadSettings();
                setDiagnostics(null);
                void onRuntimeRefresh();
              }}
              disabled={loading}
            >
              <RefreshCw size={14} className={loading ? "spin" : ""} />
              刷新
            </button>
            <button type="button" className="icon-button" onClick={onClose} aria-label="关闭设置">
              <X size={19} />
            </button>
          </div>
        </div>

        <div className="settings-center__body">
          <nav className="settings-nav" aria-label="设置分类">
            {TABS.map((item) => (
              <button
                type="button"
                key={item.id}
                className={tab === item.id ? "is-active" : ""}
                onClick={() => setTab(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <main className="settings-content">
            {loading && !snapshot && tab !== "updates" && <SettingsLoading />}
            {error && <div className="settings-alert settings-alert--error">{error}</div>}
            {snapshot && snapshot.warnings.length > 0 && (
              <details className="settings-alert settings-alert--warning">
                <summary>
                  <CircleAlert size={15} />
                  部分官方接口返回警告（{snapshot.warnings.length}）
                </summary>
                <ul>
                  {snapshot.warnings.map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                </ul>
              </details>
            )}

            {tab === "updates" && (
              <>
                <section className="settings-hero">
                  <div className="settings-hero__icon"><Package size={23} /></div>
                  <div>
                    <h3>GitHub 一键更新</h3>
                    <p>
                      应用会连接 GitHub Releases 检查正式版本。更新不会在后台自动下载；只有点击“下载并更新”后才会开始传输，并在安装前安全停止 Codex App Server。
                    </p>
                  </div>
                </section>

                <section className="settings-card update-settings-card">
                  <div className="settings-card__heading">
                    <RefreshCw size={17} />
                    <div>
                      <h3>{updateBannerTitle(updateState)}</h3>
                      <p>
                        当前状态：{updatePhaseLabel(updateState)}
                        {updateState.checkedAt
                          ? ` · 最近检查 ${formatUpdateCheckTime(updateState.checkedAt)}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <dl className="context-list update-settings-card__meta">
                    <div>
                      <dt>当前版本</dt>
                      <dd className="mono">v{updateState.currentVersion || "—"}</dd>
                    </div>
                    <div>
                      <dt>最新版本</dt>
                      <dd className="mono">
                        {updateState.latestVersion
                          ? `v${updateState.latestVersion}`
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt>发布日期</dt>
                      <dd>{formatUpdateDate(updateState.releaseDate)}</dd>
                    </div>
                    <div>
                      <dt>检查通道</dt>
                      <dd>GitHub Releases · 稳定版</dd>
                    </div>
                  </dl>

                  {updateState.message && (
                    <div
                      className={`settings-alert ${
                        updateState.phase === "error"
                          ? "settings-alert--error"
                          : updateState.phase === "available" ||
                              updateState.phase === "downloaded"
                            ? "settings-alert--success"
                            : "settings-alert--warning"
                      }`}
                    >
                      {updateState.phase === "error" ? (
                        <XCircle size={15} />
                      ) : updateState.phase === "available" ||
                        updateState.phase === "downloaded" ? (
                        <CheckCircle2 size={15} />
                      ) : (
                        <CircleAlert size={15} />
                      )}
                      {updateState.message}
                    </div>
                  )}

                  {updateState.phase === "downloading" && (
                    <div className="update-download-progress">
                      <div className="update-download-progress__copy">
                        <span>
                          {updateState.progressPercent === null
                            ? "正在准备下载..."
                            : `${updateState.progressPercent.toFixed(0)}%`}
                        </span>
                        <span>{updateTransferParts.join(" · ")}</span>
                      </div>
                      <div
                        className="update-download-progress__track"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={
                          updateState.progressPercent ?? undefined
                        }
                      >
                        <i
                          style={{
                            width: `${updateState.progressPercent ?? 6}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="update-release-notes">
                    <div className="update-release-notes__heading">
                      <strong>更新功能简介</strong>
                      {updateState.releaseName && (
                        <span>{updateState.releaseName}</span>
                      )}
                    </div>
                    <UpdateReleaseNotesView notes={updateState.releaseNotes} />
                  </div>

                  <div className="update-settings-card__actions">
                    <button
                      type="button"
                      className="button"
                      disabled={!updateCanCheck}
                      onClick={onCheckForUpdates}
                    >
                      <RefreshCw
                        size={14}
                        className={
                          updateState.phase === "checking" ? "spin" : ""
                        }
                      />
                      {updateState.phase === "checking"
                        ? "正在检查..."
                        : "检查更新"}
                    </button>
                    {updateCanDownload && (
                      <button
                        type="button"
                        className="button button--primary"
                        onClick={onDownloadUpdate}
                      >
                        <Package size={14} />
                        下载并更新
                      </button>
                    )}
                    {updateCanInstall && (
                      <button
                        type="button"
                        className="button button--primary"
                        onClick={onInstallUpdate}
                      >
                        <RefreshCw size={14} />
                        立即重启并安装
                      </button>
                    )}
                    {updateState.phase === "installing" && (
                      <span className="update-settings-card__installing">
                        <LoaderCircle size={14} className="spin" />
                        正在关闭服务并启动安装器...
                      </span>
                    )}
                  </div>

                  <p className="settings-note">
                    更新只会替换应用安装目录中的程序文件，不会修改你的 Codex 登录、配置、会话、项目文件、主题或背景图。下载更新不会在后台自动开始。
                  </p>
                </section>
              </>
            )}

            {tab === "overview" && snapshot && (
              <>
                <section className="settings-hero">
                  <div className="settings-hero__icon"><Cpu size={23} /></div>
                  <div>
                    <h3>官方默认配置</h3>
                    <p>
                      以下设置会通过 App Server 的 config/value/write 写入官方 config.toml，不会创建冲突的私有配置。
                    </p>
                  </div>
                </section>
                <div className="settings-form-grid">
                  <label>
                    <span>默认模型</span>
                    <select value={defaultModel} onChange={(event) => setDefaultModel(event.target.value)}>
                      <option value="">使用 Codex 内置默认</option>
                      {models.map((model) => (
                        <option value={model.model} key={model.id}>
                          {model.displayName || model.model}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>默认推理强度</span>
                    <select value={defaultEffort} onChange={(event) => setDefaultEffort(event.target.value)}>
                      <option value="">使用模型默认</option>
                      {effortOptions.map((option) => <option key={option}>{option}</option>)}
                    </select>
                  </label>
                  <label>
                    <span>默认审批策略</span>
                    <select value={defaultApproval} onChange={(event) => setDefaultApproval(event.target.value)}>
                      <option value="on-request">on-request · 按需审批</option>
                      <option value="untrusted">untrusted · 仅可信命令自动执行</option>
                      <option value="never">never · 不请求审批</option>
                    </select>
                  </label>
                  <label>
                    <span>默认沙箱</span>
                    <select value={defaultSandbox} onChange={(event) => setDefaultSandbox(event.target.value)}>
                      <option value="workspace-write">workspace-write · 工作区可写</option>
                      <option value="read-only">read-only · 只读</option>
                      <option value="danger-full-access">danger-full-access · 完全访问</option>
                    </select>
                  </label>
                </div>
                <div className="settings-save-row">
                  <span>
                    {pendingWrites.length > 0
                      ? `有 ${pendingWrites.length} 项修改尚未保存`
                      : "默认值与官方配置一致"}
                  </span>
                  <button
                    type="button"
                    className="button button--primary"
                    disabled={pendingWrites.length === 0 || saving}
                    onClick={() => void saveDefaults()}
                  >
                    {saving ? <LoaderCircle size={14} className="spin" /> : <FileCog size={14} />}
                    写入官方配置
                  </button>
                </div>
                {saveState && (
                  <div className={`settings-alert settings-alert--${saveState.tone}`}>
                    {saveState.tone === "success" ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                    {saveState.message}
                  </div>
                )}
                <section className="settings-card notification-preferences-card">
                  <div className="settings-card__heading">
                    <BellRing size={17} />
                    <div>
                      <h3>系统通知</h3>
                      <p>
                        当窗口最小化或不在前台时，通过 Windows 系统通知提醒需要处理的事项；应用内横幅与徽标始终生效。
                      </p>
                    </div>
                  </div>
                  <div className="notification-toggle-list">
                    <label className="notification-toggle">
                      <span className="notification-toggle__icon notification-toggle__icon--approval">
                        <ShieldCheck size={17} />
                      </span>
                      <span className="notification-toggle__copy">
                        <strong>审批与输入请求</strong>
                        <span>命令/文件审批、额外权限、用户输入或 MCP elicitation 时通知，并闪烁任务栏。</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={notificationPreferences.approval}
                        onChange={(event) =>
                          onNotificationPreferenceChange({
                            ...notificationPreferences,
                            approval: event.target.checked,
                          })
                        }
                        aria-label="审批与输入请求系统通知"
                      />
                      <span className="notification-switch" aria-hidden="true"><i /></span>
                    </label>
                    <label className="notification-toggle">
                      <span className="notification-toggle__icon notification-toggle__icon--completion">
                        <CheckCircle2 size={17} />
                      </span>
                      <span className="notification-toggle__copy">
                        <strong>后台对话完成</strong>
                        <span>后台对话执行结束时发送通知，点击系统通知或完成横幅可直接查看结果。</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={notificationPreferences.completion}
                        onChange={(event) =>
                          onNotificationPreferenceChange({
                            ...notificationPreferences,
                            completion: event.target.checked,
                          })
                        }
                        aria-label="后台对话完成系统通知"
                      />
                      <span className="notification-switch" aria-hidden="true"><i /></span>
                    </label>
                  </div>
                  <p className="settings-note">
                    通知偏好保存在本机；关闭开关只停用对应的 Windows 系统通知，不会关闭应用内的审批/完成横幅与跳转入口。
                  </p>
                </section>
                <section className="settings-card">
                  <div className="settings-card__heading">
                    <Wrench size={17} />
                    <div>
                      <h3>权限配置</h3>
                      <p>来自官方 permissionProfile/list，可在会话开始时选择内置或自定义权限。</p>
                    </div>
                  </div>
                  <div className="chip-list">
                    {snapshot.permissionProfiles.map((profile) => (
                      <span className={`settings-chip ${profile.allowed ? "" : "is-disabled"}`} key={profile.id} title={profile.description || ""}>
                        <ShieldCheck size={13} />
                        {profile.id}
                      </span>
                    ))}
                    {snapshot.permissionProfiles.length === 0 && <span className="muted">没有返回权限配置</span>}
                  </div>
                </section>
              </>
            )}

            {tab === "appearance" && (
              <>
                <section className="settings-hero">
                  <div className="settings-hero__icon"><Palette size={23} /></div>
                  <div>
                    <h3>外观与主题色</h3>
                    <p>
                      主题色只保存在本机界面偏好中，不写入 Codex 配置。深色和浅色主题会自动校正文字对比度与派生色。
                    </p>
                  </div>
                </section>

                <section className="settings-card background-settings">
                  <div className="settings-card__heading">
                    <ImagePlus size={17} />
                    <div>
                      <h3>背景图与自动配色</h3>
                      <p>
                        上传自己的背景图后，应用会分析图片主色并自动更新主题色；背景图仅保存在本机。
                      </p>
                    </div>
                  </div>
                  <div className="background-settings__body">
                    <div className={`background-thumbnail ${appBackgroundUrl ? "has-image" : ""}`}>
                      {appBackgroundUrl ? (
                        <img src={appBackgroundUrl} alt="当前应用背景图预览" />
                      ) : (
                        <ImagePlus size={30} />
                      )}
                      {appBackgroundUrl && <span>当前背景</span>}
                    </div>
                    <div className="background-settings__copy">
                      <strong>{backgroundFileName || "尚未设置背景图"}</strong>
                      <p>
                        支持 PNG、JPG、GIF、WebP、BMP，最大 16 MB。提取的主题色会经过当前深/浅主题的对比度校正。
                      </p>
                      <div className="background-settings__actions">
                        <button
                          type="button"
                          className="button button--primary"
                          onClick={onChooseBackground}
                          disabled={backgroundBusy}
                        >
                          {backgroundBusy ? (
                            <LoaderCircle size={14} className="spin" />
                          ) : (
                            <ImagePlus size={14} />
                          )}
                          {appBackgroundUrl ? "更换背景图" : "选择背景图"}
                        </button>
                        {appBackgroundUrl && (
                          <>
                            <button
                              type="button"
                              className="button"
                              onClick={onExtractBackgroundAccent}
                              disabled={backgroundBusy}
                            >
                              <Pipette size={14} />
                              重新提取主题色
                            </button>
                            <button
                              type="button"
                              className="button button--danger"
                              onClick={onRemoveBackground}
                              disabled={backgroundBusy}
                            >
                              <Trash2 size={14} />
                              移除背景
                            </button>
                          </>
                        )}
                      </div>
                      {backgroundMessage && (
                        <div className="background-settings__status">
                          {backgroundBusy && <LoaderCircle size={13} className="spin" />}
                          <span>{backgroundMessage}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div
                    className={`background-opacity-control ${
                      appBackgroundUrl ? "" : "is-disabled"
                    }`}
                  >
                    <div className="background-opacity-control__heading">
                      <span>
                        <strong>背景图可见度（不透明度）</strong>
                        <small>数值越高，背景图越清晰；数值越低，背景图越透明。</small>
                      </span>
                      <output>{backgroundOpacity}%</output>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={backgroundOpacity}
                      disabled={!appBackgroundUrl}
                      onChange={(event) =>
                        onBackgroundOpacityChange(Number(event.target.value))
                      }
                      aria-label="背景图可见度"
                      style={{
                        background: `linear-gradient(90deg, var(--accent) 0%, var(--accent) ${backgroundOpacity}%, var(--panel-3) ${backgroundOpacity}%, var(--panel-3) 100%)`,
                      }}
                    />
                    <div className="background-opacity-control__scale">
                      <span>0% · 完全透明</span>
                      <span>50%</span>
                      <span>100% · 完全清晰</span>
                    </div>
                  </div>
                </section>

                <section className="settings-card">
                  <div className="settings-card__heading">
                    {theme === "dark" ? <Moon size={17} /> : <Sun size={17} />}
                    <div>
                      <h3>明暗主题</h3>
                      <p>选择整体界面风格，主题色会在两种模式下分别保持可读性。</p>
                    </div>
                  </div>
                  <div className="theme-choice-grid">
                    <button
                      type="button"
                      className={`theme-choice ${theme === "dark" ? "is-active" : ""}`}
                      onClick={() => onThemeChange("dark")}
                      aria-pressed={theme === "dark"}
                    >
                      <span className="theme-choice__preview theme-choice__preview--dark">
                        <i />
                        <b />
                        <em />
                      </span>
                      <span className="theme-choice__copy">
                        <strong><Moon size={14} /> 深色主题</strong>
                        <small>适合长时间编码与低光环境</small>
                      </span>
                      {theme === "dark" && <Check size={16} className="theme-choice__check" />}
                    </button>
                    <button
                      type="button"
                      className={`theme-choice ${theme === "light" ? "is-active" : ""}`}
                      onClick={() => onThemeChange("light")}
                      aria-pressed={theme === "light"}
                    >
                      <span className="theme-choice__preview theme-choice__preview--light">
                        <i />
                        <b />
                        <em />
                      </span>
                      <span className="theme-choice__copy">
                        <strong><Sun size={14} /> 浅色主题</strong>
                        <small>明亮清晰，适合白天与高对比环境</small>
                      </span>
                      {theme === "light" && <Check size={16} className="theme-choice__check" />}
                    </button>
                  </div>
                </section>

                <section className="settings-card accent-customizer">
                  <div className="settings-card__heading">
                    <Pipette size={17} />
                    <div>
                      <h3>自定义主题色</h3>
                      <p>输入十六进制色号，或从下方预选色中快速选择。</p>
                    </div>
                  </div>
                  <div className="accent-input-panel">
                    <div
                      className="accent-current-swatch"
                      style={{ backgroundColor: accentColor }}
                      aria-hidden="true"
                    >
                      <Palette size={25} />
                    </div>
                    <div className="accent-input-panel__form">
                      <label htmlFor="accent-hex-input">十六进制色号</label>
                      <div className={`accent-input-row ${accentError ? "has-error" : ""}`}>
                        <span
                          className="accent-input-preview"
                          style={{ backgroundColor: accentColor }}
                        />
                        <input
                          id="accent-hex-input"
                          className="mono"
                          value={accentInput}
                          onChange={(event) => {
                            setAccentInput(event.target.value.toUpperCase());
                            setAccentError(null);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              applyAccentInput();
                            }
                          }}
                          placeholder="#70A9FF"
                          maxLength={7}
                          spellCheck={false}
                          autoComplete="off"
                          aria-invalid={Boolean(accentError)}
                          aria-describedby="accent-hex-help"
                        />
                        <label
                          className="accent-native-picker"
                          title="使用系统取色器"
                          style={{ backgroundColor: accentColor }}
                        >
                          <Pipette size={15} />
                          <input
                            type="color"
                            value={accentColor}
                            onChange={(event) => {
                              const normalized = normalizeHexColor(event.target.value);
                              if (normalized) {
                                onAccentColorChange(normalized);
                                setAccentInput(normalized.toUpperCase());
                                setAccentError(null);
                              }
                            }}
                            aria-label="使用系统取色器选择主题色"
                          />
                        </label>
                        <button
                          type="button"
                          className="button button--primary"
                          onClick={applyAccentInput}
                        >
                          应用色号
                        </button>
                      </div>
                      <p
                        id="accent-hex-help"
                        className={accentError ? "accent-field-error" : "accent-field-help"}
                        role={accentError ? "alert" : undefined}
                      >
                        {accentError ||
                          "支持 #RGB、#RRGGBB，也可省略 #。例如 #09F、#2DD4BF。"}
                      </p>
                    </div>
                  </div>

                  <div className="accent-section-heading">
                    <span>预选主题色</span>
                    <span className="mono">当前 {accentColor.toUpperCase()}</span>
                  </div>
                  <div className="accent-preset-grid" aria-label="预选主题色">
                    {ACCENT_PRESETS.map((preset) => {
                      const normalized = normalizeHexColor(preset.hex) || preset.hex;
                      const active = normalized === accentColor;
                      return (
                        <button
                          type="button"
                          key={preset.id}
                          className={`accent-preset ${active ? "is-active" : ""}`}
                          onClick={() => {
                            onAccentColorChange(normalized);
                            setAccentInput(normalized.toUpperCase());
                            setAccentError(null);
                          }}
                          aria-pressed={active}
                          title={`${preset.name} ${preset.hex} · ${preset.description}`}
                        >
                          <span
                            className="accent-preset__swatch"
                            style={{ backgroundColor: preset.hex }}
                          >
                            {active && <Check size={15} />}
                          </span>
                          <span className="accent-preset__copy">
                            <strong>{preset.name}</strong>
                            <small className="mono">{preset.hex}</small>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="accent-customizer__footer">
                    <span>{ACCENT_PRESETS.length} 个预选色 · 自动对比度校正</span>
                    <button
                      type="button"
                      className="button button--small"
                      onClick={() => {
                        onAccentColorChange(DEFAULT_ACCENT_HEX);
                        setAccentInput(DEFAULT_ACCENT_HEX.toUpperCase());
                        setAccentError(null);
                      }}
                      disabled={accentColor === DEFAULT_ACCENT_HEX}
                    >
                      <RotateCcw size={13} />
                      恢复默认星云蓝
                    </button>
                  </div>
                </section>

                <section className="settings-card">
                  <div className="settings-card__heading">
                    <Sparkles size={17} />
                    <div>
                      <h3>实时预览</h3>
                      <p>整个工作台会立即应用主题色；输入非法色号不会覆盖当前设置。</p>
                    </div>
                  </div>
                  <div className="accent-preview">
                    <div className="accent-preview__chrome">
                      <span className="accent-preview__dot" />
                      <strong>Codex Desktop</strong>
                      <span className="accent-preview__pill">已连接</span>
                    </div>
                    <div className="accent-preview__body">
                      <div className="accent-preview__icon"><Sparkles size={18} /></div>
                      <div>
                        <strong>主题色已同步到按钮、标签与焦点状态</strong>
                        <p>每个预选色都针对深色与浅色背景计算了可读的强调色和前景色。</p>
                      </div>
                    </div>
                    <div className="accent-preview__actions">
                      <button type="button" className="button button--primary">主要操作</button>
                      <span className="settings-chip">主题色标签</span>
                      <span className="accent-preview__track"><i /></span>
                    </div>
                  </div>
                </section>
              </>
            )}

            {tab === "account" && snapshot && (
              <>
                <AccountSummary snapshot={snapshot} />
                <div className="settings-card">
                  <div className="settings-card__heading">
                    {snapshot.account.account ? <LogOut size={17} /> : <LogIn size={17} />}
                    <div>
                      <h3>
                        {snapshot.account.account ? "账户操作" : "通过官方浏览器流程登录"}
                      </h3>
                      <p>
                        {snapshot.account.account
                          ? "退出登录会调用官方 account/logout，并清除 Codex 管理的当前认证状态。"
                          : "点击后将调用 account/login/start，由 Codex 打开官方 OAuth 登录页并自动接收登录完成通知。"}
                      </p>
                    </div>
                  </div>
                  <div className="account-actions">
                    {snapshot.account.account ? (
                      <button
                        type="button"
                        className={confirmLogout ? "button button--danger-solid" : "button button--danger"}
                        onClick={() => void signOut()}
                        disabled={saving}
                      >
                        {saving ? <LoaderCircle size={14} className="spin" /> : <LogOut size={14} />}
                        {confirmLogout ? "确认退出当前账户" : "退出登录"}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="button button--primary"
                          onClick={() => void beginChatGptLogin()}
                          disabled={loginState.status === "pending"}
                        >
                          {loginState.status === "pending" ? (
                            <LoaderCircle size={14} className="spin" />
                          ) : (
                            <LogIn size={14} />
                          )}
                          {loginState.status === "pending" ? "等待浏览器完成登录..." : "浏览器登录 ChatGPT"}
                        </button>
                        {loginState.authUrl && (
                          <button
                            type="button"
                            className="button"
                            onClick={() => void window.codexDesktop.openExternal(loginState.authUrl || "")}
                          >
                            重新打开登录页
                          </button>
                        )}
                        {loginState.loginId && (
                          <button
                            type="button"
                            className="button"
                            onClick={() => void cancelPendingLogin()}
                          >
                            取消登录
                          </button>
                        )}
                      </>
                    )}
                    {confirmLogout && (
                      <button
                        type="button"
                        className="button"
                        onClick={() => setConfirmLogout(false)}
                      >
                        取消
                      </button>
                    )}
                  </div>
                  {loginState.message && (
                    <div className={`settings-alert settings-alert--${loginState.status === "error" ? "error" : loginState.status === "success" ? "success" : "warning"}`} style={{ margin: "0 13px 13px" }}>
                      {loginState.status === "pending" && <LoaderCircle size={13} className="spin" />}
                      {loginState.message}
                    </div>
                  )}
                  <p className="settings-note">
                    API Key、Amazon Bedrock 或企业网关凭据仍由官方 Codex CLI 管理；本应用不采集或持久化模型密钥。
                  </p>
                </div>
                <div className="settings-card">
                  <div className="settings-card__heading">
                    <KeyRound size={17} />
                    <div>
                      <h3>认证存储</h3>
                      <p>认证完全复用本机 Codex CLI 的官方存储路径与登录状态。</p>
                    </div>
                  </div>
                  <dl className="context-list">
                    <div><dt>CODEX_HOME</dt><dd className="mono">{runtime.codexHome || "未解析"}</dd></div>
                    <div><dt>需要 OpenAI 认证</dt><dd>{snapshot.account.requiresOpenaiAuth ? "是" : "否"}</dd></div>
                    <div><dt>凭据显示策略</dt><dd>只显示认证类型与账户元数据，不读取 auth.json 内容</dd></div>
                  </dl>
                </div>
              </>
            )}

            {tab === "config" && snapshot && (
              <>
                <section className="settings-card">
                  <div className="settings-card__heading">
                    <FileCog size={17} />
                    <div>
                      <h3>当前生效配置</h3>
                      <p>敏感字段已脱敏；真实的配置层、Profiles 与项目覆盖均由官方 App Server 解析。</p>
                    </div>
                  </div>
                  <div className="config-table">
                    {configEntries.map(([key, value]) => (
                      <div className="config-row" key={key}>
                        <code>{key}</code>
                        <span>{String(value)}</span>
                      </div>
                    ))}
                    {configEntries.length === 0 && <span className="muted">官方配置为空或仅包含表结构。</span>}
                  </div>
                </section>
                <details className="settings-card raw-details">
                  <summary>
                    <span>脱敏后的完整配置 JSON</span>
                    <ChevronDown size={15} />
                  </summary>
                  <pre>{prettyJson(snapshot.config.config)}</pre>
                </details>
                <section className="settings-card">
                  <div className="settings-card__heading">
                    <ListTree size={17} />
                    <div>
                      <h3>配置层（{snapshot.config.layers?.length ?? 0}）</h3>
                      <p>按官方优先级合并的用户、项目、Profile 与托管配置层。</p>
                    </div>
                  </div>
                  {(snapshot.config.layers ?? []).map((layer, index) => (
                    <details className="config-layer" key={index}>
                      <summary>
                        <span className="mono">{prettyJson(layer.name).slice(0, 120)}</span>
                        <span>{layer.version}</span>
                        <ChevronDown size={14} />
                      </summary>
                      {layer.disabledReason && <div className="inline-error">{layer.disabledReason}</div>}
                      <pre>{prettyJson(layer.config)}</pre>
                    </details>
                  ))}
                </section>
              </>
            )}

            {tab === "mcp" && snapshot && (
              <>
                <section className="settings-hero">
                  <div className="settings-hero__icon"><ServerCog size={23} /></div>
                  <div>
                    <h3>MCP Servers（{snapshot.mcpServers.length}）</h3>
                    <p>运行状态、工具列表与认证状态来自官方 mcpServerStatus/list。</p>
                  </div>
                </section>
                <div className="settings-list">
                  {snapshot.mcpServers.map((server) => (
                    <details className="settings-list-item" key={server.name}>
                      <summary>
                        <div className="settings-list-item__main">
                          <span className={`status-dot status-dot--${server.runtimeStatus || "unknown"}`} />
                          <div>
                            <strong>{server.name}</strong>
                            <span>{server.httpOrigin || "stdio / 本地进程"}</span>
                          </div>
                        </div>
                        <div className="settings-list-item__meta">
                          <span>{Object.keys(server.tools).length} tools</span>
                          <span>{server.runtimeStatus || "未知状态"}</span>
                          <ChevronDown size={15} />
                        </div>
                      </summary>
                      <div className="settings-list-item__body">
                        <dl className="context-list">
                          <div><dt>认证</dt><dd>{server.authStatus}</dd></div>
                          <div><dt>Plugin</dt><dd>{server.pluginId || "无"}</dd></div>
                          <div><dt>Resources</dt><dd>{server.resources.length}</dd></div>
                        </dl>
                        {server.toolsError && <div className="inline-error">{server.toolsError}</div>}
                        <pre>{prettyJson(server.tools)}</pre>
                      </div>
                    </details>
                  ))}
                  {snapshot.mcpServers.length === 0 && (
                    <div className="settings-empty">官方配置中当前没有 MCP Server。</div>
                  )}
                </div>
              </>
            )}

            {tab === "skills" && snapshot && (
              <>
                <section className="settings-hero">
                  <div className="settings-hero__icon"><Sparkles size={23} /></div>
                  <div>
                    <h3>Skills</h3>
                    <p>直接扫描官方 Skills 目录与当前工作区，不复制或修改 SKILL.md。</p>
                  </div>
                </section>
                {snapshot.skills.map((group) => (
                  <section className="settings-card" key={group.cwd || "default"}>
                    <div className="settings-card__heading">
                      <FolderOpen size={17} />
                      <div>
                        <h3 className="mono">{shortPath(group.cwd || "默认扫描目录", 64)}</h3>
                        <p>{group.skills.length} 个 Skills</p>
                      </div>
                    </div>
                    {group.errors.map((error, index) => (
                      <div className="inline-error" key={index}>{error.path}：{error.message}</div>
                    ))}
                    <div className="settings-grid">
                      {group.skills.map((skill) => (
                        <div className="skill-card" key={`${skill.path}-${skill.name}`}>
                          <div className="skill-card__top">
                            <span className="skill-card__icon"><Sparkles size={15} /></span>
                            <strong>{skill.name}</strong>
                            <span className={`settings-chip ${skill.enabled ? "" : "is-disabled"}`}>
                              {skill.scope}
                            </span>
                          </div>
                          <p>{skill.shortDescription || skill.description}</p>
                          <code title={skill.path}>{shortPath(skill.path, 50)}</code>
                        </div>
                      ))}
                    </div>
                    {group.skills.length === 0 && (
                      <div className="settings-empty">该目录下没有可用 Skills。</div>
                    )}
                  </section>
                ))}
                {snapshot.skills.length === 0 && (
                  <div className="settings-empty">没有返回 Skills 数据。</div>
                )}
              </>
            )}

            {tab === "plugins" && snapshot && (
              <>
                <section className="settings-hero">
                  <div className="settings-hero__icon"><Puzzle size={23} /></div>
                  <div>
                    <h3>Plugins（{snapshot.plugins.length}）</h3>
                    <p>来自官方 plugin/list；安装状态、版本与市场来源均为真实数据。</p>
                  </div>
                </section>
                <div className="settings-grid">
                  {snapshot.plugins.map((plugin) => (
                    <div className="plugin-card" key={`${plugin.marketplace}-${plugin.id}`}>
                      <div className="plugin-card__top">
                        <span className="plugin-card__icon"><Package size={16} /></span>
                        <div>
                          <strong>{plugin.name}</strong>
                          <span>{plugin.marketplace}</span>
                        </div>
                        <span className={`settings-chip ${plugin.installed && plugin.enabled ? "" : "is-disabled"}`}>
                          {plugin.installed ? (plugin.enabled ? "enabled" : "disabled") : "not installed"}
                        </span>
                      </div>
                      <p>{plugin.description || "官方市场未提供描述。"}</p>
                      <div className="plugin-card__meta">
                        <span>{plugin.version || plugin.localVersion || "version —"}</span>
                        {plugin.keywords.slice(0, 4).map((keyword) => (
                          <span key={keyword}>#{keyword}</span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                {snapshot.plugins.length === 0 && (
                  <div className="settings-empty">没有返回 Plugins 数据。Plugin 市场可能未启用。</div>
                )}
              </>
            )}

            {tab === "features" && snapshot && (
              <>
                <section className="settings-hero">
                  <div className="settings-hero__icon"><Blocks size={23} /></div>
                  <div>
                    <h3>实验功能（{snapshot.features.length}）</h3>
                    <p>只读展示官方 experimentalFeature/list；实际开关可在 config.toml 中配置。</p>
                  </div>
                </section>
                <div className="settings-list">
                  {snapshot.features.map((feature) => (
                    <div className="feature-row" key={feature.name}>
                      <span className={`status-dot ${feature.enabled ? "status-dot--connected" : ""}`} />
                      <div>
                        <strong>{feature.displayName || feature.name}</strong>
                        <span>{feature.description || feature.name}</span>
                      </div>
                      <span className="settings-chip">{feature.stage}</span>
                      <span className={`settings-chip ${feature.enabled ? "" : "is-disabled"}`}>
                        {feature.enabled ? "已启用" : "未启用"}
                      </span>
                    </div>
                  ))}
                </div>
                {snapshot.features.length === 0 && (
                  <div className="settings-empty">没有返回实验功能列表。</div>
                )}
              </>
            )}

            {tab === "diagnostics" && (
              <>
                <section className="settings-card">
                  <div className="settings-card__heading">
                    <Wrench size={17} />
                    <div>
                      <h3>运行时诊断</h3>
                      <p>App Server 连接、CLI 版本与服务端进程信息。</p>
                    </div>
                  </div>
                  <dl className="context-list">
                    <div><dt>状态</dt><dd>{runtime.state}</dd></div>
                    <div><dt>CLI 版本</dt><dd>{runtime.cliVersion || "未知"}</dd></div>
                    <div><dt>二进制</dt><dd className="mono">{runtime.binaryPath || "未定位"}</dd></div>
                    <div><dt>CODEX_HOME</dt><dd className="mono">{runtime.codexHome || "未解析"}</dd></div>
                    <div><dt>Server User-Agent</dt><dd className="mono">{runtime.serverUserAgent || "未连接"}</dd></div>
                    <div><dt>最近连接</dt><dd>{runtime.lastConnectedAt ? formatTimestamp(runtime.lastConnectedAt / 1000) : "—"}</dd></div>
                    <div><dt>重连次数</dt><dd>{runtime.reconnectAttempt}</dd></div>
                  </dl>
                  {runtime.error && <div className="settings-alert settings-alert--error">{runtime.error}</div>}
                </section>

                {diagnosticsLoading && <SettingsLoading label="读取 server/diagnostics..." />}
                {diagnostics?.server && (
                  <details className="settings-card raw-details" open>
                    <summary>
                      <span>App Server Diagnostics</span>
                      <ChevronDown size={15} />
                    </summary>
                    <pre>{prettyJson(diagnostics.server)}</pre>
                  </details>
                )}

                <section className="settings-card">
                  <div className="settings-card__heading">
                    <Logs size={17} />
                    <div>
                      <h3>应用与协议日志（{diagnostics?.logs.length ?? 0}）</h3>
                      <p>只保留最近 1000 条进程事件，不包含模型凭据或 auth.json。</p>
                    </div>
                  </div>
                  <div className="diagnostic-toolbar">
                    <button
                      type="button"
                      className="button button--small"
                      onClick={() => {
                        setDiagnostics(null);
                        setDiagnosticsLoading(true);
                        void window.codexDesktop.getDiagnostics().then((next) => {
                          setDiagnostics(next);
                          setDiagnosticsLoading(false);
                        });
                      }}
                    >
                      <RefreshCw size={13} />
                      刷新日志
                    </button>
                    {runtime.codexHome && (
                      <button
                        type="button"
                        className="button button--small"
                        onClick={() => void window.codexDesktop.revealPath(runtime.codexHome || "")}
                      >
                        <FolderOpen size={13} />
                        打开 CODEX_HOME
                      </button>
                    )}
                  </div>
                  <div className="log-viewer">
                    {[...(diagnostics?.logs ?? [])].reverse().slice(0, 250).map((entry) => (
                      <div className={`log-row log-row--${entry.level}`} key={entry.id}>
                        <span>{formatClock(entry.timestamp)}</span>
                        <span>{entry.source}</span>
                        <p>{entry.message}</p>
                      </div>
                    ))}
                    {(!diagnostics || diagnostics.logs.length === 0) && (
                      <div className="settings-empty">暂无日志。</div>
                    )}
                  </div>
                </section>
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
