import Anser from "anser";
import {
  Bot,
  Braces,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  CircleDashed,
  Clock3,
  FileCode2,
  Globe2,
  Image as ImageIcon,
  ListChecks,
  LoaderCircle,
  ServerCog,
  TerminalSquare,
  Users,
  XCircle,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type {
  ThreadItem,
  ThreadRecord,
  TurnRecord,
  UserInput,
} from "../shared/contracts";
import { formatDuration, formatTimestamp } from "../lib/format";
import {
  INITIAL_CONVERSATION_TURNS,
  conversationTurnWindow,
  loadMoreConversationTurns,
} from "../lib/conversationWindow";
import { DiffView } from "./DiffView";
import { MarkdownView } from "./MarkdownView";

interface OptimisticMessage {
  text: string;
  images: Array<{ path: string; name: string; dataUrl: string }>;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => String(item)) : [];
}

function statusIcon(status: string): ReactNode {
  if (["completed", "success", "succeeded"].includes(status)) {
    return <CheckCircle2 size={14} />;
  }
  if (["failed", "error", "declined", "interrupted"].includes(status)) {
    return <XCircle size={14} />;
  }
  if (["inProgress", "in_progress", "running", "pending"].includes(status)) {
    return <LoaderCircle size={14} className="spin" />;
  }
  return <CircleDashed size={14} />;
}

function isQuietSuccess(status: string): boolean {
  return ["completed", "success", "succeeded"].includes(status);
}

