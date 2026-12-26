import {
  Archive,
  ArchiveRestore,
  Bot,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Download,
  GitFork,
  LoaderCircle,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  PencilLine,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type {
  ConversationExportFormat,
  ModelOption,
  ProjectRecord,
  RuntimeStatus,
  ThreadRecord,
} from "../shared/contracts";
import { basename, threadTitle } from "../lib/format";

function SelectControl({
  label,
  value,
  onChange,
  disabled,
  children,
  title,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <label className="topbar-select" title={title}>
      <span>{label}</span>
      <div>
        <select
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        >
          {children}
        </select>
        <ChevronDown size={13} />
      </div>
    </label>
  );
}

function RuntimeBadge({
  runtime,
  onReconnect,
}: {
  runtime: RuntimeStatus;
  onReconnect: () => void;
}) {
  const ready = runtime.state === "ready";
  const pending = ["starting", "reconnecting"].includes(runtime.state);
  return (
    <button
      type="button"
      className={`runtime-badge runtime-badge--${runtime.state}`}
      onClick={() => {
        if (!ready && !pending) {
          onReconnect();
        }
      }}
      title={runtime.error || runtime.serverUserAgent || "Codex App Server 状态"}
    >
      {pending ? (
        <LoaderCircle size={13} className="spin" />
      ) : runtime.state === "error" ? (
        <CircleAlert size={13} />
      ) : (
        <span className="runtime-badge__dot" />
      )}
      <span>
        {ready
          ? "Codex 已连接"
          : pending
            ? runtime.state === "starting"
              ? "正在启动"
              : "正在重连"
            : runtime.state === "error"
              ? "连接失败"
              : "已停止"}
      </span>
      {!ready && !pending && <RefreshCw size={12} />}
    </button>
  );
}

export function Topbar({
  runtime,
  thread,
  project,
  models,
  selectedModel,
  effort,
  sandbox,
  approvalPolicy,
  threadArchived,
  sidebarCollapsed,
  inspectorCollapsed,
  pendingCount,
  onOpenNextApproval,
  completionCount,
  onOpenNextCompletion,
  onToggleSidebar,
  onToggleInspector,
  onModelChange,
  onEffortChange,
  onSandboxChange,
  onApprovalChange,
  onReconnect,
  onOpenSettings,
  onRename,
  onFork,
  onArchive,
  onDelete,
  onExport,
}: {
  runtime: RuntimeStatus;
  thread: ThreadRecord | null;
  project: ProjectRecord | null;
  models: ModelOption[];
  selectedModel: string;
  effort: string;
  sandbox: "read-only" | "workspace-write" | "danger-full-access";
  approvalPolicy: "untrusted" | "on-request" | "never";
  threadArchived: boolean;
  sidebarCollapsed: boolean;
  inspectorCollapsed: boolean;
  pendingCount: number;
  onOpenNextApproval: () => void;
  completionCount: number;
  onOpenNextCompletion: () => void;
  onToggleSidebar: () => void;
  onToggleInspector: () => void;
  onModelChange: (model: string) => void;
  onEffortChange: (effort: string) => void;
  onSandboxChange: (mode: "read-only" | "workspace-write" | "danger-full-access") => void;
  onApprovalChange: (mode: "untrusted" | "on-request" | "never") => void;
  onReconnect: () => void;
  onOpenSettings: () => void;
  onRename: () => void;
  onFork: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onExport: (format: ConversationExportFormat) => void;
}) {
  const selectedModelInfo = models.find((model) => model.model === selectedModel);
  const efforts: Array<{ reasoningEffort: string }> =
    selectedModelInfo?.supportedReasoningEfforts ??
    ["low", "medium", "high"].map((value) => ({ reasoningEffort: value }));

  return (
    <header className="topbar">
      <div className="topbar__context">
        {sidebarCollapsed && (
          <button
            type="button"
            className="icon-button"
            onClick={onToggleSidebar}
            title="展开侧栏 (Ctrl+B)"
            aria-label="展开侧栏"
          >
            <PanelLeftOpen size={17} />
          </button>
        )}
        <div className="topbar__project">
          <span className="topbar__eyebrow">
            {project ? project.name : thread ? basename(thread.cwd) : "Codex Workbench"}
          </span>
          <strong>{thread ? threadTitle(thread) : "选择或新建会话"}</strong>
        </div>
        {thread && (
          <div className="topbar__thread-actions">
            <button
              type="button"
              className="icon-button"
              onClick={onRename}
              title="重命名会话"
              aria-label="重命名会话"
            >
              <PencilLine size={15} />
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={onFork}
              title="分叉会话"
              aria-label="分叉会话"
            >
              <GitFork size={15} />
            </button>
            <details className="topbar-export-menu">
              <summary
                className="icon-button"
                title="导出当前对话"
                aria-label="导出当前对话"
              >
                <Download size={15} />
              </summary>
              <div className="topbar-export-menu__items">
                {(
                  [
                    ["markdown", "导出 Markdown"],
                    ["html", "导出 HTML"],
                    ["pdf", "导出 PDF"],
                  ] as Array<[ConversationExportFormat, string]>
                ).map(([format, label]) => (
                  <button
                    type="button"
                    key={format}
                    onClick={(event) => {
                      onExport(format);
                      event.currentTarget
                        .closest("details")
                        ?.removeAttribute("open");
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </details>
            <button
              type="button"
              className="icon-button"
              onClick={onArchive}
              disabled={Boolean(thread.ephemeral)}
              title={threadArchived ? "恢复已归档会话" : "归档会话"}
              aria-label={threadArchived ? "恢复已归档会话" : "归档会话"}
            >
              {threadArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
            </button>
            <button
              type="button"
              className="icon-button icon-button--danger"
              onClick={onDelete}
              title="删除会话"
              aria-label="删除会话"
            >
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>

      <div className="topbar__controls">
        <div className="topbar__select-group">
          <SelectControl
            label="模型"
            value={selectedModel}
            onChange={onModelChange}
            disabled={runtime.state !== "ready"}
            title="模型来自官方 model/list"
          >
            {models.length === 0 && <option value="">默认模型</option>}
            {models.map((model) => (
              <option value={model.model} key={model.id}>
                {model.displayName || model.model}
              </option>
            ))}
          </SelectControl>
          <SelectControl
            label="推理"
            value={effort}
            onChange={onEffortChange}
            disabled={runtime.state !== "ready"}
            title="Reasoning effort"
          >
            {efforts.map((option) => (
              <option value={option.reasoningEffort} key={option.reasoningEffort}>
                {option.reasoningEffort}
              </option>
            ))}
          </SelectControl>
          <SelectControl
            label="权限"
            value={sandbox}
            onChange={(value) =>
              onSandboxChange(value as "read-only" | "workspace-write" | "danger-full-access")
            }
            disabled={runtime.state !== "ready"}
            title="Sandbox policy"
          >
            <option value="read-only">只读</option>
            <option value="workspace-write">工作区可写</option>
            <option value="danger-full-access">完全访问</option>
          </SelectControl>
          <SelectControl
            label="审批"
            value={approvalPolicy}
            onChange={(value) =>
              onApprovalChange(value as "untrusted" | "on-request" | "never")
            }
            disabled={runtime.state !== "ready"}
            title="Approval policy"
          >
            <option value="on-request">按需审批</option>
            <option value="untrusted">不可信命令审批</option>
            <option value="never">不请求审批</option>
          </SelectControl>
        </div>

        <div className="topbar__status">
          {pendingCount > 0 && (
            <button
              type="button"
              className="pending-badge"
              title="点击前往等待审批的对话"
              onClick={onOpenNextApproval}
            >
              <ShieldCheck size={14} />
              <span>{pendingCount} 项待审批</span>
            </button>
          )}
          {completionCount > 0 && (
            <button
              type="button"
              className="pending-badge completion-badge"
              title="点击查看已完成的对话"
              onClick={onOpenNextCompletion}
            >
              <CheckCircle2 size={14} />
              <span>{completionCount} 项已完成</span>
            </button>
          )}
          <RuntimeBadge runtime={runtime} onReconnect={onReconnect} />
          <button
            type="button"
            className="icon-button"
            onClick={onOpenSettings}
            title="设置中心 (Ctrl+,)"
            aria-label="设置中心"
          >
            <Settings size={17} />
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={onToggleInspector}
            title={inspectorCollapsed ? "展开右侧面板" : "收起右侧面板"}
            aria-label={inspectorCollapsed ? "展开右侧面板" : "收起右侧面板"}
          >
            {inspectorCollapsed ? <PanelRightOpen size={17} /> : <PanelRightClose size={17} />}
          </button>
        </div>
      </div>
    </header>
  );
}
