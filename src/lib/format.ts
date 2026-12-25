export function basename(target: string): string {
  const normalized = target.replace(/[\\/]+$/, "");
  return normalized.split(/[\\/]/).pop() || normalized;
}

export function dirname(target: string): string {
  const normalized = target.replace(/[\\/]+$/, "");
  const index = Math.max(normalized.lastIndexOf("/"), normalized.lastIndexOf("\\"));
  return index <= 0 ? normalized : normalized.slice(0, index);
}

export function shortPath(target: string, maxLength = 44): string {
  if (target.length <= maxLength) {
    return target;
  }
  const headLength = Math.max(10, Math.floor((maxLength - 3) * 0.38));
  const tailLength = Math.max(10, maxLength - 3 - headLength);
  return `${target.slice(0, headLength)}...${target.slice(-tailLength)}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return "—";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function formatDuration(milliseconds: number | null | undefined): string {
  if (milliseconds === null || milliseconds === undefined || !Number.isFinite(milliseconds)) {
    return "";
  }
  if (milliseconds < 1_000) {
    return `${Math.round(milliseconds)}ms`;
  }
  if (milliseconds < 60_000) {
    return `${(milliseconds / 1_000).toFixed(1)}s`;
  }
  return `${Math.floor(milliseconds / 60_000)}m ${Math.round((milliseconds % 60_000) / 1_000)}s`;
}

export function formatTimestamp(unixSeconds: number | null | undefined): string {
  if (!unixSeconds) {
    return "—";
  }
  const date = new Date(unixSeconds * 1_000);
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelativeTime(unixSeconds: number | null | undefined): string {
  if (!unixSeconds) {
    return "刚刚";
  }
  const difference = Date.now() - unixSeconds * 1_000;
  if (difference < 60_000) {
    return "刚刚";
  }
  if (difference < 3_600_000) {
    return `${Math.floor(difference / 60_000)} 分钟前`;
  }
  if (difference < 86_400_000) {
    return `${Math.floor(difference / 3_600_000)} 小时前`;
  }
  if (difference < 7 * 86_400_000) {
    return `${Math.floor(difference / 86_400_000)} 天前`;
  }
  return new Date(unixSeconds * 1_000).toLocaleDateString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
  });
}

export function formatClock(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function prettyJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function threadTitle(thread: { name: string | null; preview: string; id: string }): string {
  const candidate = thread.name?.trim() || thread.preview.trim();
  if (!candidate) {
    return `新会话 ${thread.id.slice(0, 8)}`;
  }
  const firstLine = candidate.split(/\r?\n/)[0].trim();
  return firstLine.length > 56 ? `${firstLine.slice(0, 55)}…` : firstLine;
}
