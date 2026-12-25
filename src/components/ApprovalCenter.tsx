import {
  AlertTriangle,
  Check,
  FilePenLine,
  Globe2,
  MessageCircleQuestion,
  ShieldAlert,
  TerminalSquare,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type {
  ServerRequestEnvelope,
  ThreadRecord,
  ThreadItem,
} from "../shared/contracts";
import { prettyJson, shortPath } from "../lib/format";
import { DiffView } from "./DiffView";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function requestThreadId(request: ServerRequestEnvelope): string | null {
  const threadId = request.params.threadId;
  if (typeof threadId === "string") {
    return threadId;
  }
  const legacyId = request.params.conversationId;
  return typeof legacyId === "string" ? legacyId : null;
}

function findItem(
  thread: ThreadRecord | null,
  itemId: string | undefined,
): ThreadItem | null {
  if (!thread || !itemId) {
    return null;
  }
  for (const turn of thread.turns) {
    const item = turn.items.find((candidate) => candidate.id === itemId);
    if (item) {
      return item;
    }
  }
  return null;
}

function DecisionButton({
  children,
  tone = "neutral",
  onClick,
}: {
  children: React.ReactNode;
  tone?: "primary" | "danger" | "neutral";
  onClick: () => void;
}) {
  return (
    <button type="button" className={`button button--${tone}`} onClick={onClick}>
      {children}
    </button>
  );
}

function CommandApproval({
  request,
  onRespond,
}: {
  request: ServerRequestEnvelope;
  onRespond: (id: string | number, response: unknown) => void;
}) {
  const params = request.params;
  const command =
    typeof params.command === "string"
      ? params.command
      : Array.isArray(params.command)
        ? params.command.map(String).join(" ")
        : "（未提供命令文本）";
  const cwd = stringValue(params.cwd, "未知工作目录");
  const reason = typeof params.reason === "string" ? params.reason : null;
  const available = Array.isArray(params.availableDecisions)
    ? (params.availableDecisions as unknown[])
    : null;
  const decisions = available && available.length > 0 ? available : ["accept", "acceptForSession", "decline", "cancel"];
  const isLegacy = request.method === "execCommandApproval";

  const respond = (decision: unknown) => {
    if (isLegacy) {
      const mapped =
        decision === "accept"
          ? "approved"
          : decision === "acceptForSession"
            ? "approved_for_session"
            : decision === "cancel"
              ? "abort"
              : { denied: { rejection: "用户在 Codex CLI Desktop 中拒绝了该命令。" } };
      onRespond(request.id, { decision: mapped });
      return;
    }
    onRespond(request.id, { decision });
  };

  const labelFor = (decision: unknown): { label: string; tone: "primary" | "danger" | "neutral" } => {
    if (decision === "accept") {
      return { label: "允许一次", tone: "primary" };
    }
    if (decision === "acceptForSession") {
      return { label: "本会话允许", tone: "neutral" };
    }
    if (decision === "decline") {
      return { label: "拒绝", tone: "danger" };
    }
    if (decision === "cancel") {
      return { label: "取消任务", tone: "neutral" };
    }
    const objectDecision = asRecord(decision);
    if ("acceptWithExecpolicyAmendment" in objectDecision) {
      return { label: "允许并记住规则", tone: "primary" };
    }
    if ("applyNetworkPolicyAmendment" in objectDecision) {
      return { label: "允许该网络策略", tone: "primary" };
    }
    return { label: "提交此选项", tone: "neutral" };
  };

  return (
    <div className="approval-card">
      <div className="approval-card__heading">
        <span className="approval-icon approval-icon--command">
          <TerminalSquare size={18} />
        </span>
        <div>
          <h3>命令执行审批</h3>
          <p>{reason || "Codex 需要在工作区中运行以下命令。"}</p>
        </div>
        <span className="approval-risk">官方审批请求</span>
      </div>
      <pre className="approval-command">{command}</pre>
      <div className="approval-context">
        <span>执行目录</span>
        <code>{cwd}</code>
      </div>
      <div className="approval-actions">
        {decisions.map((decision, index) => {
          const { label, tone } = labelFor(decision);
          return (
            <DecisionButton key={`${label}-${index}`} tone={tone} onClick={() => respond(decision)}>
              {tone === "primary" ? <Check size={14} /> : tone === "danger" ? <X size={14} /> : null}
              {label}
            </DecisionButton>
          );
        })}
      </div>
    </div>
  );
}

function FileApproval({
  request,
  thread,
  onRespond,
}: {
  request: ServerRequestEnvelope;
  thread: ThreadRecord | null;
  onRespond: (id: string | number, response: unknown) => void;
}) {
  const params = request.params;
  const item = findItem(
    thread,
    typeof params.itemId === "string" ? params.itemId : undefined,
  );
  const modernChanges =
    item && Array.isArray(item.changes)
      ? (item.changes as Array<Record<string, unknown>>)
      : [];
  const legacyChanges = asRecord(params.fileChanges);
  const legacyEntries = Object.entries(legacyChanges).map(([filePath, change]) => {
    const value = asRecord(change);
    const type = stringValue(value.type, "update");
    return {
      path: filePath,
      kind: { type },
      diff:
        type === "update"
          ? stringValue(value.unified_diff)
          : `${type === "add" ? "新增文件" : "删除文件"}\n${stringValue(value.content)}`,
    };
  });
  const changes = modernChanges.length > 0 ? modernChanges : legacyEntries;
  const respond = (decision: "accept" | "acceptForSession" | "decline" | "cancel") => {
    if (request.method === "applyPatchApproval") {
      const mapped =
        decision === "accept"
          ? "approved"
          : decision === "acceptForSession"
            ? "approved_for_session"
            : decision === "cancel"
              ? "abort"
              : { denied: { rejection: "用户在 Codex CLI Desktop 中拒绝了文件修改。" } };
      onRespond(request.id, { decision: mapped });
      return;
    }
    onRespond(request.id, { decision });
  };

  return (
    <div className="approval-card">
      <div className="approval-card__heading">
        <span className="approval-icon approval-icon--file">
          <FilePenLine size={18} />
        </span>
        <div>
          <h3>文件修改审批</h3>
          <p>
            {stringValue(params.reason) ||
              "Codex 请求应用以下文件修改。请检查 Diff 后再决定。"}
          </p>
        </div>
        <span className="approval-risk">官方审批请求</span>
      </div>
      {typeof params.grantRoot === "string" && params.grantRoot && (
        <div className="approval-context">
          <span>额外写入根目录</span>
          <code>{params.grantRoot}</code>
        </div>
      )}
      <div className="approval-file-changes">
        {changes.length === 0 ? (
          <div className="empty-inline">尚未收到该修改的 Diff；拒绝可避免继续执行。</div>
        ) : (
          changes.map((change, index) => {
            const kind = asRecord(change.kind);
            return (
              <details
                className="approval-file-change"
                key={`${stringValue(change.path)}-${index}`}
                open={index === 0}
              >
                <summary>
                  <span className="mono">{stringValue(change.path)}</span>
                  <span className="change-kind">
                    {stringValue(kind.type, "update").toUpperCase()}
                  </span>
                </summary>
                <DiffView diff={stringValue(change.diff)} />
              </details>
            );
          })
        )}
      </div>
      <div className="approval-actions">
        <DecisionButton tone="primary" onClick={() => respond("accept")}>
          <Check size={14} />
          允许一次
        </DecisionButton>
        <DecisionButton tone="neutral" onClick={() => respond("acceptForSession")}>
          本会话允许
        </DecisionButton>
        <DecisionButton tone="danger" onClick={() => respond("decline")}>
          <X size={14} />
          拒绝
        </DecisionButton>
        <DecisionButton tone="neutral" onClick={() => respond("cancel")}>
          取消任务
        </DecisionButton>
      </div>
    </div>
  );
}

function PermissionApproval({
  request,
  onRespond,
}: {
  request: ServerRequestEnvelope;
  onRespond: (id: string | number, response: unknown) => void;
}) {
  const params = request.params;
  const requested = asRecord(params.permissions);
  const network = requested.network;
  const fileSystem = requested.fileSystem;
  const grant = (scope: "turn" | "session") => {
    const permissions: Record<string, unknown> = {};
    if (network !== null && network !== undefined) {
      permissions.network = network;
    }
    if (fileSystem !== null && fileSystem !== undefined) {
      permissions.fileSystem = fileSystem;
    }
    onRespond(request.id, { permissions, scope });
  };
  const deny = () => {
    onRespond(request.id, { permissions: {}, scope: "turn" });
  };
  return (
    <div className="approval-card">
      <div className="approval-card__heading">
        <span className="approval-icon approval-icon--permission">
          <ShieldAlert size={18} />
        </span>
        <div>
          <h3>额外权限审批</h3>
          <p>{stringValue(params.reason) || "Codex 请求临时扩展当前沙箱权限。"}</p>
        </div>
        <span className="approval-risk">高权限</span>
      </div>
      <div className="approval-context">
        <span>工作目录</span>
        <code>{stringValue(params.cwd, "未知")}</code>
      </div>
      <div className="permission-grid">
        {fileSystem !== null && fileSystem !== undefined && (
          <div>
            <strong>文件系统</strong>
            <pre>{prettyJson(fileSystem)}</pre>
          </div>
        )}
        {network !== null && network !== undefined && (
          <div>
            <strong>
              <Globe2 size={13} /> 网络
            </strong>
            <pre>{prettyJson(network)}</pre>
          </div>
        )}
      </div>
      <div className="approval-actions">
        <DecisionButton tone="primary" onClick={() => grant("turn")}>
          本回合允许
        </DecisionButton>
        <DecisionButton tone="neutral" onClick={() => grant("session")}>
          本会话允许
        </DecisionButton>
        <DecisionButton tone="danger" onClick={deny}>
          拒绝
        </DecisionButton>
      </div>
    </div>
  );
}

function UserInputApproval({
  request,
  onRespond,
}: {
  request: ServerRequestEnvelope;
  onRespond: (id: string | number, response: unknown) => void;
}) {
  const questions = Array.isArray(request.params.questions)
    ? (request.params.questions as Array<Record<string, unknown>>)
    : [];
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const submit = () => {
    const payload: Record<string, { answers: string[] }> = {};
    for (const question of questions) {
      const id = stringValue(question.id);
      const value = answers[id]?.trim();
      if (id && value) {
        payload[id] = { answers: [value] };
      }
    }
    onRespond(request.id, { answers: payload });
  };

  return (
    <div className="approval-card">
      <div className="approval-card__heading">
        <span className="approval-icon approval-icon--question">
          <MessageCircleQuestion size={18} />
        </span>
        <div>
          <h3>Codex 需要你的输入</h3>
          <p>回答以下问题后，当前任务将继续执行。</p>
        </div>
      </div>
      <div className="question-list">
        {questions.map((question) => {
          const id = stringValue(question.id);
          const options = Array.isArray(question.options)
            ? (question.options as Array<Record<string, unknown>>)
            : [];
          const value = answers[id] || "";
          return (
            <div className="question-item" key={id}>
              <label htmlFor={`question-${id}`}>
                <strong>{stringValue(question.header, "问题")}</strong>
                <span>{stringValue(question.question)}</span>
              </label>
              {options.length > 0 && (
                <div className="question-options">
                  {options.map((option, index) => {
                    const label = stringValue(option.label, `选项 ${index + 1}`);
                    return (
                      <button
                        type="button"
                        key={label}
                        className={value === label ? "selected" : ""}
                        onClick={() => setAnswers((current) => ({ ...current, [id]: label }))}
                        title={stringValue(option.description)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
              {(question.isOther || options.length === 0) && (
                <input
                  id={`question-${id}`}
                  type={question.isSecret ? "password" : "text"}
                  value={value}
                  onChange={(event) =>
                    setAnswers((current) => ({ ...current, [id]: event.target.value }))
                  }
                  placeholder={question.isSecret ? "输入敏感内容（不会显示）" : "输入回答"}
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="approval-actions">
        <DecisionButton tone="primary" onClick={submit}>
          提交回答
        </DecisionButton>
      </div>
    </div>
  );
}

function ElicitationApproval({
  request,
  onRespond,
}: {
  request: ServerRequestEnvelope;
  onRespond: (id: string | number, response: unknown) => void;
}) {
  const params = request.params;
  const respond = (action: "accept" | "decline" | "cancel") => {
    onRespond(request.id, { action, content: null, _meta: null });
  };
  const url = typeof params.url === "string" ? params.url : null;
  return (
    <div className="approval-card">
      <div className="approval-card__heading">
        <span className="approval-icon approval-icon--mcp">
          <AlertTriangle size={18} />
        </span>
        <div>
          <h3>MCP 请求 · {stringValue(params.serverName, "Server")}</h3>
          <p>{stringValue(params.message, "外部 MCP Server 请求用户交互。")}</p>
        </div>
      </div>
      {url && (
        <div className="approval-context">
          <span>授权地址</span>
          <button
            type="button"
            className="link-button mono"
            onClick={() => void window.codexDesktop.openExternal(url)}
          >
            {shortPath(url, 80)}
          </button>
        </div>
      )}
      {!url && Boolean(params.requestedSchema) && (
        <pre className="json-output">{prettyJson(params.requestedSchema).slice(0, 4_000)}</pre>
      )}
      <div className="approval-actions">
        <DecisionButton tone="primary" onClick={() => respond("accept")}>
          接受
        </DecisionButton>
        <DecisionButton tone="danger" onClick={() => respond("decline")}>
          拒绝
        </DecisionButton>
        <DecisionButton tone="neutral" onClick={() => respond("cancel")}>
          取消
        </DecisionButton>
      </div>
    </div>
  );
}

export function ApprovalCard({
  request,
  thread,
  onRespond,
}: {
  request: ServerRequestEnvelope;
  thread: ThreadRecord | null;
  onRespond: (id: string | number, response: unknown) => void;
}) {
  if (
    request.method === "item/commandExecution/requestApproval" ||
    request.method === "execCommandApproval"
  ) {
    return <CommandApproval request={request} onRespond={onRespond} />;
  }
  if (
    request.method === "item/fileChange/requestApproval" ||
    request.method === "applyPatchApproval"
  ) {
    return <FileApproval request={request} thread={thread} onRespond={onRespond} />;
  }
  if (request.method === "item/permissions/requestApproval") {
    return <PermissionApproval request={request} onRespond={onRespond} />;
  }
  if (request.method === "item/tool/requestUserInput") {
    return <UserInputApproval request={request} onRespond={onRespond} />;
  }
  if (request.method === "mcpServer/elicitation/request") {
    return <ElicitationApproval request={request} onRespond={onRespond} />;
  }
  return (
    <div className="approval-card">
      <div className="approval-card__heading">
        <span className="approval-icon">
          <AlertTriangle size={18} />
        </span>
        <div>
          <h3>官方协议请求 · {request.method}</h3>
          <p>当前版本 UI 尚未提供该请求的专用表单，可查看原始参数后拒绝。</p>
        </div>
      </div>
      <pre className="json-output">{prettyJson(request.params)}</pre>
      <div className="approval-actions">
        <DecisionButton tone="danger" onClick={() => onRespond(request.id, { decision: "decline" })}>
          拒绝
        </DecisionButton>
        <DecisionButton tone="neutral" onClick={() => onRespond(request.id, { decision: "cancel" })}>
          取消
        </DecisionButton>
      </div>
    </div>
  );
}

export function ApprovalCenter({
  requests,
  thread,
  onRespond,
  compact = false,
}: {
  requests: ServerRequestEnvelope[];
  thread: ThreadRecord | null;
  onRespond: (id: string | number, response: unknown) => void;
  compact?: boolean;
}) {
  const ordered = useMemo(
    () =>
      [...requests].sort((left, right) => {
        const leftCurrent = requestThreadId(left) === thread?.id ? 0 : 1;
        const rightCurrent = requestThreadId(right) === thread?.id ? 0 : 1;
        return leftCurrent - rightCurrent || left.receivedAt - right.receivedAt;
      }),
    [requests, thread?.id],
  );
  const stackRef = useRef<HTMLDivElement>(null);
  const scrollbarDragRef = useRef<{
    startY: number;
    maxScroll: number;
    maxThumbTravel: number;
  } | null>(null);
  const [scrollMetrics, setScrollMetrics] = useState({
    clientHeight: 0,
    scrollHeight: 0,
    scrollTop: 0,
  });
  const [draggingScrollbar, setDraggingScrollbar] = useState(false);

  const updateScrollMetrics = useCallback(() => {
    const stack = stackRef.current;
    if (!stack) {
      return;
    }
    setScrollMetrics({
      clientHeight: stack.clientHeight,
      scrollHeight: stack.scrollHeight,
      scrollTop: stack.scrollTop,
    });
  }, []);

  useEffect(() => {
    if (compact || ordered.length === 0) {
      return;
    }
    updateScrollMetrics();
    const stack = stackRef.current;
    if (!stack) {
      return;
    }
    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(updateScrollMetrics);
    resizeObserver?.observe(stack);
    for (const child of Array.from(stack.children)) {
      resizeObserver?.observe(child);
    }
    window.addEventListener("resize", updateScrollMetrics);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updateScrollMetrics);
    };
  }, [compact, ordered, updateScrollMetrics]);

  if (ordered.length === 0) {
    return null;
  }

  const cards = ordered.map((request) => (
    <ApprovalCard
      key={`${request.id}-${request.receivedAt}`}
      request={request}
      thread={thread}
      onRespond={onRespond}
    />
  ));

  if (compact) {
    return (
      <div
        className="approval-stack approval-stack--compact"
        role="region"
        aria-label="审批内容，可上下滚动查看完整命令和审批按钮"
        tabIndex={0}
      >
        {cards}
      </div>
    );
  }

  const maxScroll = Math.max(
    0,
    scrollMetrics.scrollHeight - scrollMetrics.clientHeight,
  );
  const hasScrollableContent = maxScroll > 1;
  const trackHeight = scrollMetrics.clientHeight;
  const thumbHeight = hasScrollableContent
    ? Math.max(
        48,
        Math.min(
          trackHeight,
          (scrollMetrics.clientHeight / scrollMetrics.scrollHeight) *
            trackHeight,
        ),
      )
    : trackHeight;
  const maxThumbTravel = Math.max(0, trackHeight - thumbHeight);
  const thumbTop =
    maxScroll > 0 ? (scrollMetrics.scrollTop / maxScroll) * maxThumbTravel : 0;
  const scrollPercentage =
    maxScroll > 0
      ? Math.min(100, Math.max(0, Math.round((scrollMetrics.scrollTop / maxScroll) * 100)))
      : 0;

  const handleScrollbarPointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const stack = stackRef.current;
    if (!stack || maxScroll <= 0 || maxThumbTravel <= 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    scrollbarDragRef.current = {
      startY: event.clientY,
      maxScroll,
      maxThumbTravel,
    };
    setDraggingScrollbar(true);
  };

  const handleScrollbarPointerMove = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const stack = stackRef.current;
    const drag = scrollbarDragRef.current;
    if (!stack || !drag) {
      return;
    }
    const deltaY = event.clientY - drag.startY;
    const nextScrollTop =
      (deltaY / drag.maxThumbTravel) * drag.maxScroll;
    stack.scrollTop = Math.max(0, Math.min(drag.maxScroll, nextScrollTop));
    updateScrollMetrics();
  };

  const endScrollbarDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!scrollbarDragRef.current) {
      return;
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    scrollbarDragRef.current = null;
    setDraggingScrollbar(false);
  };

  const jumpToTrackPosition = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (event.target !== event.currentTarget) {
      return;
    }
    const stack = stackRef.current;
    if (!stack || maxScroll <= 0) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(
      1,
      Math.max(0, (event.clientY - rect.top) / rect.height),
    );
    stack.scrollTop = ratio * maxScroll;
    updateScrollMetrics();
  };

  return (
    <div className="approval-scroll-shell">
      <div
        ref={stackRef}
        className="approval-stack"
        role="region"
        aria-label="审批内容，可上下滚动查看完整命令和审批按钮"
        tabIndex={0}
        title="上下拖动右侧滚动条查看完整命令和审批按钮"
        onScroll={updateScrollMetrics}
      >
        {cards}
      </div>
      {hasScrollableContent && (
        <div
          className="approval-scrollbar"
          role="scrollbar"
          aria-label="审批内容竖向滚动条"
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={scrollPercentage}
          title="上下拖动查看完整命令和审批按钮"
          onPointerDown={jumpToTrackPosition}
        >
          <div
            className={`approval-scrollbar__thumb ${
              draggingScrollbar ? "is-dragging" : ""
            }`}
            style={{
              height: `${thumbHeight}px`,
              transform: `translateY(${thumbTop}px)`,
            }}
            onPointerDown={handleScrollbarPointerDown}
            onPointerMove={handleScrollbarPointerMove}
            onPointerUp={endScrollbarDrag}
            onPointerCancel={endScrollbarDrag}
            onLostPointerCapture={endScrollbarDrag}
          />
        </div>
      )}
    </div>
  );
}
