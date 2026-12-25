import { describe, expect, it } from "vitest";
import type { ThreadRecord } from "../../src/shared/contracts";
import {
  activeTurnForThread,
  applyThreadNotification,
  notificationThreadId,
} from "../../src/state/threadEvents";

function baseThread(): ThreadRecord {
  return {
    id: "thread-1",
    preview: "测试",
    name: null,
    cwd: "D:\\project",
    projectId: "project-1",
    model: "model-a",
    reasoningEffort: "medium",
    status: { type: "active" },
    createdAt: 100,
    updatedAt: 100,
    recencyAt: 100,
    turns: [],
  };
}

describe("thread event reducer", () => {
  it("tracks turn lifecycle and agent message streaming", () => {
    let thread = applyThreadNotification(baseThread(), "turn/started", {
      threadId: "thread-1",
      turn: { id: "turn-1", status: "inProgress", items: [] },
    });
    expect(activeTurnForThread(thread)?.id).toBe("turn-1");

    thread = applyThreadNotification(thread, "item/started", {
      threadId: "thread-1",
      turnId: "turn-1",
      item: { id: "msg-1", type: "agentMessage", text: "" },
    });
    thread = applyThreadNotification(thread, "item/agentMessage/delta", {
      threadId: "thread-1",
      turnId: "turn-1",
      itemId: "msg-1",
      delta: "你好",
    });
    thread = applyThreadNotification(thread, "item/agentMessage/delta", {
      threadId: "thread-1",
      turnId: "turn-1",
      itemId: "msg-1",
      delta: "，世界",
    });

    expect(thread.turns[0].items[0]).toMatchObject({
      id: "msg-1",
      type: "agentMessage",
      text: "你好，世界",
    });

    thread = applyThreadNotification(thread, "turn/completed", {
      threadId: "thread-1",
      turn: { id: "turn-1", status: "completed", items: [] },
    });
    expect(activeTurnForThread(thread)).toBeNull();
    expect(thread.turns[0].status).toBe("completed");
    expect(thread.turns[0].items).toHaveLength(1);
  });

  it("merges command output and file change updates", () => {
    let thread = applyThreadNotification(baseThread(), "item/started", {
      threadId: "thread-1",
      turnId: "turn-1",
      item: {
        id: "cmd-1",
        type: "commandExecution",
        command: "npm test",
        status: "inProgress",
        aggregatedOutput: "",
      },
    });
    thread = applyThreadNotification(thread, "item/commandExecution/outputDelta", {
      threadId: "thread-1",
      turnId: "turn-1",
      itemId: "cmd-1",
      delta: "PASS",
    });
    expect(thread.turns[0].items[0].aggregatedOutput).toBe("PASS");

    thread = applyThreadNotification(thread, "item/fileChange/patchUpdated", {
      threadId: "thread-1",
      turnId: "turn-1",
      itemId: "file-1",
      changes: [
        {
          path: "src/a.ts",
          kind: { type: "update", move_path: null },
          diff: "@@ -1 +1 @@\n-old\n+new",
        },
      ],
    });
    expect(thread.turns[0].items[1]).toMatchObject({
      id: "file-1",
      type: "fileChange",
      changes: [{ path: "src/a.ts" }],
    });
  });

  it("keeps reasoning deltas and plan updates", () => {
    let thread = applyThreadNotification(baseThread(), "item/reasoning/summaryTextDelta", {
      threadId: "thread-1",
      turnId: "turn-1",
      itemId: "reason-1",
      summaryIndex: 0,
      delta: "先检查",
    });
    thread = applyThreadNotification(thread, "item/reasoning/summaryTextDelta", {
      threadId: "thread-1",
      turnId: "turn-1",
      itemId: "reason-1",
      summaryIndex: 0,
      delta: "项目结构",
    });
    thread = applyThreadNotification(thread, "turn/plan/updated", {
      threadId: "thread-1",
      turnId: "turn-1",
      explanation: "执行测试",
      plan: [
        { step: "读取配置", status: "completed" },
        { step: "运行测试", status: "inProgress" },
      ],
    });
    expect(thread.turns[0].items[0].summary).toEqual(["先检查项目结构"]);
    expect(thread.turns[0].plan).toEqual([
      { step: "读取配置", status: "completed" },
      { step: "运行测试", status: "inProgress" },
    ]);
    expect(thread.turns[0].planExplanation).toBe("执行测试");
  });

  it("does not mutate the previous thread object", () => {
    const original = baseThread();
    const updated = applyThreadNotification(original, "thread/name/updated", {
      threadId: "thread-1",
      threadName: "新名称",
    });
    expect(original.name).toBeNull();
    expect(updated.name).toBe("新名称");
  });

  it("finds thread ids in modern and legacy request shapes", () => {
    expect(notificationThreadId({ threadId: "a" })).toBe("a");
    expect(notificationThreadId({ conversationId: "b" })).toBe("b");
    expect(notificationThreadId({ thread: { id: "c" } })).toBe("c");
  });
});
