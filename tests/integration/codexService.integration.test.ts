import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CodexService } from "../../electron/codex/codexService";
import { locateCodexBinary } from "../../electron/codex/binaryLocator";
import packageMetadata from "../../package.json";

const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

describe("CodexService against the real local App Server", () => {
  let service: CodexService;
  let isolatedHome: string;
  const originalHome = process.env.CODEX_HOME;
  const originalBinary = process.env.CODEX_BIN;

  beforeAll(async () => {
    delete process.env.CODEX_HOME;
    delete process.env.CODEX_BIN;
    const binary = await locateCodexBinary();
    isolatedHome = await mkdtemp(path.join(tmpdir(), "codex-desktop-service-"));
    process.env.CODEX_HOME = isolatedHome;
    process.env.CODEX_BIN = binary.path;
    service = new CodexService();
    await service.connect();
  });

  afterAll(async () => {
    await service?.stop();
    if (originalHome === undefined) {
      delete process.env.CODEX_HOME;
    } else {
      process.env.CODEX_HOME = originalHome;
    }
    if (originalBinary === undefined) {
      delete process.env.CODEX_BIN;
    } else {
      process.env.CODEX_BIN = originalBinary;
    }
    if (isolatedHome) {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        try {
          await rm(isolatedHome, { recursive: true, force: true });
          break;
        } catch (error) {
          if (attempt === 7) {
            throw error;
          }
          await new Promise((resolve) => setTimeout(resolve, 250));
        }
      }
    }
  });

  it("initializes with the official CLI and discovers runtime capabilities", async () => {
    expect(service.status.state).toBe("ready");
    expect(service.status.cliVersion).toMatch(/^\d+\.\d+\.\d+/);
    expect(service.status.serverUserAgent).toContain(
      `codex_cli_desktop; ${packageMetadata.version}`,
    );

    const data = await service.bootstrap();
    expect(data.models.length).toBeGreaterThan(0);
    expect(data.models.some((model) => model.model && model.displayName)).toBe(true);
    expect(data.account.requiresOpenaiAuth).toBe(true);
    expect(data.config.config).toBeTypeOf("object");
  });

  it("manages official project and thread lifecycle through the adapter", async () => {
    const project = await service.importProject({
      name: "WuuHuu Harness Test",
      root: workspace,
    });
    expect(project.id).toBeTruthy();
    expect(project.roots[0].path).toBe(workspace);
    const renamedProject = await service.updateProject(project.id, "WuuHuu Harness Renamed");
    expect(renamedProject.name).toBe("WuuHuu Harness Renamed");

    const started = await service.startThread({
      cwd: workspace,
      projectId: project.id,
      approvalPolicy: "never",
      sandbox: "read-only",
    });
    expect(started.thread.id).toBeTruthy();
    expect(started.cwd.toLowerCase()).toBe(workspace.toLowerCase());

    await service.renameThread(started.thread.id, "桌面端集成测试");
    await service.updateThreadSettings(started.thread.id, {
      effort: "medium",
      approvalPolicy: "never",
    });

    const read = await service.readThread(started.thread.id);
    expect(read.name).toBe("桌面端集成测试");
    expect(read.reasoningEffort).toBe("medium");

    await service.archiveThread(started.thread.id);
    await service.unarchiveThread(started.thread.id);
    await service.deleteThread(started.thread.id);
    await expect(service.readThread(started.thread.id)).rejects.toThrow();
    await service.deleteProject(project.id);
  });

  it("resumes an idle thread once and keeps repeated/concurrent sends idempotent", async () => {
    const started = await service.startThread({
      cwd: workspace,
      approvalPolicy: "never",
      sandbox: "read-only",
    });
    const threadId = started.thread.id;
    try {
      // The thread was just created by this App Server, so resumeThread must not
      // ask the same process for a second exclusive writer lock.
      const whileLoaded = await service.resumeThread(threadId);
      expect(whileLoaded.thread.id).toBe(threadId);
      const concurrentWhileLoaded = await Promise.all([
        service.resumeThread(threadId),
        service.resumeThread(threadId),
      ]);
      expect(concurrentWhileLoaded.every((result) => result.thread.id === threadId)).toBe(true);

      // A reconnect starts a new App Server process. Loaded-thread state must be
      // invalidated, while concurrent first-use resume calls must be coalesced.
      await service.reconnect();
      const concurrentAfterReconnect = await Promise.all([
        service.resumeThread(threadId),
        service.resumeThread(threadId),
      ]);
      expect(concurrentAfterReconnect.every((result) => result.thread.id === threadId)).toBe(true);
      const repeatedAfterReconnect = await service.resumeThread(threadId);
      expect(repeatedAfterReconnect.thread.id).toBe(threadId);
    } finally {
      await service.deleteThread(threadId).catch(() => {});
    }
  });

  it("explains writer conflicts owned by another Codex client", async () => {
    const otherClient = new CodexService();
    await otherClient.connect();
    const ownedElsewhere = await otherClient.startThread({
      cwd: workspace,
      approvalPolicy: "never",
      sandbox: "read-only",
    });
    try {
      await otherClient.renameThread(ownedElsewhere.thread.id, "跨客户端写锁测试");
      await expect(service.resumeThread(ownedElsewhere.thread.id)).rejects.toThrow(
        /另一个 Codex 客户端.*线程写锁/,
      );
    } finally {
      await otherClient.deleteThread(ownedElsewhere.thread.id).catch(() => {});
      await otherClient.stop();
    }
  });

  it("translates archived-session errors and resumes after restoring", async () => {
    const started = await service.startThread({
      cwd: workspace,
      approvalPolicy: "never",
      sandbox: "read-only",
    });
    const threadId = started.thread.id;
    try {
      await service.archiveThread(threadId);
      await service.reconnect();
      await expect(service.resumeThread(threadId)).rejects.toThrow(
        /\[THREAD_ARCHIVED\].*已归档/,
      );
      await service.unarchiveThread(threadId);
      const restored = await service.resumeThread(threadId);
      expect(restored.thread.id).toBe(threadId);
    } finally {
      await service.deleteThread(threadId).catch(() => {});
    }
  });

  it("reads official settings inventory and diagnostics", async () => {
    const settings = await service.getSettingsSnapshot(workspace);
    expect(settings.config.config).toBeTypeOf("object");
    expect(settings.permissionProfiles.length).toBeGreaterThan(0);
    expect(Array.isArray(settings.skills)).toBe(true);
    expect(Array.isArray(settings.mcpServers)).toBe(true);
    expect(Array.isArray(settings.plugins)).toBe(true);
    expect(Array.isArray(settings.features)).toBe(true);
    expect(Array.isArray(settings.hooks)).toBe(true);

    const catalog = await service.getPluginCatalog(workspace, false);
    expect(Array.isArray(catalog.plugins)).toBe(true);
    expect(Array.isArray(catalog.marketplaces)).toBe(true);

    const diagnostics = await service.getDiagnostics();
    expect(diagnostics.runtime.state).toBe("ready");
    expect(diagnostics.server).toBeTruthy();
    expect(diagnostics.logs.length).toBeGreaterThan(0);
  });

  it("writes, reads, and deletes MCP config in the isolated CODEX_HOME", async () => {
    const name = "desktop_test_mcp";
    await service.saveMcpServer({
      name,
      transport: "stdio",
      command: "node",
      args: ["-e", "process.exit(0)"],
      enabled: false,
      required: false,
      envPatch: { DESKTOP_TEST_ENV: "1" },
    });
    const configs = await service.listMcpConfigs();
    const saved = configs.find((item) => item.name === name);
    expect(saved).toBeTruthy();
    expect(saved?.transport).toBe("stdio");
    expect(saved?.command).toBe("node");
    expect(saved?.enabled).toBe(false);
    expect(saved?.envKeys).toContain("DESKTOP_TEST_ENV");

    await service.deleteMcpServer(name);
    const afterDelete = await service.listMcpConfigs();
    expect(afterDelete.some((item) => item.name === name)).toBe(false);
  });
});
