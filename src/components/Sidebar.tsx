import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  Folder,
  FolderPlus,
  GitBranch,
  GitFork,
  History,
  LoaderCircle,
  MessageSquarePlus,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PencilLine,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sun,
  TerminalSquare,
  Trash2,
  X,
} from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type {
  ProjectRecord,
  ServerRequestEnvelope,
  ThreadRecord,
  ThreadSearchResult,
} from "../shared/contracts";
import {
  basename,
  formatRelativeTime,
  shortPath,
  threadTitle,
} from "../lib/format";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";
import { requestThreadId } from "./ApprovalCenter";

function ThreadStatusDot({ thread }: { thread: ThreadRecord }) {
  const active =
    thread.status.type === "active" ||
    thread.turns.some((turn) => turn.status === "inProgress");
  if (active) {
    return <LoaderCircle size={13} className="spin thread-status--active" />;
  }
  if (thread.status.type === "systemError") {
    return <span className="thread-status-dot thread-status-dot--error" />;
  }
  return <span className="thread-status-dot" />;
}

function HighlightedSnippet({
  text,
  query,
}: {
  text: string;
  query: string;
}) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return <>{text}</>;
  }
  const parts: Array<{ text: string; match: boolean }> = [];
  const lower = text.toLowerCase();
  let cursor = 0;
  while (cursor < text.length) {
    const index = lower.indexOf(normalized, cursor);
    if (index === -1) {
      parts.push({ text: text.slice(cursor), match: false });
      break;
    }
    if (index > cursor) {
      parts.push({ text: text.slice(cursor, index), match: false });
    }
    parts.push({
      text: text.slice(index, index + normalized.length),
      match: true,
    });
    cursor = index + normalized.length;
  }
  return (
    <>
      {parts.map((part, index) =>
        part.match ? (
          <mark key={index}>{part.text}</mark>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

function projectNameForThread(
  thread: ThreadRecord,
  projects: ProjectRecord[],
): string {
  const byId = thread.projectId
    ? projects.find((project) => project.id === thread.projectId)
    : null;
  if (byId) {
    return byId.name;
  }
  const cwd = thread.cwd.toLowerCase();
  const byRoot = projects.find((project) =>
    project.roots.some((root) => {
      const rootPath = root.path.replace(/[\\/]+$/, "").toLowerCase();
      return cwd === rootPath || cwd.startsWith(`${rootPath}\\`) || cwd.startsWith(`${rootPath}/`);
    }),
  );
  return byRoot?.name ?? basename(thread.cwd);
}

export function Sidebar({
  projects,
  selectedProjectId,
  threads,
  searchResults,
  searchQuery,
  searching,
  showArchived,
  selectedThreadId,
  loadingThreads,
  theme,
  pinnedProjectIds,
  pinnedThreadIds,
  approvalRequests,
  completionAlerts,
  currentThread,
  onSelectProject,
  onAddProject,
  onManageProject,
  onRefreshThreads,
  onNewThread,
  onSelectThread,
  onSearchChange,
  onToggleArchived,
  onThemeToggle,
  onCollapse,
  onToggleProjectPin,
  onToggleThreadPin,
  onNewThreadInProject,
  onRenameThread,
  onForkThread,
  onArchiveThreadToggle,
  onDeleteThread,
  onRevealPath,
  onCopyText,
  onOpenTerminal,
  onOpenApproval,
  onOpenCompletion,
  searchFocusSignal,
}: {
  projects: ProjectRecord[];
  selectedProjectId: string | null;
  threads: ThreadRecord[];
  searchResults: ThreadSearchResult[];
  searchQuery: string;
  searching: boolean;
  showArchived: boolean;
  selectedThreadId: string | null;
  loadingThreads: boolean;
  theme: "dark" | "light";
  pinnedProjectIds: string[];
  pinnedThreadIds: string[];
  approvalRequests: ServerRequestEnvelope[];
  completionAlerts: Array<{ threadId: string; title: string; completedAt: number }>;
  currentThread: ThreadRecord | null;
  onSelectProject: (projectId: string | null) => void;
  onAddProject: () => void;
  onManageProject: (project: ProjectRecord) => void;
  onRefreshThreads: () => void;
  onNewThread: () => void;
  onSelectThread: (threadId: string) => void;
  onSearchChange: (query: string) => void;
  onToggleArchived: () => void;
  onThemeToggle: () => void;
  onCollapse: () => void;
  onToggleProjectPin: (projectId: string) => void;
  onToggleThreadPin: (threadId: string) => void;
  onNewThreadInProject: (project: ProjectRecord) => void;
  onRenameThread: (thread: ThreadRecord) => void;
  onForkThread: (thread: ThreadRecord) => void;
  onArchiveThreadToggle: (thread: ThreadRecord, archived: boolean) => void;
  onDeleteThread: (thread: ThreadRecord) => void;
  onRevealPath: (targetPath: string) => void;
  onCopyText: (text: string, label: string) => void;
  onOpenTerminal: (targetPath: string) => void;
  onOpenApproval: (threadId: string | null) => void;
  onOpenCompletion: (threadId: string) => void;
  searchFocusSignal: number;
}) {
  const searchRef = useRef<HTMLInputElement>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    target:
      | { kind: "project"; project: ProjectRecord }
      | { kind: "thread"; thread: ThreadRecord; archived: boolean };
  } | null>(null);
  const selectedProject =
    projects.find((project) => project.id === selectedProjectId) ?? null;
  const terminalPath =
    currentThread?.cwd || selectedProject?.roots[0]?.path || null;
  const pinnedProjectSet = useMemo(() => new Set(pinnedProjectIds), [pinnedProjectIds]);
  const pinnedThreadSet = useMemo(() => new Set(pinnedThreadIds), [pinnedThreadIds]);
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const approvalByThread = useMemo(() => {
    const counts = new Map<string, number>();
    for (const request of approvalRequests) {
      const threadId = requestThreadId(request);
      if (threadId) {
        counts.set(threadId, (counts.get(threadId) ?? 0) + 1);
      }
    }
    return counts;
  }, [approvalRequests]);
  const completionByThread = useMemo(
    () => new Set(completionAlerts.map((item) => item.threadId)),
    [completionAlerts],
  );
  const knownApprovalThreads = useMemo(() => {
    const byId = new Map<string, ThreadRecord>();
    for (const item of threads) {
      byId.set(item.id, item);
    }
    if (currentThread) {
      byId.set(currentThread.id, currentThread);
    }
    return byId;
  }, [currentThread, threads]);
  const firstApprovalThreadId = approvalRequests.length
    ? requestThreadId(approvalRequests[0])
    : null;
  const firstApprovalThread = firstApprovalThreadId
    ? knownApprovalThreads.get(firstApprovalThreadId) ?? null
    : null;
  const approvalCountForProject = (project: ProjectRecord): number => {
    let count = 0;
    for (const [threadId, threadCount] of approvalByThread) {
      const target = knownApprovalThreads.get(threadId);
      if (!target) {
        continue;
      }
      const projectMatch =
        target.projectId === project.id ||
        project.roots.some((root) => {
          const rootPath = root.path.replace(/[\\/]+$/, "").toLowerCase();
          const cwd = target.cwd.replace(/[\\/]+$/, "").toLowerCase();
          return cwd === rootPath || cwd.startsWith(`${rootPath}\\`) || cwd.startsWith(`${rootPath}/`);
        });
      if (projectMatch) {
        count += threadCount;
      }
    }
    return count;
  };
  const completionCountForProject = (project: ProjectRecord): number => {
    let count = 0;
    for (const threadId of completionByThread) {
      const target = knownApprovalThreads.get(threadId);
      if (!target) {
        continue;
      }
      const projectMatch =
        target.projectId === project.id ||
        project.roots.some((root) => {
          const rootPath = root.path.replace(/[\\/]+$/, "").toLowerCase();
          const cwd = target.cwd.replace(/[\\/]+$/, "").toLowerCase();
          return cwd === rootPath || cwd.startsWith(`${rootPath}\\`) || cwd.startsWith(`${rootPath}/`);
        });
      if (projectMatch) {
        count += 1;
      }
    }
    return count;
  };

  useEffect(() => {
    if (searchFocusSignal > 0) {
      searchRef.current?.focus();
      searchRef.current?.select();
    }
  }, [searchFocusSignal]);

  const filteredProjects = useMemo(() => {
    const matches = normalizedQuery
      ? projects.filter(
          (project) =>
            project.name.toLowerCase().includes(normalizedQuery) ||
            project.roots.some((root) => root.path.toLowerCase().includes(normalizedQuery)),
        )
      : projects;
    const order = new Map(matches.map((project, index) => [project.id, index]));
    return [...matches].sort((left, right) => {
      const rank = Number(pinnedProjectSet.has(right.id)) - Number(pinnedProjectSet.has(left.id));
      return rank || (order.get(left.id) ?? 0) - (order.get(right.id) ?? 0);
    });
  }, [normalizedQuery, pinnedProjectSet, projects]);

  const visibleThreads = useMemo(() => {
    const source: Array<{
      thread: ThreadRecord;
      snippet?: string;
      projectLabel: string;
    }> = searchQuery.trim()
      ? searchResults.map((result) => ({
          thread: result.thread,
          snippet: result.snippet,
          projectLabel: projectNameForThread(result.thread, projects),
        }))
      : threads.map((thread) => ({
          thread,
          projectLabel: projectNameForThread(thread, projects),
        }));
    const order = new Map(source.map((item, index) => [item.thread.id, index]));
    return [...source].sort((left, right) => {
      const rank =
        Number(pinnedThreadSet.has(right.thread.id)) -
        Number(pinnedThreadSet.has(left.thread.id));
      return rank || (order.get(left.thread.id) ?? 0) - (order.get(right.thread.id) ?? 0);
    });
  }, [pinnedThreadSet, projects, searchQuery, searchResults, threads]);
  const pinnedThreadCount = visibleThreads.filter(({ thread }) =>
    pinnedThreadSet.has(thread.id),
  ).length;

  const contextItems: ContextMenuItem[] = useMemo(() => {
    if (!contextMenu) {
      return [];
    }
    if (contextMenu.target.kind === "project") {
      const project = contextMenu.target.project;
      const root = project.roots[0]?.path ?? "";
      const pinned = pinnedProjectSet.has(project.id);
      return [
        {
          id: "pin-project",
          label: pinned ? "取消置顶项目" : "置顶项目",
          icon: pinned ? <PinOff size={14} /> : <Pin size={14} />,
          onSelect: () => onToggleProjectPin(project.id),
        },
        {
          id: "new-thread-in-project",
          label: "在此项目新建会话",
          icon: <MessageSquarePlus size={14} />,
          separatorBefore: true,
          onSelect: () => onNewThreadInProject(project),
        },
        {
          id: "manage-project",
          label: "重命名或管理项目…",
          icon: <PencilLine size={14} />,
          onSelect: () => onManageProject(project),
        },
        {
          id: "reveal-project",
          label: "打开项目目录",
          icon: <ExternalLink size={14} />,
          separatorBefore: true,
          disabled: !root,
          onSelect: () => onRevealPath(root),
        },
        {
          id: "open-project-terminal",
          label: "在项目目录打开终端",
          icon: <TerminalSquare size={14} />,
          disabled: !root,
          onSelect: () => onOpenTerminal(root),
        },
        {
          id: "copy-project-path",
          label: "复制项目路径",
          icon: <Copy size={14} />,
          disabled: !root,
          onSelect: () => onCopyText(root, "项目路径"),
        },
      ];
    }
    const { thread, archived } = contextMenu.target;
    const pinned = pinnedThreadSet.has(thread.id);
    return [
      {
        id: "pin-thread",
        label: pinned ? "取消置顶对话" : "置顶对话",
        icon: pinned ? <PinOff size={14} /> : <Pin size={14} />,
        onSelect: () => onToggleThreadPin(thread.id),
      },
      {
        id: "rename-thread",
        label: "重命名对话…",
        icon: <PencilLine size={14} />,
        separatorBefore: true,
        onSelect: () => onRenameThread(thread),
      },
      {
        id: "fork-thread",
        label: "分叉对话",
        icon: <GitFork size={14} />,
        disabled: Boolean(thread.ephemeral),
        onSelect: () => onForkThread(thread),
      },
      {
        id: "archive-thread",
        label: archived ? "恢复到活动会话" : "归档对话",
        icon: archived ? <ArchiveRestore size={14} /> : <Archive size={14} />,
        separatorBefore: true,
        disabled: Boolean(thread.ephemeral),
        onSelect: () => onArchiveThreadToggle(thread, archived),
      },
      {
        id: "copy-thread-id",
        label: "复制会话 ID",
        icon: <Copy size={14} />,
        onSelect: () => onCopyText(thread.id, "会话 ID"),
      },
      {
        id: "delete-thread",
        label: "永久删除对话…",
        icon: <Trash2 size={14} />,
        tone: "danger",
        separatorBefore: true,
        onSelect: () => onDeleteThread(thread),
      },
    ];
  }, [
    contextMenu,
    onArchiveThreadToggle,
    onCopyText,
    onDeleteThread,
    onForkThread,
    onManageProject,
    onNewThreadInProject,
    onOpenTerminal,
    onRenameThread,
    onRevealPath,
    onToggleProjectPin,
    onToggleThreadPin,
    pinnedProjectSet,
    pinnedThreadSet,
  ]);

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <div className="brand-mark">C</div>
        <div className="brand-copy">
          <strong>Codex Desktop</strong>
          <span>Official CLI Workbench</span>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={onCollapse}
          title="收起侧栏 (Ctrl+B)"
          aria-label="收起侧栏"
        >
          <PanelLeftClose size={17} />
        </button>
      </div>

      <div className="sidebar__primary">
        <button type="button" className="new-thread-button" onClick={onNewThread}>
          <MessageSquarePlus size={17} />
          <span>新建会话</span>
          <kbd>Ctrl N</kbd>
        </button>
      </div>

      {approvalRequests.length > 0 && (
        <button
          type="button"
          className="approval-jump-banner"
          onClick={() => onOpenApproval(firstApprovalThreadId)}
          title="点击前往等待审批的对话"
        >
          <span className="approval-jump-banner__icon">
            <ShieldAlert size={17} />
            <i />
          </span>
          <span className="approval-jump-banner__copy">
            <strong>
              {approvalRequests.length === 1
                ? "有操作正在等待审批"
                : `${approvalRequests.length} 项操作等待审批`}
            </strong>
            <span>
              {firstApprovalThread
                ? threadTitle(firstApprovalThread)
                : firstApprovalThreadId
                  ? "后台会话需要你处理"
                  : "点击查看待处理请求"}
            </span>
          </span>
          <ChevronRight size={16} />
        </button>
      )}

      {completionAlerts.length > 0 && (
        <button
          type="button"
          className="completion-jump-banner"
          onClick={() => onOpenCompletion(completionAlerts[0].threadId)}
          title="点击查看已完成的对话"
        >
          <span className="completion-jump-banner__icon">
            <CheckCircle2 size={17} />
          </span>
          <span className="completion-jump-banner__copy">
            <strong>
              {completionAlerts.length === 1
                ? "后台对话已完成"
                : `${completionAlerts.length} 个对话已完成`}
            </strong>
            <span>{completionAlerts[0].title}</span>
          </span>
          <span className="completion-jump-banner__action">
            查看
            <ChevronRight size={14} />
          </span>
        </button>
      )}

      <div className="sidebar__search">
        <Search size={15} />
        <input
          ref={searchRef}
          value={searchQuery}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="搜索项目或对话内容..."
          aria-label="搜索项目和对话"
        />
        {searching ? (
          <LoaderCircle size={14} className="spin" />
        ) : searchQuery ? (
          <button
            type="button"
            className="search-clear"
            onClick={() => onSearchChange("")}
            aria-label="清空搜索"
          >
            <X size={13} />
          </button>
        ) : (
          <kbd>Ctrl K</kbd>
        )}
      </div>

      <section className="sidebar-section sidebar-section--projects">
        <div className="sidebar-section__header">
          <span>
            <Folder size={14} />
            工作区
          </span>
          <div className="sidebar-section__actions">
            <button
              type="button"
              className="icon-button icon-button--small"
              onClick={() => {
                if (terminalPath) {
                  onOpenTerminal(terminalPath);
                }
              }}
              disabled={!terminalPath}
              title={
                terminalPath
                  ? `在终端打开 ${terminalPath}`
                  : "请先选择项目或对话"
              }
              aria-label="在当前目录打开终端"
            >
              <TerminalSquare size={15} />
            </button>
            <button
              type="button"
              className="icon-button icon-button--small"
              onClick={onAddProject}
              title="添加本地项目"
              aria-label="添加本地项目"
            >
              <FolderPlus size={15} />
            </button>
          </div>
        </div>
        <div className="project-list">
          {!normalizedQuery && (
            <div
              className={`project-item ${selectedProjectId === null ? "is-active" : ""}`}
            >
              <button
                type="button"
                className="project-item__select"
                onClick={() => onSelectProject(null)}
              >
                <span className="project-item__icon project-item__icon--all">
                  <History size={15} />
                </span>
                <span className="project-item__copy">
                  <strong>所有项目</strong>
                  <span>查看全部会话历史</span>
                </span>
              </button>
            </div>
          )}
          {filteredProjects.map((project) => {
            const root = project.roots[0]?.path ?? "";
            const pinned = pinnedProjectSet.has(project.id);
            const approvalCount = approvalCountForProject(project);
            const completionCount = completionCountForProject(project);
            return (
              <div
                key={project.id}
                className={`project-item ${
                  selectedProjectId === project.id ? "is-active" : ""
                } ${pinned ? "is-pinned" : ""}`}
                title={root}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setContextMenu({
                    x: event.clientX,
                    y: event.clientY,
                    target: { kind: "project", project },
                  });
                }}
              >
                <button
                  type="button"
                  className="project-item__select"
                  onClick={() => onSelectProject(project.id)}
                >
                  <span className="project-item__icon">
                    {project.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="project-item__copy">
                    <strong>
                      {project.name}
                      {pinned && <Pin size={10} className="pin-mark" aria-label="已置顶" />}
                    </strong>
                    <span className="mono">{shortPath(root, 30)}</span>
                  </span>
                </button>
                {approvalCount > 0 && (
                  <span
                    className="project-approval-badge"
                    title={`${approvalCount} 项操作等待审批`}
                    aria-label={`${approvalCount} 项操作等待审批`}
                  >
                    <ShieldAlert size={12} />
                    {approvalCount}
                  </span>
                )}
                {completionCount > 0 && (
                  <span
                    className="project-completion-badge"
                    title={`${completionCount} 个对话已完成`}
                    aria-label={`${completionCount} 个对话已完成`}
                  >
                    <CheckCircle2 size={12} />
                    {completionCount}
                  </span>
                )}
                <button
                  type="button"
                  className="project-item__more"
                  onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    setContextMenu({
                      x: rect.right - 214,
                      y: rect.bottom + 4,
                      target: { kind: "project", project },
                    });
                  }}
                  title="项目菜单"
                  aria-label={`打开项目菜单 ${project.name}`}
                >
                  <MoreHorizontal size={15} />
                </button>
              </div>
            );
          })}
          {normalizedQuery && filteredProjects.length === 0 && (
            <div className="project-search-empty">
              <Search size={14} />
              没有匹配的项目
            </div>
          )}
          {projects.length === 0 && !normalizedQuery && (
            <button type="button" className="project-empty" onClick={onAddProject}>
              <Plus size={15} />
              添加第一个本地项目
            </button>
          )}
        </div>
      </section>

      <section className="sidebar-section sidebar-section--threads">
        <div className="sidebar-section__header">
          <span>
            <GitBranch size={14} />
            {searchQuery.trim()
              ? `搜索结果（${visibleThreads.length}）`
              : showArchived
                ? "已归档会话"
                : selectedProject
                  ? selectedProject.name
                  : "最近会话"}
          </span>
          <div className="sidebar-section__actions">
            <button
              type="button"
              className={`icon-button icon-button--small ${showArchived ? "is-active" : ""}`}
              onClick={onToggleArchived}
              title={showArchived ? "返回活动会话" : "查看已归档会话"}
              aria-label={showArchived ? "返回活动会话" : "查看已归档会话"}
            >
              {showArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
            </button>
            {!searchQuery.trim() && (
              <button
                type="button"
                className="icon-button icon-button--small"
                onClick={onRefreshThreads}
                title="刷新会话"
                aria-label="刷新会话"
              >
                <RefreshCw size={14} className={loadingThreads ? "spin" : ""} />
              </button>
            )}
          </div>
        </div>

        <div className="thread-list">
          {loadingThreads && visibleThreads.length === 0 && (
            <div className="sidebar-loading">
              <LoaderCircle size={15} className="spin" />
              加载会话...
            </div>
          )}
          {!loadingThreads && visibleThreads.length === 0 && (
            <div className="sidebar-empty">
              <MoreHorizontal size={20} />
              <p>{searchQuery.trim() ? "没有匹配的会话" : "这里还没有会话"}</p>
              {!searchQuery.trim() && !showArchived && (
                <button type="button" className="button button--small" onClick={onNewThread}>
                  新建会话
                </button>
              )}
            </div>
          )}
          {visibleThreads.map(({ thread, snippet, projectLabel }, index) => {
            const pinned = pinnedThreadSet.has(thread.id);
            const approvalCount = approvalByThread.get(thread.id) ?? 0;
            const completed = completionByThread.has(thread.id);
            const showProjectGroup =
              Boolean(searchQuery.trim()) &&
              (index === 0 ||
                visibleThreads[index - 1]?.projectLabel !== projectLabel);
            return (
              <Fragment key={thread.id}>
                {!searchQuery.trim() &&
                  index === pinnedThreadCount &&
                  pinnedThreadCount > 0 &&
                  pinnedThreadCount < visibleThreads.length && (
                    <div className="thread-list__divider">
                      <span>其他对话</span>
                    </div>
                  )}
                {showProjectGroup && (
                  <div className="search-result-group">
                    <Folder size={12} />
                    <span>{projectLabel}</span>
                  </div>
                )}
                <button
                  type="button"
                  className={`thread-item ${
                    selectedThreadId === thread.id ? "is-active" : ""
                  } ${pinned ? "is-pinned" : ""} ${
                    approvalCount > 0 ? "has-approval" : ""
                  } ${completed ? "has-completion" : ""}`}
                  onClick={() => onSelectThread(thread.id)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setContextMenu({
                      x: event.clientX,
                      y: event.clientY,
                      target: { kind: "thread", thread, archived: showArchived },
                    });
                  }}
                  title={`${threadTitle(thread)}\n${thread.cwd}\n右键打开菜单`}
                >
                  <div className="thread-item__top">
                    <span className="thread-item__title">{threadTitle(thread)}</span>
                    {pinned && <Pin size={11} className="pin-mark" aria-label="已置顶" />}
                    {approvalCount > 0 && (
                      <span
                        className="approval-row-badge"
                        aria-label={`${approvalCount} 项操作等待审批`}
                      >
                        <ShieldAlert size={11} />
                        待审批
                      </span>
                    )}
                    {completed && approvalCount === 0 && (
                      <span
                        className="completion-row-badge"
                        aria-label="对话已完成"
                      >
                        <CheckCircle2 size={11} />
                        已完成
                      </span>
                    )}
                    <ThreadStatusDot thread={thread} />
                  </div>
                  {snippet && (
                    <p className="thread-item__snippet">
                      <HighlightedSnippet text={snippet} query={searchQuery} />
                    </p>
                  )}
                  <div className="thread-item__meta">
                    <span className="mono">
                      {searchQuery.trim() ? projectLabel : basename(thread.cwd)}
                    </span>
                    <span>{formatRelativeTime(thread.updatedAt)}</span>
                  </div>
                </button>
              </Fragment>
            );
          })}
        </div>
      </section>

      <div className="sidebar__footer">
        <span className="sidebar__footer-note">
          <span className="privacy-dot" />
          使用本机 Codex 配置
        </span>
        <button
          type="button"
          className="icon-button"
          onClick={onThemeToggle}
          title={theme === "dark" ? "切换到浅色主题" : "切换到深色主题"}
          aria-label="切换主题"
        >
          {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={contextItems}
          label={
            contextMenu.target.kind === "project" ? "项目上下文菜单" : "对话上下文菜单"
          }
          onClose={() => setContextMenu(null)}
        />
      )}
    </aside>
  );
}
