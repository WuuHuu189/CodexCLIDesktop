import type { UpdateState } from "../shared/contracts";

export function updatePhaseLabel(state: UpdateState): string {
  switch (state.phase) {
    case "idle":
      return "尚未检查";
    case "disabled":
      return "当前运行方式不检查更新";
    case "checking":
      return "正在检查";
    case "available":
      return "发现新版本";
    case "not-available":
      return "已是最新版本";
    case "downloading":
      return "正在下载";
    case "downloaded":
      return "下载完成";
    case "installing":
      return "正在安装";
    case "error":
      return "更新检查或下载失败";
  }
}

export function updateBannerTitle(state: UpdateState): string {
  const version = state.latestVersion ? `v${state.latestVersion}` : "新版本";
  switch (state.phase) {
    case "available":
      return `发现新版本 ${version}`;
    case "downloading":
      return state.progressPercent === null
        ? `正在下载 ${version}`
        : `正在下载 ${version} · ${state.progressPercent.toFixed(0)}%`;
    case "downloaded":
      return `更新 ${version} 已下载完成`;
    case "installing":
      return "正在重启并安装更新";
    default:
      return "应用更新";
  }
}

export function updateNotesSummary(state: UpdateState, maximum = 160): string {
  const lines = state.releaseNotes
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^#{1,6}\s*/, "")
        .replace(/^[-*+]\s+/, "")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .trim(),
    )
    .filter(Boolean);
  const summary = lines.join(" · ");
  return summary.length > maximum
    ? `${summary.slice(0, maximum - 1)}…`
    : summary;
}

export function formatUpdateBytes(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value < 0) {
    return "";
  }
  if (value < 1024) {
    return `${Math.round(value)} B`;
  }
  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}
