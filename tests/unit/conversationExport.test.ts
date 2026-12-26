import { describe, expect, it } from "vitest";
import {
  conversationToHtml,
  conversationToMarkdown,
  suggestedConversationFileName,
} from "../../src/lib/conversationExport";
import type { ThreadRecord } from "../../src/shared/contracts";

const thread: ThreadRecord = {
  id: "019b-export-test",
  preview: "导出测试",
  name: '导出: 测试 / "对话"',
  cwd: "D:\\WuuHuu Harness",
  projectId: "project-1",
  model: "gpt-5.4",
  reasoningEffort: "high",
  status: { type: "idle" },
  createdAt: 1,
  updatedAt: 2,
  recencyAt: 2,
  turns: [
    {
      id: "turn-1",
      items: [
        {
          type: "userMessage",
          id: "user-1",
          content: [{ type: "text", text: "检查 <script>alert(1)</script>" }],
        },
        { type: "agentMessage", id: "agent-1", text: "## 结论\n\n- 一切正常" },
        {
          type: "commandExecution",
          id: "cmd-1",
          command: "npm test",
          aggregatedOutput: "40 passed",
          status: "completed",
          exitCode: 0,
          cwd: "D:\\WuuHuu Harness",
        },
      ],
      status: "completed",
      error: null,
      startedAt: 1,
      completedAt: 2,
      durationMs: 1000,
    },
  ],
};

describe("conversation export", () => {
  it("builds Markdown with metadata, messages, commands and output", () => {
    const markdown = conversationToMarkdown(thread);
    expect(markdown).toContain("# 导出: 测试");
    expect(markdown).toContain("## 第 1 轮");
    expect(markdown).toContain("### 用户");
    expect(markdown).toContain("### Codex");
    expect(markdown).toContain("### 终端命令");
    expect(markdown).toContain("npm test");
    expect(markdown).toContain("40 passed");
  });

  it("escapes HTML content and includes print styles", () => {
    const html = conversationToHtml(thread);
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("@media print");
    expect(html).toContain("block--user");
    expect(html).toContain("block--tool");
  });

  it("creates a safe default file name", () => {
    expect(suggestedConversationFileName(thread)).not.toMatch(/[<>:"/\\|?*]/);
  });
});
