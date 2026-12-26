import type { ThreadItem, ThreadRecord, TurnRecord } from "../shared/contracts";
import { threadTitle } from "./format";

interface ExportBlock {
  role: "user" | "assistant" | "tool" | "reasoning";
  title: string;
  text: string;
  meta?: string[];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function codeFence(text: string, language = ""): string {
  const runs = text.match(/`+/g) ?? [];
  const longest = runs.reduce((max, run) => Math.max(max, run.length), 0);
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}${language}\n${text}\n${fence}`;
}

function userText(item: ThreadItem): string {
  const content = Array.isArray(item.content) ? item.content : [];
  const text = content
    .filter((part) => part && typeof part === "object" && part.type === "text")
    .map((part) => stringValue(part.text))
    .filter(Boolean)
    .join("\n\n");
  const media = content
    .filter(
      (part) =>
        part &&
        typeof part === "object" &&
        ["image", "localImage", "audio", "localAudio"].includes(stringValue(part.type)),
    )
    .map((part) => stringValue(part.name, stringValue(part.path, "附件")));
  return [text, media.length > 0 ? `附件：${media.join("、")}` : ""]
    .filter(Boolean)
    .join("\n\n");
}

function itemBlocks(item: ThreadItem): ExportBlock[] {
  const record = asRecord(item);
  const type = stringValue(record.type);
  if (type === "userMessage") {
    const text = userText(item);
    return text ? [{ role: "user", title: "用户", text }] : [];
  }
  if (type === "agentMessage") {
    const text = stringValue(record.text);
    return text ? [{ role: "assistant", title: "Codex", text }] : [];
  }
  if (type === "reasoning") {
    const summary = Array.isArray(record.summary)
      ? record.summary.map(String).filter(Boolean)
      : [];
    const content = Array.isArray(record.content)
      ? record.content.map(String).filter(Boolean)
      : [];
    const text = [...summary, ...content].join("\n\n");
    return text ? [{ role: "reasoning", title: "推理摘要", text }] : [];
  }
  if (type === "plan") {
    const text = stringValue(record.text);
    return text ? [{ role: "assistant", title: "任务计划", text }] : [];
  }
  if (type === "commandExecution") {
    const command = stringValue(record.command);
    const output = stringValue(record.aggregatedOutput);
    const status = stringValue(record.status, "unknown");
    const exitCode =
      typeof record.exitCode === "number" ? `退出码 ${record.exitCode}` : null;
    const cwd = stringValue(record.cwd);
    return [
      {
        role: "tool",
        title: "终端命令",
        text: [
          codeFence(command || "（无命令文本）", "powershell"),
          output ? `输出：\n\n${codeFence(output, "text")}` : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
        meta: [status, exitCode, cwd].filter(Boolean) as string[],
      },
    ];
  }
  if (type === "fileChange") {
    const changes = Array.isArray(record.changes) ? record.changes : [];
    const text = changes
      .map((changeValue) => {
        const change = asRecord(changeValue);
        const changePath = stringValue(change.path);
        const diff = stringValue(change.diff);
        return `- ${changePath || "未命名文件"}\n\n${diff ? codeFence(diff, "diff") : ""}`;
      })
      .join("\n\n");
    return text
      ? [{ role: "tool", title: "文件变更", text, meta: [stringValue(record.status)] }]
      : [];
  }
  if (type === "mcpToolCall" || type === "dynamicToolCall") {
    const server = stringValue(record.server, stringValue(record.name, "tool"));
    const tool = stringValue(record.tool, stringValue(record.name, "call"));
    const result = record.result ? JSON.stringify(record.result, null, 2) : "";
    return [
      {
        role: "tool",
        title: `MCP / 工具 · ${server} / ${tool}`,
        text: [
          codeFence(JSON.stringify(record.arguments ?? {}, null, 2), "json"),
          result ? codeFence(result, "json") : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
        meta: [stringValue(record.status)],
      },
    ];
  }
  if (type === "functionCallOutput") {
    return [
      {
        role: "tool",
        title: `工具输出 · ${stringValue(record.name, "tool")}`,
        text: codeFence(JSON.stringify(record.output ?? null, null, 2), "json"),
      },
    ];
  }
  return [];
}

function collectTurnBlocks(turn: TurnRecord): ExportBlock[] {
  return turn.items.flatMap(itemBlocks);
}

function markdownText(block: ExportBlock): string {
  const meta = block.meta?.filter(Boolean).join(" · ");
  return [
    `### ${block.title}${meta ? `（${meta}）` : ""}`,
    "",
    block.text || "（无内容）",
  ].join("\n");
}

function htmlParagraphs(text: string): string {
  const fence = /```([^\n]*)\n([\s\S]*?)```/g;
  const parts: string[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = fence.exec(text))) {
    if (match.index > cursor) {
      parts.push(htmlTextSegment(text.slice(cursor, match.index)));
    }
    parts.push(
      `<pre><code>${escapeHtml(match[2].replace(/\n$/, ""))}</code></pre>`,
    );
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) {
    parts.push(htmlTextSegment(text.slice(cursor)));
  }
  return parts.join("");
}

function htmlTextSegment(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const html: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = Math.min(4, Math.max(2, heading[1].length));
      html.push(`<h${level}>${escapeHtml(heading[2])}</h${level}>`);
      continue;
    }
    const bullet = trimmed.match(/^[-*+]\s+(.+)$/);
    if (bullet) {
      html.push(`<div class="bullet">• ${escapeHtml(bullet[1])}</div>`);
      continue;
    }
    const readable = trimmed
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1");
    html.push(`<p>${escapeHtml(readable)}</p>`);
  }
  return html.join("");
}

export function suggestedConversationFileName(thread: ThreadRecord): string {
  return (
    threadTitle(thread)
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
      .replace(/[. ]+$/g, "")
      .trim()
      .slice(0, 80) || `codex-conversation-${thread.id.slice(0, 8)}`
  );
}

export function conversationToMarkdown(thread: ThreadRecord): string {
  const lines = [
    `# ${threadTitle(thread)}`,
    "",
    `- 会话 ID：${thread.id}`,
    `- 工作目录：${thread.cwd}`,
    `- 模型：${thread.model || "默认"}`,
    `- 推理强度：${thread.reasoningEffort || "默认"}`,
    `- 导出时间：${new Date().toLocaleString("zh-CN")}`,
    "",
  ];
  thread.turns.forEach((turn, index) => {
    lines.push(`## 第 ${index + 1} 轮`);
    lines.push("");
    const blocks = collectTurnBlocks(turn);
    if (blocks.length === 0) {
      lines.push("（本轮没有可导出的消息内容）");
      lines.push("");
      return;
    }
    for (const block of blocks) {
      lines.push(markdownText(block));
      lines.push("");
    }
  });
  return `${lines.join("\n").trim()}\n`;
}

export function conversationToHtml(thread: ThreadRecord): string {
  const sections = thread.turns
    .map((turn, index) => {
      const blocks = collectTurnBlocks(turn)
        .map(
          (block) => `
            <section class="block block--${block.role}">
              <h3>${escapeHtml(block.title)}${
                block.meta?.filter(Boolean).length
                  ? ` <small>${escapeHtml(block.meta.filter(Boolean).join(" · "))}</small>`
                  : ""
              }</h3>
              <div class="content">${htmlParagraphs(block.text)}</div>
            </section>`,
        )
        .join("");
      return `<article class="turn"><h2>第 ${index + 1} 轮</h2>${blocks || "<p>（无内容）</p>"}</article>`;
    })
    .join("");
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(threadTitle(thread))}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 36px; color: #172033; background: #fff; font: 14px/1.65 "Segoe UI", "Microsoft YaHei", sans-serif; }
    main { max-width: 900px; margin: 0 auto; }
    h1 { margin: 0 0 8px; font-size: 28px; }
    h2 { margin: 30px 0 14px; padding-bottom: 7px; border-bottom: 2px solid #e5eaf3; font-size: 19px; }
    h3 { margin: 0 0 8px; font-size: 14px; color: #35507b; }
    h3 small { margin-left: 8px; color: #7b879c; font-weight: 500; }
    h4 { margin: 12px 0 6px; }
    p { margin: 6px 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    .meta { margin-bottom: 24px; color: #647086; font-size: 12px; }
    .meta span { display: inline-block; margin: 0 14px 4px 0; }
    .turn { margin-bottom: 30px; }
    .block { margin: 12px 0; padding: 14px 16px; border: 1px solid #dde4ef; border-radius: 10px; background: #fff; break-inside: avoid; }
    .block--user { background: #f5f8ff; border-color: #cad9f5; }
    .block--assistant { background: #fff; }
    .block--tool, .block--reasoning { background: #f7f8fa; }
    pre { margin: 9px 0; padding: 10px 12px; overflow-wrap: anywhere; white-space: pre-wrap; border-radius: 7px; background: #111827; color: #e5edf8; font: 11.5px/1.55 Consolas, monospace; }
    .bullet { margin: 4px 0; }
    @page { size: A4; margin: 16mm; }
    @media print { body { padding: 0; } .turn { break-inside: auto; } }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(threadTitle(thread))}</h1>
    <div class="meta">
      <span>会话 ID：${escapeHtml(thread.id)}</span>
      <span>工作目录：${escapeHtml(thread.cwd)}</span>
      <span>模型：${escapeHtml(thread.model || "默认")}</span>
      <span>导出时间：${escapeHtml(new Date().toLocaleString("zh-CN"))}</span>
    </div>
    ${sections || "<p>该会话没有可导出的内容。</p>"}
  </main>
</body>
</html>`;
}
