import hljs from "highlight.js";
import {
  Activity,
  AlertCircle,
  Archive,
  Braces,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  Code2,
  ExternalLink,
  File,
  FileCode2,
  Folder,
  FolderOpen,
  GitCompareArrows,
  Info,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  TerminalSquare,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type {
  FilePreview,
  FileTreeEntry,
  GitDiff,
  GitStatus,
  NotificationEnvelope,
  ServerRequestEnvelope,
  ThreadRecord,
} from "../shared/contracts";
import {
  basename,
  formatBytes,
  formatClock,
  formatRelativeTime,
  formatTimestamp,
  prettyJson,
  shortPath,
} from "../lib/format";
import { ApprovalCenter } from "./ApprovalCenter";
import { DiffView } from "./DiffView";
import { TerminalPanel } from "./TerminalPanel";

type InspectorTab =
  | "activity"
  | "files"
  | "changes"
  | "context"
  | "terminal"
  | "approvals";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function EmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="inspector-empty">
      <div className="inspector-empty__icon">{icon}</div>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

function TreeNode({
  entry,
  depth,
  onOpenFile,
}: {
  entry: FileTreeEntry;
  depth: number;
  onOpenFile: (path: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [children, setChildren] = useState<FileTreeEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = async () => {
    if (entry.kind !== "directory") {
      onOpenFile(entry.path);
      return;
    }
    const nextExpanded = !expanded;
    setExpanded(nextExpanded);
    if (nextExpanded && children === null) {
      setLoading(true);
      setError(null);
      try {
        setChildren(await window.codexDesktop.readDirectory(entry.path));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : String(loadError));
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="tree-node">
      <button
        type="button"
        className="tree-node__row"
        style={{ paddingLeft: `${8 + depth * 14}px` }}
        onClick={() => void toggle()}
        title={entry.path}
      >
        {entry.kind === "directory" ? (
          expanded ? (
            <ChevronDown size={13} className="tree-node__chevron" />
          ) : (
            <ChevronRight size={13} className="tree-node__chevron" />
          )
        ) : (
          <span className="tree-node__chevron-spacer" />
        )}
        {entry.kind === "directory" ? (
          expanded ? (
            <FolderOpen size={14} className="tree-icon tree-icon--folder" />
          ) : (
            <Folder size={14} className="tree-icon tree-icon--folder" />
          )
        ) : (
          <File size={14} className="tree-icon" />
        )}
        <span className="tree-node__name">{entry.name}</span>
        {entry.kind === "file" && entry.size !== null && (
          <span className="tree-node__size">{formatBytes(entry.size)}</span>
        )}
      </button>
      {expanded && (
        <div className="tree-node__children">
          {loading && (
            <div className="tree-node__message" style={{ paddingLeft: `${26 + depth * 14}px` }}>
              <LoaderCircle size={12} className="spin" />
              加载中...
            </div>
          )}
          {error && (
            <div className="tree-node__message tree-node__message--error" style={{ paddingLeft: `${26 + depth * 14}px` }}>
              {error}
            </div>
          )}
          {children?.map((child) => (
            <TreeNode
              key={child.path}
              entry={child}
              depth={depth + 1}
              onOpenFile={onOpenFile}
            />
          ))}
          {children?.length === 0 && (
            <div className="tree-node__message" style={{ paddingLeft: `${26 + depth * 14}px` }}>
              空目录
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ActivityPanel({
  events,
  thread,
}: {
  events: NotificationEnvelope[];
  thread: ThreadRecord | null;
}) {
  const activeTurn = thread
    ? [...thread.turns].reverse().find((turn) => turn.status === "inProgress")
    : null;
  const relevantEvents = [...events].reverse().slice(0, 120);

  return (
    <div className="inspector-body">
      <div className="inspector-summary-grid">
        <div className="summary-card">
          <span>Agent 状态</span>
          <strong>
            {activeTurn ? (
              <>
                <LoaderCircle size={14} className="spin" />
                正在执行
              </>
            ) : thread ? (
              <>
                <CheckCircle2 size={14} />
                空闲
              </>
            ) : (
              "未选择会话"
            )}
          </strong>
        </div>
        <div className="summary-card">
          <span>本会话事件</span>
          <strong>{events.length}</strong>
        </div>
      </div>

      {activeTurn?.plan && activeTurn.plan.length > 0 && (
        <section className="inspector-card">
          <div className="inspector-card__header">
            <span>当前任务计划</span>
            <span className="count-badge">{activeTurn.plan.length}</span>
          </div>
          <ol className="mini-plan">
            {activeTurn.plan.map((step, index) => (
              <li key={`${step.step}-${index}`} className={`step--${step.status}`}>
                {step.status === "completed" ? (
                  <CheckCircle2 size={13} />
                ) : step.status === "inProgress" ? (
                  <LoaderCircle size={13} className="spin" />
                ) : (
                  <span className="mini-plan__dot" />
                )}
                <span>{step.step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="inspector-card">
        <div className="inspector-card__header">
          <span>实时协议事件</span>
          <span className="inspector-card__hint">官方 JSON-RPC Notification</span>
        </div>
        {relevantEvents.length === 0 ? (
          <EmptyState
            icon={<Activity size={23} />}
            title="等待执行事件"
            description="发送任务后，Agent 消息流、工具调用、命令输出、文件修改与审批状态会实时显示在这里。"
          />
        ) : (
          <div className="event-list">
            {relevantEvents.map((event) => (
              <details className="event-row" key={event.sequence}>
                <summary>
                  <span className="event-row__time">{formatClock(event.receivedAt)}</span>
                  <span className="event-row__method">{event.method}</span>
                  <ChevronRight size={13} className="event-row__chevron" />
                </summary>
                <pre>{prettyJson(event.params)}</pre>
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function FilesPanel({
  workspacePath,
  refreshKey,
}: {
  workspacePath: string | null;
  refreshKey: number;
}) {
  const [entries, setEntries] = useState<FileTreeEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<FilePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const loadRoot = async () => {
    if (!workspacePath) {
      setEntries([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setEntries(await window.codexDesktop.readDirectory(workspacePath));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPreview(null);
    setPreviewError(null);
    void loadRoot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspacePath, refreshKey]);

  const openFile = async (filePath: string) => {
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      setPreview(await window.codexDesktop.readFile(filePath));
    } catch (readError) {
      setPreviewError(readError instanceof Error ? readError.message : String(readError));
    } finally {
      setPreviewLoading(false);
    }
  };

  const highlighted = useMemo(() => {
    if (!preview || preview.binary) {
      return "";
    }
    try {
      if (preview.language !== "plaintext" && hljs.getLanguage(preview.language)) {
        return hljs.highlight(preview.content, {
          language: preview.language,
          ignoreIllegals: true,
        }).value;
      }
      return hljs.highlightAuto(preview.content).value;
    } catch {
      return preview.content.replace(/[&<>]/g, (character) =>
        character === "&" ? "&amp;" : character === "<" ? "&lt;" : "&gt;",
      );
    }
  }, [preview]);

  if (!workspacePath) {
    return (
      <div className="inspector-body">
        <EmptyState
          icon={<FolderOpen size={23} />}
          title="尚未选择工作区"
          description="选择项目或会话后，这里会显示真实项目文件和代码预览。"
        />
      </div>
    );
  }

  return (
    <div className="files-panel">
      <div className="files-panel__toolbar">
        <div className="files-panel__path" title={workspacePath}>
          <FolderOpen size={14} />
          <span className="mono">{shortPath(workspacePath, 44)}</span>
        </div>
        <button
          type="button"
          className="icon-button icon-button--small"
          onClick={() => void loadRoot()}
          title="刷新文件树"
          aria-label="刷新文件树"
        >
          <RefreshCw size={14} className={loading ? "spin" : ""} />
        </button>
      </div>
      <div className="files-panel__split">
        <div className="file-tree">
          {loading && entries.length === 0 && (
            <div className="tree-node__message">
              <LoaderCircle size={12} className="spin" />
              读取目录...
            </div>
          )}
          {error && <div className="inline-error">{error}</div>}
          {entries.map((entry) => (
            <TreeNode
              key={entry.path}
              entry={entry}
              depth={0}
              onOpenFile={(filePath) => void openFile(filePath)}
            />
          ))}
        </div>
        <div className="file-preview">
          {previewLoading && (
            <div className="inspector-loading">
              <LoaderCircle size={16} className="spin" />
              读取文件...
            </div>
          )}
          {previewError && <div className="inline-error">{previewError}</div>}
          {!previewLoading && !previewError && !preview && (
            <EmptyState
              icon={<FileCode2 size={22} />}
              title="选择文件预览"
              description="支持源码高亮、文本文件与常见图片预览。"
            />
          )}
          {preview && (
            <>
              <div className="file-preview__header">
                <div>
                  <strong>{preview.name}</strong>
                  <span>
                    {formatBytes(preview.size)}
                    {preview.truncated ? " · 仅预览前 2 MB" : ""}
                  </span>
                </div>
                <div className="file-preview__actions">
                  <button
                    type="button"
                    className="icon-button icon-button--small"
                    title="用外部编辑器打开"
                    aria-label="用外部编辑器打开"
                    onClick={() => void window.codexDesktop.openInEditor(preview.path)}
                  >
                    <ExternalLink size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-button icon-button--small"
                    title="在资源管理器中显示"
                    aria-label="在资源管理器中显示"
                    onClick={() => void window.codexDesktop.revealPath(preview.path)}
                  >
                    <FolderOpen size={14} />
                  </button>
                </div>
              </div>
              <div className="file-preview__content">
                {preview.binary && preview.language === "image" ? (
                  <img src={preview.content} alt={preview.name} />
                ) : preview.binary ? (
                  <EmptyState
                    icon={<FileCode2 size={22} />}
                    title="二进制文件"
                    description="该文件不是 UTF-8 文本，可使用外部编辑器打开。"
                  />
                ) : (
                  <pre className="source-code">
                    <code
                      className={`hljs language-${preview.language}`}
                      dangerouslySetInnerHTML={{ __html: highlighted }}
                    />
                  </pre>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ChangesPanel({
  workspacePath,
  thread,
  turnDiffs,
  refreshKey,
}: {
  workspacePath: string | null;
  thread: ThreadRecord | null;
  turnDiffs: Record<string, string>;
  refreshKey: number;
}) {
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [diff, setDiff] = useState<GitDiff | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [agentDiff, setAgentDiff] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const agentChanges = useMemo(() => {
    if (!thread) {
      return [];
    }
    const changes: Array<{ path: string; diff: string; kind: string }> = [];
    for (const turn of thread.turns) {
      for (const item of turn.items) {
        if (item.type !== "fileChange" || !Array.isArray(item.changes)) {
          continue;
        }
        for (const rawChange of item.changes) {
          const change = asRecord(rawChange);
          changes.push({
            path: stringValue(change.path),
            diff: stringValue(change.diff),
            kind: stringValue(asRecord(change.kind).type, "update"),
          });
        }
      }
    }
    return changes.reverse();
  }, [thread]);

  const latestTurnDiff = useMemo(() => {
    const values = Object.values(turnDiffs).filter(Boolean);
    return values.length > 0 ? values[values.length - 1] : "";
  }, [turnDiffs]);

  const loadGit = async (filePath: string | null = selectedFile) => {
    if (!workspacePath) {
      setStatus(null);
      setDiff(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [nextStatus, nextDiff] = await Promise.all([
        window.codexDesktop.getGitStatus(workspacePath),
        window.codexDesktop.getGitDiff(workspacePath, filePath),
      ]);
      setStatus(nextStatus);
      setDiff(nextDiff);
      if (nextStatus.error || nextDiff.error) {
        setError(nextStatus.error || nextDiff.error);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadGit(selectedFile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspacePath, selectedFile, refreshKey]);

  if (!workspacePath) {
    return (
      <div className="inspector-body">
        <EmptyState
          icon={<GitCompareArrows size={23} />}
          title="尚未选择工作区"
          description="选择项目后即可查看 Git 状态、Agent 修改与完整 Diff。"
        />
      </div>
    );
  }

  return (
    <div className="inspector-body">
      <div className="changes-toolbar">
        <div className="changes-toolbar__branch">
          <Code2 size={14} />
          {status?.isRepository ? (
            <>
              <strong>{status.branch || "HEAD"}</strong>
              {status.ahead > 0 && <span>↑{status.ahead}</span>}
              {status.behind > 0 && <span>↓{status.behind}</span>}
            </>
          ) : (
            <span>非 Git 仓库</span>
          )}
        </div>
        <button
          type="button"
          className="button button--small"
          onClick={() => void loadGit(selectedFile)}
          disabled={loading}
        >
          <RefreshCw size={13} className={loading ? "spin" : ""} />
          刷新
        </button>
      </div>

      {error && <div className="inline-error">{error}</div>}

      {status?.isRepository && (
        <section className="inspector-card">
          <div className="inspector-card__header">
            <span>Git 工作区状态</span>
            <span className="count-badge">{status.entries.length}</span>
          </div>
          <div className="git-file-list">
            <button
              type="button"
              className={`git-file-row ${selectedFile === null && agentDiff === null ? "is-active" : ""}`}
              onClick={() => {
                setAgentDiff(null);
                setSelectedFile(null);
              }}
            >
              <span className="git-status-code">ALL</span>
              <span>全部工作区修改</span>
            </button>
            {status.entries.map((entry) => (
              <button
                type="button"
                key={`${entry.index}${entry.worktree}${entry.path}`}
                className={`git-file-row ${selectedFile === entry.path && agentDiff === null ? "is-active" : ""}`}
                onClick={() => {
                  setAgentDiff(null);
                  setSelectedFile(entry.path);
                }}
                title={entry.path}
              >
                <span
                  className={`git-status-code git-status-code--${
                    entry.worktree !== " " ? entry.worktree : entry.index
                  }`}
                >
                  {(entry.worktree !== " " ? entry.worktree : entry.index).trim() || "M"}
                </span>
                <span className="truncate">{entry.path}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {(agentChanges.length > 0 || latestTurnDiff) && (
        <section className="inspector-card">
          <div className="inspector-card__header">
            <span>Agent 本会话修改</span>
            <span className="count-badge">
              {new Set(agentChanges.map((change) => change.path)).size}
            </span>
          </div>
          {agentChanges.length > 0 && (
            <div className="agent-change-list">
              {agentChanges.slice(0, 40).map((change, index) => (
                <button
                  type="button"
                  key={`${change.path}-${index}`}
                  className={`git-file-row ${agentDiff === change.diff ? "is-active" : ""}`}
                  onClick={() => setAgentDiff(change.diff)}
                  title={change.path}
                >
                  <span className={`change-kind change-kind--${change.kind}`}>
                    {change.kind === "add" ? "ADD" : change.kind === "delete" ? "DEL" : "MOD"}
                  </span>
                  <span className="truncate">{change.path}</span>
                </button>
              ))}
            </div>
          )}
          {latestTurnDiff && (
            <details className="turn-diff-summary" open={!agentDiff}>
              <summary>
                <span>当前回合聚合 Diff</span>
                <ChevronDown size={14} />
              </summary>
              <DiffView diff={latestTurnDiff} />
            </details>
          )}
        </section>
      )}

      <section className="inspector-card">
        <div className="inspector-card__header">
          <span>{agentDiff !== null ? "Agent 文件 Diff" : selectedFile ? selectedFile : "Git Diff"}</span>
          {agentDiff !== null && (
            <button type="button" className="text-button" onClick={() => setAgentDiff(null)}>
              返回 Git Diff
            </button>
          )}
        </div>
        {loading && <div className="inspector-loading"><LoaderCircle size={15} className="spin" />加载 Diff...</div>}
        {!loading && (
          <DiffView
            diff={agentDiff ?? diff?.combined ?? ""}
            emptyLabel={
              status && !status.isRepository
                ? "当前工作区不是 Git 仓库"
                : "当前没有未提交的 Git 修改"
            }
          />
        )}
      </section>
    </div>
  );
}

function ContextPanel({
  thread,
  onOpenSettings,
}: {
  thread: ThreadRecord | null;
  onOpenSettings: () => void;
}) {
  if (!thread) {
    return (
      <div className="inspector-body">
        <EmptyState
          icon={<Info size={23} />}
          title="没有会话上下文"
          description="选择或新建会话后，这里会显示模型、工作目录、权限与运行时元数据。"
        />
      </div>
    );
  }
  const activeTurn = [...thread.turns].reverse().find((turn) => turn.status === "inProgress");
  return (
    <div className="inspector-body">
      <section className="inspector-card context-card">
        <div className="inspector-card__header">
          <span>会话元数据</span>
          <span className="inspector-card__hint">App Server</span>
        </div>
        <dl className="context-list">
          <div><dt>会话 ID</dt><dd className="mono">{thread.id}</dd></div>
          <div><dt>工作目录</dt><dd className="mono">{thread.cwd}</dd></div>
          <div><dt>模型</dt><dd>{thread.model || "使用默认模型"}</dd></div>
          <div><dt>推理强度</dt><dd>{thread.reasoningEffort || "默认"}</dd></div>
          <div><dt>状态</dt><dd>{activeTurn ? "active / inProgress" : thread.status.type}</dd></div>
          <div><dt>CLI 版本</dt><dd>{thread.cliVersion || "未知"}</dd></div>
          <div><dt>创建时间</dt><dd>{formatTimestamp(thread.createdAt)}</dd></div>
          <div><dt>最近更新</dt><dd>{formatRelativeTime(thread.updatedAt)}</dd></div>
          <div><dt>项目 ID</dt><dd className="mono">{thread.projectId || "未关联项目"}</dd></div>
          <div><dt>持久化</dt><dd>{thread.ephemeral ? "Ephemeral（不落盘）" : "官方历史存储"}</dd></div>
        </dl>
      </section>

      {activeTurn && (
        <section className="inspector-card">
          <div className="inspector-card__header">
            <span>当前回合</span>
            <span className="status-pill status-pill--inProgress">
              <LoaderCircle size={12} className="spin" />
              运行中
            </span>
          </div>
          <dl className="context-list">
            <div><dt>Turn ID</dt><dd className="mono">{activeTurn.id}</dd></div>
            <div><dt>Items</dt><dd>{activeTurn.items.length}</dd></div>
            <div><dt>开始</dt><dd>{activeTurn.startedAt ? formatTimestamp(activeTurn.startedAt) : "刚刚"}</dd></div>
          </dl>
        </section>
      )}

      <section className="inspector-card">
        <div className="inspector-card__header">
          <span>官方权限与配置</span>
          <button type="button" className="button button--small" onClick={onOpenSettings}>
            打开设置中心
          </button>
        </div>
        <p className="context-note">
          当前沙箱、审批策略、模型目录和 MCP 配置均直接读取本机官方 Codex 配置与 App Server，不在应用内维护冲突配置。
        </p>
      </section>

      <details className="inspector-card raw-details">
        <summary>
          <span>会话原始摘要</span>
          <ChevronDown size={14} />
        </summary>
        <pre>{prettyJson({
          id: thread.id,
          preview: thread.preview,
          name: thread.name,
          source: thread.source,
          status: thread.status,
          canAcceptDirectInput: thread.canAcceptDirectInput,
        })}</pre>
      </details>
    </div>
  );
}

export function InspectorPanel({
  workspacePath,
  thread,
  events,
  requests,
  turnDiffs,
  refreshKey,
  onRespond,
  onOpenSettings,
  onOpenExternalTerminal,
}: {
  workspacePath: string | null;
  thread: ThreadRecord | null;
  events: NotificationEnvelope[];
  requests: ServerRequestEnvelope[];
  turnDiffs: Record<string, string>;
  refreshKey: number;
  onRespond: (id: string | number, response: unknown) => void;
  onOpenSettings: () => void;
  onOpenExternalTerminal: (path: string) => void;
}) {
  const [tab, setTab] = useState<InspectorTab>("activity");
  const [terminalMounted, setTerminalMounted] = useState(false);
  const threadEvents = useMemo(
    () =>
      events.filter((event) => {
        if (!thread) {
          return false;
        }
        const params = event.params;
        return (
          params.threadId === thread.id ||
          asRecord(params.thread).id === thread.id ||
          asRecord(params.thread).id === thread.id
        );
      }),
    [events, thread],
  );
  const currentRequests = requests.filter((request) => {
    if (!thread) {
      return requests.length > 0;
    }
    return (
      request.params.threadId === thread.id ||
      request.params.conversationId === thread.id ||
      request.params.threadId === undefined
    );
  });
  const pendingCount = currentRequests.length || requests.length;

  const tabs: Array<{ id: InspectorTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: "activity", label: "过程", icon: <Activity size={14} /> },
    { id: "files", label: "文件", icon: <FileCode2 size={14} /> },
    { id: "changes", label: "变更", icon: <GitCompareArrows size={14} /> },
    { id: "context", label: "上下文", icon: <Info size={14} /> },
    { id: "terminal", label: "终端", icon: <TerminalSquare size={14} /> },
    {
      id: "approvals",
      label: "审批",
      icon: <ShieldCheck size={14} />,
      badge: pendingCount,
    },
  ];

  return (
    <aside className="inspector">
      <div className="inspector__tabs" role="tablist" aria-label="Inspector">
        {tabs.map((item) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            key={item.id}
            className={tab === item.id ? "is-active" : ""}
            onClick={() => {
              setTab(item.id);
              if (item.id === "terminal") {
                setTerminalMounted(true);
              }
            }}
            title={item.label}
          >
            {item.icon}
            <span>{item.label}</span>
            {Boolean(item.badge) && (
              <span
                className={`tab-badge ${
                  item.id === "approvals" ? "tab-badge--approval" : ""
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        ))}
      </div>
      <div
        className={`inspector__content ${
          tab === "terminal" ? "inspector__content--terminal" : ""
        }`}
      >
        {tab === "activity" && <ActivityPanel events={threadEvents} thread={thread} />}
        {tab === "files" && (
          <FilesPanel workspacePath={workspacePath} refreshKey={refreshKey} />
        )}
        {tab === "changes" && (
          <ChangesPanel
            workspacePath={workspacePath}
            thread={thread}
            turnDiffs={turnDiffs}
            refreshKey={refreshKey}
          />
        )}
        {tab === "context" && (
          <ContextPanel thread={thread} onOpenSettings={onOpenSettings} />
        )}
        {tab === "approvals" && (
          <div className="inspector-body">
            {requests.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck size={23} />}
                title="没有待审批请求"
                description="所有命令执行、文件修改与权限扩展请求都会遵循 Codex 官方审批机制显示在这里。"
              />
            ) : (
              <ApprovalCenter
                requests={requests}
                thread={thread}
                onRespond={onRespond}
                compact
              />
            )}
          </div>
        )}
        {terminalMounted && (
          <div
            className={`inspector__terminal ${
              tab === "terminal" ? "" : "is-hidden"
            }`}
          >
            <TerminalPanel
              active={tab === "terminal"}
              workspacePath={workspacePath}
              onOpenExternal={onOpenExternalTerminal}
            />
          </div>
        )}
      </div>
    </aside>
  );
}
