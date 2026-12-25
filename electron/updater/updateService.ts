import { EventEmitter } from "node:events";
import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { app } from "electron";
import {
  autoUpdater,
  type Logger,
  type ProgressInfo,
  type UpdateInfo,
} from "electron-updater";
import type {
  UpdateInstallResult,
  UpdateState,
} from "../../src/shared/contracts";
import {
  cleanUpdateText,
  describeUpdateFailure,
  normalizeUpdateReleaseNotes,
} from "../../src/shared/updateUtils";

const STARTUP_CHECK_DELAY_MS = 15_000;
const CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;

function progressNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function percentNumber(value: unknown): number | null {
  const number = progressNumber(value);
  return number === null ? null : Math.min(100, Math.max(0, Math.round(number * 10) / 10));
}

export class UpdateService extends EventEmitter {
  private currentState: UpdateState;
  private hasPendingUpdate = false;
  private startupTimer: NodeJS.Timeout | null = null;
  private intervalTimer: NodeJS.Timeout | null = null;

  constructor() {
    super();
    const supported = app.isPackaged;
    this.currentState = {
      supported,
      phase: supported ? "idle" : "disabled",
      currentVersion: app.getVersion() || "0.0.0",
      latestVersion: null,
      releaseName: null,
      releaseDate: null,
      releaseNotes: "",
      progressPercent: null,
      bytesPerSecond: null,
      transferred: null,
      total: null,
      message: supported
        ? "尚未检查更新。"
        : "开发模式下不检查 GitHub 更新；请在安装版中验证更新流程。",
      checkedAt: null,
    };

    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.autoRunAppAfterInstall = true;
    autoUpdater.allowPrerelease = false;
    autoUpdater.allowDowngrade = false;
    autoUpdater.fullChangelog = false;
    autoUpdater.disableWebInstaller = true;
    autoUpdater.logger = this.createLogger();
    this.bindUpdaterEvents();
  }

  get state(): UpdateState {
    return { ...this.currentState };
  }

  startPeriodicChecks(): void {
    if (!this.currentState.supported || this.startupTimer || this.intervalTimer) {
      return;
    }
    this.startupTimer = setTimeout(() => {
      this.startupTimer = null;
      void this.checkForUpdates();
    }, STARTUP_CHECK_DELAY_MS);
    this.intervalTimer = setInterval(() => {
      void this.checkForUpdates();
    }, CHECK_INTERVAL_MS);
    this.startupTimer.unref?.();
    this.intervalTimer.unref?.();
  }

