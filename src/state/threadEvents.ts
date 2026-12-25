import type { ThreadItem, ThreadRecord, TurnRecord } from "../shared/contracts";

type Params = Record<string, unknown>;

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function mapTurn(value: unknown, existing?: TurnRecord): TurnRecord {
  const raw = object(value);
  const existingItems = existing?.items ?? [];
  const incomingItems = Array.isArray(raw.items)
    ? (raw.items.map((item) => object(item)) as ThreadItem[])
    : [];
  const error =
    raw.error && typeof raw.error === "object"
      ? (raw.error as TurnRecord["error"])
      : null;
  return {
    id: stringValue(raw.id, existing?.id ?? ""),
    clientTurnId:
      typeof raw.clientTurnId === "string"
        ? raw.clientTurnId
        : raw.clientTurnId === null
          ? null
          : existing?.clientTurnId ?? null,
    rootTurnId:
      typeof raw.rootTurnId === "string"
        ? raw.rootTurnId
        : raw.rootTurnId === null
          ? null
          : existing?.rootTurnId ?? null,
    items: incomingItems.length > 0 || !existing ? incomingItems : existingItems,
    itemsView: stringValue(raw.itemsView, existing?.itemsView ?? ""),
    status: stringValue(raw.status, existing?.status ?? "inProgress"),
    error,
    willRetry: typeof raw.willRetry === "boolean" ? raw.willRetry : existing?.willRetry,
    plan: existing?.plan,
    planExplanation: existing?.planExplanation,
    startedAt:
      typeof raw.startedAt === "number"
        ? raw.startedAt
        : raw.startedAt === null
          ? null
          : existing?.startedAt ?? null,
    completedAt:
      typeof raw.completedAt === "number"
        ? raw.completedAt
        : raw.completedAt === null
          ? null
          : existing?.completedAt ?? null,
    durationMs:
      typeof raw.durationMs === "number"
        ? raw.durationMs
        : raw.durationMs === null
          ? null
          : existing?.durationMs ?? null,
  };
}

function ensureTurn(thread: ThreadRecord, turnId: string): {
  turns: TurnRecord[];
  turn: TurnRecord;
} {
  const existing = thread.turns.find((turn) => turn.id === turnId);
  if (existing) {
    return { turns: thread.turns, turn: existing };
  }
  const turn: TurnRecord = {
    id: turnId,
    items: [],
    status: "inProgress",
    error: null,
    startedAt: null,
    completedAt: null,
    durationMs: null,
  };
  return { turns: [...thread.turns, turn], turn };
}

function replaceTurn(turns: TurnRecord[], nextTurn: TurnRecord): TurnRecord[] {
  const index = turns.findIndex((turn) => turn.id === nextTurn.id);
  if (index === -1) {
    return [...turns, nextTurn];
  }
  const copy = [...turns];
  copy[index] = nextTurn;
  return copy;
}

function upsertItem(items: ThreadItem[], nextItem: ThreadItem): ThreadItem[] {
  const index = items.findIndex((item) => item.id === nextItem.id);
  if (index === -1) {
    return [...items, nextItem];
  }
  const copy = [...items];
  copy[index] = nextItem;
  return copy;
}

function appendToItem(
  thread: ThreadRecord,
  turnId: string,
  itemId: string,
  fallbackType: string,
  updater: (item: ThreadItem) => ThreadItem,
): ThreadRecord | null {
  const { turns, turn } = ensureTurn(thread, turnId);
  if (!turnId || !itemId) {
    return null;
  }
  const existing = turn.items.find((item) => item.id === itemId);
  const current: ThreadItem = existing ?? {
    id: itemId,
    type: fallbackType,
  };
  const nextTurn: TurnRecord = {
    ...turn,
    status: turn.status === "unknown" ? "inProgress" : turn.status,
    items: upsertItem(turn.items, updater(current)),
  };
  return {
    ...thread,
    turns: replaceTurn(turns, nextTurn),
  };
}

function upsertNotificationItem(
  thread: ThreadRecord,
  turnId: string,
  rawItem: unknown,
  merge = false,
): ThreadRecord | null {
  if (!turnId) {
    return null;
  }
  const incoming = object(rawItem) as ThreadItem;
  if (!incoming.id) {
    return null;
  }
  const { turns, turn } = ensureTurn(thread, turnId);
  const existing = turn.items.find((item) => item.id === incoming.id);
  const nextItem = merge && existing ? { ...existing, ...incoming } : incoming;
  const nextTurn: TurnRecord = {
    ...turn,
    status: turn.status === "unknown" ? "inProgress" : turn.status,
    items: upsertItem(turn.items, nextItem),
  };
  return {
    ...thread,
    turns: replaceTurn(turns, nextTurn),
  };
}

export function notificationThreadId(params: Params): string | null {
  if (typeof params.threadId === "string") {
    return params.threadId;
  }
  if (typeof params.conversationId === "string") {
    return params.conversationId;
  }
  const thread = object(params.thread);
  return typeof thread.id === "string" ? thread.id : null;
}

