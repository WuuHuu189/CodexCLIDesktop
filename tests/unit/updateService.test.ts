import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockState = vi.hoisted(() => {
  const handlers = new Map<string, Array<(...args: unknown[]) => void>>();
  return {
    handlers,
    installCalls: 0,
    emit(event: string, ...args: unknown[]) {
      for (const handler of handlers.get(event) ?? []) {
        handler(...args);
      }
    },
  };
});

vi.mock("electron", () => ({
  app: {
    isPackaged: true,
    getVersion: () => "0.4.2",
    getPath: () => process.env.TEMP || "/tmp",
  },
}));

vi.mock("electron-updater", () => {
  const autoUpdater = {
    autoDownload: true,
    autoInstallOnAppQuit: true,
    autoRunAppAfterInstall: true,
    allowPrerelease: true,
    allowDowngrade: true,
    fullChangelog: true,
    disableWebInstaller: false,
    logger: null,
    on(event: string, handler: (...args: unknown[]) => void) {
      const list = mockState.handlers.get(event) ?? [];
      list.push(handler);
      mockState.handlers.set(event, list);
    },
    async checkForUpdates() {
      mockState.emit("checking-for-update");
      mockState.emit("update-available", {
        version: "0.4.3",
        releaseName: "v0.4.3",
        releaseDate: "2026-12-28T00:00:00.000Z",
        releaseNotes: "## 新功能\n- 一键更新",
      });
    },
    async downloadUpdate() {
      await Promise.resolve();
      mockState.emit("download-progress", {
        percent: 48.6,
        bytesPerSecond: 2_048_000,
        transferred: 50 * 1024 * 1024,
        total: 100 * 1024 * 1024,
      });
      await Promise.resolve();
      mockState.emit("update-downloaded", {
        version: "0.4.3",
        releaseName: "v0.4.3",
        releaseDate: "2026-12-28T00:00:00.000Z",
        releaseNotes: "## 新功能\n- 一键更新",
      });
    },
    quitAndInstall() {
      mockState.installCalls += 1;
    },
  };
  return { autoUpdater };
});

import { UpdateService } from "../../electron/updater/updateService";

beforeEach(() => {
  mockState.handlers.clear();
  mockState.installCalls = 0;
});

afterEach(() => {
  vi.useRealTimers();
});

describe("UpdateService", () => {
  it("keeps auto-download disabled and exposes available update notes", async () => {
    const service = new UpdateService();
    expect(service.state).toMatchObject({
      supported: true,
      phase: "idle",
      currentVersion: "0.4.2",
    });
    const updater = await import("electron-updater");
    expect(updater.autoUpdater.autoDownload).toBe(false);
    expect(updater.autoUpdater.allowDowngrade).toBe(false);

    const checked = await service.checkForUpdates();
    expect(checked.phase).toBe("available");
    expect(checked.latestVersion).toBe("0.4.3");
    expect(checked.releaseNotes).toContain("一键更新");
  });

  it("downloads only when requested and installs a downloaded update", async () => {
    vi.useFakeTimers();
    const service = new UpdateService();
    await service.checkForUpdates();

    const started = service.downloadUpdate();
    expect(started.phase).toBe("downloading");
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(service.state.phase).toBe("downloaded");
    expect(service.state.progressPercent).toBe(100);

    const result = service.installDownloadedUpdate();
    expect(result.started).toBe(true);
    expect(service.state.phase).toBe("installing");
    vi.runAllTimers();
    expect(mockState.installCalls).toBe(1);
  });

  it("maps updater errors to actionable Chinese messages", () => {
    const service = new UpdateService();
    mockState.emit("error", new Error("403 rate limit exceeded"));
    expect(service.state.phase).toBe("error");
    expect(service.state.message).toContain("访问频率限制");
  });
});