function UserMessage({ item }: { item: ThreadItem }) {
  const content = Array.isArray(item.content) ? (item.content as UserInput[]) : [];
  const textParts = content
    .filter((part) => part.type === "text")
    .map((part) => part.text || "");
  const mediaParts = content.filter((part) =>
    ["image", "localImage", "audio", "localAudio"].includes(part.type),
  );
  return (
    <div className="message message--user">
      <div className="message__avatar">你</div>
      <div className="message__body user-message">
        {textParts.map((text, index) => (
          <p key={index}>{text}</p>
        ))}
        {mediaParts.length > 0 && (
          <div className="attachment-list">
            {mediaParts.map((part, index) => (
              <span className="attachment-chip" key={index}>
                <ImageIcon size={13} />
                {part.name || part.path?.split(/[\\/]/).pop() || part.fileId || "附件"}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AgentMessage({ item, streaming }: { item: ThreadItem; streaming: boolean }) {
  const text = stringValue(item.text);
  return (
    <div className="message message--assistant">
      <div className="message__avatar assistant-avatar">
        <Bot size={16} />
      </div>
      <div className="message__body">
        {text ? (
          <MarkdownView>{text}</MarkdownView>
        ) : streaming ? (
          <div className="typing-indicator">
            <span />
            <span />
            <span />
          </div>
        ) : (
          <span className="muted">空回复</span>
        )}
        {streaming && text && <span className="stream-caret" aria-label="正在生成" />}
      </div>
    </div>
  );
}

function ReasoningCard({ item }: { item: ThreadItem }) {
  const summary = stringArray(item.summary).filter(Boolean);
  const content = stringArray(item.content).filter(Boolean);
  if (summary.length === 0 && content.length === 0) {
    return null;
  }
  return (
    <details className="activity-card reasoning-card">
      <summary>
        <span className="activity-card__title">
          <Braces size={15} />
          推理摘要
        </span>
        <span className="activity-card__meta">官方 App Server 输出</span>
        <ChevronDown size={15} className="details-chevron" />
      </summary>
      <div className="activity-card__content reasoning-content">
        {summary.map((part, index) => (
          <p key={`summary-${index}`}>{part}</p>
        ))}
        {content.map((part, index) => (
          <p className="reasoning-raw" key={`content-${index}`}>
            {part}
          </p>
        ))}
      </div>
    </details>
  );
}

function AnsiOutput({ output }: { output: string }) {
  const tokens = Anser.ansiToJson(output, {
    use_classes: false,
    remove_empty: true,
  });
  return (
    <pre className="terminal-output">
      {tokens.map((token, index) => (
        <span
          key={index}
          style={{
            color: token.fg || undefined,
            backgroundColor: token.bg || undefined,
            fontWeight: token.decorations.includes("bold") ? 700 : undefined,
            fontStyle: token.decorations.includes("italic") ? "italic" : undefined,
            textDecoration: token.decorations.includes("underline") ? "underline" : undefined,
          }}
        >
          {token.content}
        </span>
      ))}
    </pre>
  );
}

function CommandCard({ item }: { item: ThreadItem }) {
  const status = stringValue(item.status, "unknown");
  const output = stringValue(item.aggregatedOutput);
  const command = stringValue(item.command);
  const cwd = stringValue(item.cwd);
  const exitCode = typeof item.exitCode === "number" ? item.exitCode : null;
  const quietSuccess = status === "completed" && (exitCode === null || exitCode === 0);
  const pillStatus = status === "completed" && exitCode !== null && exitCode !== 0 ? "failed" : status;
  return (
    <details
      className={`activity-card command-card ${quietSuccess ? "activity-card--quiet-success" : ""}`}
      open={status === "inProgress"}
    >
      <summary title={quietSuccess ? "命令执行成功" : undefined}>
        <span className="activity-card__title">
          <TerminalSquare size={15} />
          <span className="mono truncate">{command || "终端命令"}</span>
        </span>
        {!quietSuccess && (
          <span className={`status-pill status-pill--${pillStatus}`}>
            {statusIcon(pillStatus)}
            {status === "inProgress"
              ? "运行中"
              : status === "completed"
                ? `退出 ${exitCode ?? "?"}`
                : status === "declined"
                  ? "已拒绝"
                  : "失败"}
          </span>
        )}
        <ChevronDown size={15} className="details-chevron" />
      </summary>
      <div className="activity-card__content">
        <div className="command-meta">
          <span className="mono">{cwd || "未知目录"}</span>
          {item.durationMs ? <span>{formatDuration(Number(item.durationMs))}</span> : null}
        </div>
        {output ? (
          <AnsiOutput output={output} />
        ) : (
          <div className="empty-inline">
            {status === "inProgress" ? "等待命令输出..." : "没有输出"}
          </div>
        )}
      </div>
    </details>
  );
}

function FileChangeCard({ item }: { item: ThreadItem }) {
  const changes = Array.isArray(item.changes)
    ? item.changes.map((change) => asRecord(change))
    : [];
  const status = stringValue(item.status, "unknown");
  const quietSuccess = status === "completed";
  return (
    <details
      className={`activity-card file-change-card ${quietSuccess ? "activity-card--quiet-success" : ""}`}
      open={status === "inProgress"}
    >
      <summary title={quietSuccess ? "文件变更已应用" : undefined}>
        <span className="activity-card__title">
          <FileCode2 size={15} />
          文件变更
          <span className="count-badge">{changes.length}</span>
        </span>
        {!quietSuccess && (
          <span className={`status-pill status-pill--${status}`}>
            {statusIcon(status)}
            {status === "inProgress" ? "修改中" : status === "declined" ? "已拒绝" : "失败"}
          </span>
        )}
        <ChevronDown size={15} className="details-chevron" />
      </summary>
      <div className="activity-card__content file-change-list">
        {changes.length === 0 ? (
          <div className="empty-inline">尚无文件变更数据</div>
        ) : (
          changes.map((change, index) => {
            const kind = asRecord(change.kind);
            const kindType = stringValue(kind.type, "update");
            const changePath = stringValue(change.path);
            return (
              <div className="file-change-entry" key={`${changePath}-${index}`}>
                <div className="file-change-entry__header">
                  <span className={`change-kind change-kind--${kindType}`}>
                    {kindType === "add" ? "ADD" : kindType === "delete" ? "DEL" : "MOD"}
                  </span>
                  <span className="mono">{changePath}</span>
                </div>
                <DiffView diff={stringValue(change.diff)} />
              </div>
            );
          })
        )}
      </div>
    </details>
  );
}

function McpCard({ item }: { item: ThreadItem }) {
  const status = stringValue(item.status, "unknown");
  const quietSuccess = isQuietSuccess(status);
  const server = stringValue(item.server, "MCP");
  const tool = stringValue(item.tool, "tool");
  const error = item.error ? JSON.stringify(item.error, null, 2) : "";
  const result = item.result ? JSON.stringify(item.result, null, 2) : "";
  return (
    <details
      className={`activity-card mcp-card ${quietSuccess ? "activity-card--quiet-success" : ""}`}
      open={status === "inProgress"}
    >
      <summary title={quietSuccess ? "工具调用成功" : undefined}>
        <span className="activity-card__title">
          <ServerCog size={15} />
          <span>
            {server} / {tool}
          </span>
        </span>
        {!quietSuccess && (
          <span className={`status-pill status-pill--${status}`}>
            {statusIcon(status)}
            {status}
          </span>
        )}
        <ChevronDown size={15} className="details-chevron" />
      </summary>
      <div className="activity-card__content">
        <pre className="json-output">{JSON.stringify(item.arguments, null, 2)}</pre>
        {error && <pre className="json-output json-output--error">{error}</pre>}
        {result && <pre className="json-output">{result}</pre>}
      </div>
    </details>
  );
}

function SubagentCard({ item }: { item: ThreadItem }) {
  const isActivity = item.type === "subAgentActivity";
  const tool = isActivity
    ? stringValue(item.kind, "activity")
    : stringValue(item.tool, "subagent");
  const status = stringValue(item.status, isActivity ? "completed" : "unknown");
  const quietSuccess = isQuietSuccess(status);
  const prompt = stringValue(item.prompt);
  const receivers = Array.isArray(item.receiverThreadIds)
    ? item.receiverThreadIds.map(String)
    : item.agentThreadId
      ? [String(item.agentThreadId)]
      : [];
  return (
    <details
      className={`activity-card subagent-card ${quietSuccess ? "activity-card--quiet-success" : ""}`}
    >
      <summary title={quietSuccess ? "Subagent 已完成" : undefined}>
        <span className="activity-card__title">
          <Users size={15} />
          Subagent · {tool}
        </span>
        {!quietSuccess && (
          <span className={`status-pill status-pill--${status}`}>
            {statusIcon(status)}
            {status}
          </span>
        )}
        <ChevronDown size={15} className="details-chevron" />
      </summary>
      <div className="activity-card__content">
        {prompt && <p>{prompt}</p>}
        {item.model ? <div className="meta-row">模型：{String(item.model)}</div> : null}
        {receivers.length > 0 && (
          <div className="meta-row mono">Agent: {receivers.join(", ")}</div>
        )}
        {!isActivity && item.agentsStates ? (
          <pre className="json-output">{JSON.stringify(item.agentsStates, null, 2)}</pre>
        ) : null}
      </div>
    </details>
  );
}

function GenericActivity({ item }: { item: ThreadItem }) {
  const type = stringValue(item.type, "activity");
  if (type === "plan") {
    return (
      <div className="plan-card">
        <div className="plan-card__heading">
          <ListChecks size={15} />
          计划
        </div>
        <MarkdownView>{stringValue(item.text)}</MarkdownView>
      </div>
    );
  }
  if (type === "webSearch") {
    const action = asRecord(item.action);
    return (
      <details className="activity-card">
        <summary>
          <span className="activity-card__title">
            <Globe2 size={15} />
            网页搜索
          </span>
          <span className="activity-card__meta">
            {stringValue(action.query, stringValue(action.type, "web"))}
          </span>
          <ChevronDown size={15} className="details-chevron" />
        </summary>
        <div className="activity-card__content">
          <pre className="json-output">{JSON.stringify(item, null, 2)}</pre>
        </div>
      </details>
    );
  }
  if (type === "functionCallOutput") {
    return (
      <details className="activity-card">
        <summary>
          <span className="activity-card__title">
            <Braces size={15} />
            工具输出 · {stringValue(item.name, "tool")}
          </span>
          <ChevronDown size={15} className="details-chevron" />
        </summary>
        <div className="activity-card__content">
          <pre className="json-output">{JSON.stringify(item.output, null, 2)}</pre>
        </div>
      </details>
    );
  }
  if (type === "contextCompaction") {
    return (
      <div className="timeline-notice">
        <Clock3 size={14} />
        上下文已压缩
      </div>
    );
  }
  if (type === "enteredReviewMode" || type === "exitedReviewMode") {
    return (
      <div className="timeline-notice">
        <CircleAlert size={14} />
        {type === "enteredReviewMode" ? "进入 Review 模式" : "退出 Review 模式"}
      </div>
    );
  }
  if (["hookPrompt", "sleep", "imageView", "imageGeneration"].includes(type)) {
    return (
      <details className="activity-card">
        <summary>
          <span className="activity-card__title">
            <CircleDashed size={15} />
            {type}
          </span>
          <ChevronDown size={15} className="details-chevron" />
        </summary>
        <div className="activity-card__content">
          <pre className="json-output">{JSON.stringify(item, null, 2)}</pre>
        </div>
      </details>
    );
  }
  return null;
}

function renderItem(item: ThreadItem, activeTurnId: string | null, turnId: string): ReactNode {
  const streaming = activeTurnId === turnId;
  switch (item.type) {
    case "userMessage":
      return <UserMessage item={item} />;
    case "agentMessage":
      return <AgentMessage item={item} streaming={streaming} />;
    case "reasoning":
      return <ReasoningCard item={item} />;
    case "commandExecution":
      return <CommandCard item={item} />;
    case "fileChange":
      return <FileChangeCard item={item} />;
    case "mcpToolCall":
    case "dynamicToolCall":
      return <McpCard item={item} />;
    case "collabAgentToolCall":
    case "subAgentActivity":
      return <SubagentCard item={item} />;
    default:
      return <GenericActivity item={item} />;
  }
}

function TurnError({ turn }: { turn: TurnRecord }) {
  if (!turn.error) {
    return null;
  }
  return (
    <div className="turn-error">
      <CircleAlert size={15} />
      <div>
        <strong>{turn.willRetry ? "执行出错，Codex 将重试" : "执行出错"}</strong>
        <p>
          {turn.error.message ||
            (typeof turn.error === "object" ? JSON.stringify(turn.error) : "未知错误")}
        </p>
      </div>
    </div>
  );
}

function TurnPlan({ turn }: { turn: TurnRecord }) {
  if (!turn.plan || turn.plan.length === 0) {
    return null;
  }
  return (
    <div className="turn-plan">
      <div className="turn-plan__header">
        <ListChecks size={15} />
        任务计划
      </div>
      {turn.planExplanation && <p>{turn.planExplanation}</p>}
      <ol>
        {turn.plan.map((step, index) => (
          <li className={`turn-plan__step step--${step.status}`} key={`${step.step}-${index}`}>
            {step.status === "completed" ? (
              <CheckCircle2 size={14} />
            ) : step.status === "inProgress" ? (
              <LoaderCircle size={14} className="spin" />
            ) : (
              <CircleDashed size={14} />
            )}
            <span>{step.step}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ConversationView({
  thread,
  optimisticMessage,
}: {
  thread: ThreadRecord | null;
  optimisticMessage: OptimisticMessage | null;
}) {
  const [requestedTurns, setRequestedTurns] = useState(
    INITIAL_CONVERSATION_TURNS,
  );

  useEffect(() => {
    setRequestedTurns(INITIAL_CONVERSATION_TURNS);
  }, [thread?.id]);

  if (!thread) {
    return (
      <div className="conversation-empty">
        <div className="conversation-empty__mark">C</div>
        <h2>开始一个新的 Codex 任务</h2>
        <p>选择一个本地项目后发送消息。会话、事件、审批与文件变更都来自本机官方 Codex CLI。</p>
      </div>
    );
  }

  if (thread.turns.length === 0 && !optimisticMessage) {
    return (
      <div className="conversation-empty">
        <div className="conversation-empty__mark">›_</div>
        <h2>新会话已就绪</h2>
        <p>
          当前工作目录：<span className="mono">{thread.cwd}</span>
          <br />
          在下方描述任务，Codex 将在官方沙箱与审批策略下执行。
        </p>
      </div>
    );
  }

  const activeTurnId = [...thread.turns]
    .reverse()
    .find((turn) => turn.status === "inProgress")?.id;
  const turnWindow = conversationTurnWindow(
    thread.turns.length,
    requestedTurns,
  );
  const visibleTurns = thread.turns.slice(turnWindow.startIndex);

  return (
    <div className="conversation">
      {turnWindow.hiddenCount > 0 && (
        <button
          type="button"
          className="turn-load-earlier"
          onClick={() =>
            setRequestedTurns(
              loadMoreConversationTurns(requestedTurns, thread.turns.length),
            )
          }
        >
          加载更早的回合（尚有 {turnWindow.hiddenCount} 轮未显示）
        </button>
      )}
      {visibleTurns.map((turn, localIndex) => {
        const turnIndex = turnWindow.startIndex + localIndex;
        return (
        <section className="turn" key={turn.id || turnIndex}>
          <TurnPlan turn={turn} />
          {turn.items.map((item, itemIndex) => (
            <div className="turn__item" key={`${item.id}-${itemIndex}`}>
              {renderItem(item, activeTurnId ?? null, turn.id)}
            </div>
          ))}
          <TurnError turn={turn} />
          {turn.status !== "inProgress" &&
            (turn.durationMs !== null || turn.status !== "completed") && (
            <div className="turn-footer">
              <span>{formatTimestamp(turn.startedAt)}</span>
              {turn.durationMs !== null && (
                <>
                  <span className="turn-footer__dot">·</span>
                  <span>{formatDuration(turn.durationMs)}</span>
                </>
              )}
              {turn.status !== "completed" && (
                <>
                  <span className="turn-footer__dot">·</span>
                  <span className={`turn-footer__status turn-footer__status--${turn.status}`}>
                    {turn.status === "interrupted" ? "已中断" : "失败"}
                  </span>
                </>
              )}
            </div>
          )}
        </section>
        );
      })}

      {optimisticMessage && (
        <section className="turn turn--optimistic">
          <div className="message message--user">
            <div className="message__avatar">你</div>
            <div className="message__body user-message">
              {optimisticMessage.text && <p>{optimisticMessage.text}</p>}
              {optimisticMessage.images.length > 0 && (
                <div className="optimistic-images">
                  {optimisticMessage.images.map((image) => (
                    <img key={image.path} src={image.dataUrl} alt={image.name} />
                  ))}
                </div>
              )}
              <div className="optimistic-status">
                <LoaderCircle size={13} className="spin" />
                正在提交到 Codex...
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