export function applyThreadNotification(
  thread: ThreadRecord,
  method: string,
  params: Params,
): ThreadRecord {
  const turnId =
    typeof params.turnId === "string"
      ? params.turnId
      : typeof params.turn_id === "string"
        ? params.turn_id
        : "";

  switch (method) {
    case "thread/name/updated":
      return {
        ...thread,
        name:
          typeof params.threadName === "string"
            ? params.threadName
            : params.threadName === null
              ? null
              : thread.name,
      };

    case "thread/status/changed": {
      const status = object(params.status);
      const type = stringValue(status.type, thread.status.type);
      if (type === "active" || type === "idle" || type === "notLoaded" || type === "systemError") {
        return {
          ...thread,
          status: {
            type,
            activeFlags: Array.isArray(status.activeFlags)
              ? status.activeFlags.map(String)
              : undefined,
          },
        };
      }
      return thread;
    }

    case "turn/started":
    case "turn/completed": {
      const rawTurn = object(params.turn);
      const id = stringValue(rawTurn.id, turnId);
      if (!id) {
        return thread;
      }
      const existing = thread.turns.find((turn) => turn.id === id);
      const nextTurn = mapTurn(
        {
          ...rawTurn,
          status:
            method === "turn/started"
              ? stringValue(rawTurn.status, "inProgress")
              : stringValue(rawTurn.status, existing?.status ?? "completed"),
        },
        existing,
      );
      return {
        ...thread,
        turns: replaceTurn(thread.turns, nextTurn),
      };
    }

    case "item/started":
      return upsertNotificationItem(thread, turnId, params.item) ?? thread;

    case "item/completed":
      return upsertNotificationItem(thread, turnId, params.item) ?? thread;

    case "item/agentMessage/delta":
      return (
        appendToItem(thread, turnId, stringValue(params.itemId), "agentMessage", (item) => ({
          ...item,
          type: "agentMessage",
          text: `${stringValue(item.text)}${stringValue(params.delta)}`,
        })) ?? thread
      );

    case "item/plan/delta":
      return (
        appendToItem(thread, turnId, stringValue(params.itemId), "plan", (item) => ({
          ...item,
          type: "plan",
          text: `${stringValue(item.text)}${stringValue(params.delta)}`,
        })) ?? thread
      );

    case "item/commandExecution/outputDelta":
      return (
        appendToItem(
          thread,
          turnId,
          stringValue(params.itemId),
          "commandExecution",
          (item) => ({
            ...item,
            aggregatedOutput: `${stringValue(item.aggregatedOutput)}${stringValue(params.delta)}`,
          }),
        ) ?? thread
      );

    case "item/fileChange/patchUpdated":
      return (
        upsertNotificationItem(
          thread,
          turnId,
          {
            id: stringValue(params.itemId),
            type: "fileChange",
            changes: Array.isArray(params.changes) ? params.changes : [],
          },
          true,
        ) ?? thread
      );

    case "item/reasoning/summaryPartAdded":
      return (
        appendToItem(thread, turnId, stringValue(params.itemId), "reasoning", (item) => {
          const summary = Array.isArray(item.summary) ? [...item.summary] : [];
          const index =
            typeof params.summaryIndex === "number" ? params.summaryIndex : summary.length;
          while (summary.length <= index) {
            summary.push("");
          }
          summary[index] = stringValue(summary[index]);
          return { ...item, summary };
        }) ?? thread
      );

    case "item/reasoning/summaryTextDelta":
      return (
        appendToItem(thread, turnId, stringValue(params.itemId), "reasoning", (item) => {
          const summary = Array.isArray(item.summary) ? [...item.summary] : [];
          const index =
            typeof params.summaryIndex === "number" ? params.summaryIndex : 0;
          while (summary.length <= index) {
            summary.push("");
          }
          summary[index] = `${stringValue(summary[index])}${stringValue(params.delta)}`;
          return { ...item, summary };
        }) ?? thread
      );

    case "item/reasoning/textDelta":
      return (
        appendToItem(thread, turnId, stringValue(params.itemId), "reasoning", (item) => {
          const content = Array.isArray(item.content) ? [...item.content] : [];
          const index =
            typeof params.contentIndex === "number" ? params.contentIndex : 0;
          while (content.length <= index) {
            content.push("");
          }
          content[index] = `${stringValue(content[index])}${stringValue(params.delta)}`;
          return { ...item, content };
        }) ?? thread
      );

    case "turn/plan/updated": {
      if (!turnId) {
        return thread;
      }
      const { turns, turn } = ensureTurn(thread, turnId);
      const plan = Array.isArray(params.plan)
        ? params.plan.map((entry) => {
            const value = object(entry);
            return {
              step: stringValue(value.step, stringValue(value.text)),
              status: stringValue(value.status, "pending"),
            };
          })
        : [];
      return {
        ...thread,
        turns: replaceTurn(turns, {
          ...turn,
          plan,
          planExplanation:
            typeof params.explanation === "string" ? params.explanation : null,
        }),
      };
    }

    case "error": {
      if (!turnId) {
        return thread;
      }
      const { turns, turn } = ensureTurn(thread, turnId);
      return {
        ...thread,
        turns: replaceTurn(turns, {
          ...turn,
          error:
            params.error && typeof params.error === "object"
              ? (params.error as TurnRecord["error"])
              : { message: "Codex 返回了未知错误。" },
          willRetry: Boolean(params.willRetry),
        }),
      };
    }

    default:
      return thread;
  }
}

export function activeTurnForThread(thread: ThreadRecord | null): TurnRecord | null {
  if (!thread) {
    return null;
  }
  for (let index = thread.turns.length - 1; index >= 0; index -= 1) {
    const turn = thread.turns[index];
    if (turn.status === "inProgress") {
      return turn;
    }
  }
  return null;
}
