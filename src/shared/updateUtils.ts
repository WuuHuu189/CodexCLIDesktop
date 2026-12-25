const MAX_RELEASE_NOTES_LENGTH = 12_000;

export function cleanUpdateText(value: string, maximum: number): string {
  return value
    .replace(/\0/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, maximum);
}

export function normalizeUpdateReleaseNotes(value: unknown): string {
  if (typeof value === "string") {
    return cleanUpdateText(value, MAX_RELEASE_NOTES_LENGTH);
  }
  if (!Array.isArray(value)) {
    return "";
  }
  return cleanUpdateText(
    value
      .map((entry) => {
        if (!entry || typeof entry !== "object") {
          return "";
        }
        const record = entry as Record<string, unknown>;
        const note = typeof record.note === "string" ? record.note : "";
        const version = typeof record.version === "string" ? record.version : "";
        const body = note.trim();
        if (!body) {
          return "";
        }
        return version ? `v${version.replace(/^v/i, "")}\n${body}` : body;
      })
      .filter(Boolean)
      .join("\n\n"),
    MAX_RELEASE_NOTES_LENGTH,
  );
}

export function describeUpdateFailure(error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : String(error ?? "未知错误");
  const normalized = raw.toLowerCase();
  if (
    normalized.includes("app-update.yml") ||
    normalized.includes("dev-app-update.yml") ||
    normalized.includes("not packaged")
  ) {
    return "当前运行方式没有 GitHub 更新配置，请使用打包安装版检查更新。";
  }
  if (normalized.includes("rate limit")) {
    return "GitHub 更新接口暂时达到访问频率限制，请稍后再试。";
  }
  if (
    normalized.includes("404") ||
    normalized.includes("not found") ||
    normalized.includes("no published")
  ) {
    return "GitHub 尚未发布可用的更新文件，请稍后重试。";
  }
  if (
    normalized.includes("net::") ||
    normalized.includes("enotfound") ||
    normalized.includes("etimedout") ||
    normalized.includes("econnreset") ||
    normalized.includes("econnrefused") ||
    normalized.includes("socket") ||
    normalized.includes("timeout")
  ) {
    return "无法连接 GitHub 更新服务器，请检查网络或代理后重试。";
  }
  return `更新失败：${cleanUpdateText(raw, 320)}`;
}