  stopPeriodicChecks(): void {
    if (this.startupTimer) {
      clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
  }

  async checkForUpdates(): Promise<UpdateState> {
    if (!this.currentState.supported) {
      this.setState({
        phase: "disabled",
        message: "开发模式下不检查 GitHub 更新；请在安装版中验证更新流程。",
      });
      return this.state;
    }
    if (
      this.currentState.phase === "downloading" ||
      this.currentState.phase === "downloaded" ||
      this.currentState.phase === "installing"
    ) {
      return this.state;
    }

    this.setState({
      phase: "checking",
      latestVersion: null,
      releaseName: null,
      releaseDate: null,
      releaseNotes: "",
      progressPercent: null,
      bytesPerSecond: null,
      transferred: null,
      total: null,
      message: "正在连接 GitHub 检查更新...",
    });
    this.hasPendingUpdate = false;
    try {
      await autoUpdater.checkForUpdates();
    } catch (error) {
      this.fail(error);
    }
    return this.state;
  }

  downloadUpdate(): UpdateState {
    if (!this.currentState.supported) {
      return this.state;
    }
    if (
      this.currentState.phase !== "available" &&
      !(
        this.currentState.phase === "error" &&
        this.hasPendingUpdate
      )
    ) {
      return this.state;
    }

    this.setState({
      phase: "downloading",
      progressPercent: 0,
      bytesPerSecond: null,
      transferred: null,
      total: null,
      message: "正在从 GitHub 下载更新...",
    });
    void autoUpdater.downloadUpdate().catch((error) => {
      this.fail(error);
    });
    return this.state;
  }

  installDownloadedUpdate(): UpdateInstallResult {
    if (!this.currentState.supported) {
      return { started: false, message: "开发模式下不能安装更新。" };
    }
    if (this.currentState.phase !== "downloaded") {
      return { started: false, message: "更新尚未下载完成，请稍候。" };
    }

    this.setState({
      phase: "installing",
      message: "正在退出并安装更新...",
    });
    setTimeout(() => {
      try {
        autoUpdater.quitAndInstall(true, true);
      } catch (error) {
        this.fail(error);
      }
    }, 350);
    return { started: true, message: "正在重启并安装更新。" };
  }

  private bindUpdaterEvents(): void {
    autoUpdater.on("checking-for-update", () => {
      this.setState({
        phase: "checking",
        progressPercent: null,
        bytesPerSecond: null,
        transferred: null,
        total: null,
        message: "正在连接 GitHub 检查更新...",
      });
    });
    autoUpdater.on("update-available", (info) => {
      this.hasPendingUpdate = true;
      this.applyUpdateInfo(info, {
        phase: "available",
        checkedAt: Date.now(),
        progressPercent: null,
        bytesPerSecond: null,
        transferred: null,
        total: null,
        message: `发现新版本 v${info.version}。`,
      });
    });
    autoUpdater.on("update-not-available", (info) => {
      this.hasPendingUpdate = false;
      this.applyUpdateInfo(info, {
        phase: "not-available",
        checkedAt: Date.now(),
        progressPercent: null,
        bytesPerSecond: null,
        transferred: null,
        total: null,
        message: "当前已经是最新版本。",
      });
    });
    autoUpdater.on("download-progress", (progress) => {
      this.applyProgress(progress);
    });
    autoUpdater.on("update-downloaded", (info) => {
      this.applyUpdateInfo(info, {
        phase: "downloaded",
        checkedAt: Date.now(),
        progressPercent: 100,
        message: "更新已下载完成，可以重启并安装。",
      });
    });
    autoUpdater.on("update-cancelled", (info) => {
      this.hasPendingUpdate = true;
      this.applyUpdateInfo(info, {
        phase: "available",
        progressPercent: null,
        bytesPerSecond: null,
        transferred: null,
        total: null,
        message: "更新下载已取消，可稍后重试。",
      });
    });
    autoUpdater.on("error", (error) => {
      this.fail(error);
    });
  }

  private applyUpdateInfo(info: UpdateInfo, patch: Partial<UpdateState>): void {
    const releaseNotes = normalizeUpdateReleaseNotes(info.releaseNotes);
    this.setState({
      latestVersion: typeof info.version === "string" ? info.version : null,
      releaseName:
        typeof info.releaseName === "string" && info.releaseName.trim()
          ? info.releaseName.trim()
          : null,
      releaseDate: typeof info.releaseDate === "string" ? info.releaseDate : null,
      ...(releaseNotes ? { releaseNotes } : {}),
      ...patch,
    });
  }

  private applyProgress(progress: ProgressInfo): void {
    const percent = percentNumber(progress.percent);
    const bytesPerSecond = progressNumber(progress.bytesPerSecond);
    const transferred = progressNumber(progress.transferred);
    const total = progressNumber(progress.total);
    this.setState({
      phase: "downloading",
      progressPercent: percent,
      bytesPerSecond,
      transferred,
      total,
      message:
        percent === null
          ? "正在从 GitHub 下载更新..."
          : `正在下载更新 ${percent.toFixed(0)}%...`,
    });
  }

  private fail(error: unknown): void {
    const message = describeUpdateFailure(error);
    this.log("error", message);
    this.setState({
      phase: "error",
      progressPercent: null,
      bytesPerSecond: null,
      transferred: null,
      total: null,
      message,
    });
  }

  private setState(patch: Partial<UpdateState>): void {
    this.currentState = { ...this.currentState, ...patch };
    this.emit("state", this.state);
  }

  private createLogger(): Logger {
    return {
      info: (message?: unknown) => this.log("info", message),
      warn: (message?: unknown) => this.log("warn", message),
      error: (message?: unknown) => this.log("error", message),
      debug: (message: string) => this.log("debug", message),
    };
  }

  private log(level: string, message: unknown): void {
    const text =
      message instanceof Error
        ? message.stack || message.message
        : typeof message === "string"
          ? message
          : String(message ?? "");
    try {
      const directory = app.getPath("logs");
      mkdirSync(directory, { recursive: true });
      appendFileSync(
        path.join(directory, "updater.log"),
        `[${new Date().toISOString()}] [${level}] ${cleanUpdateText(text, 4000)}\n`,
        "utf8",
      );
    } catch {
      // Logging must never block update checks or downloads.
    }
  }
}
