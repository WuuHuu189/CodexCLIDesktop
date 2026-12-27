import type * as nodePty from "@homebridge/node-pty-prebuilt-multiarch";
import { describe, expect, it } from "vitest";
import {
  normalizeTerminalSize,
  resolveTerminalShell,
  TerminalService,
} from "../../electron/terminal/terminalService";

class FakePty {
  pid = 4242;
  cols: number;
  rows: number;
  process = "fake-shell";
  handleFlowControl = false;
  writes: Array<string | Buffer> = [];
  resizes: Array<{ cols: number; rows: number }> = [];
  killed = false;
  private readonly dataListeners = new Set<(data: string) => void>();
  private readonly exitListeners = new Set<
    (event: { exitCode: number; signal?: number }) => void
  >();

  constructor(
    cols: number,
    rows: number,
    private readonly exitOnKill = false,
  ) {
    this.cols = cols;
    this.rows = rows;
  }

  onData(listener: (data: string) => void) {
    this.dataListeners.add(listener);
    return { dispose: () => this.dataListeners.delete(listener) };
  }

  onExit(
    listener: (event: { exitCode: number; signal?: number }) => void,
  ) {
    this.exitListeners.add(listener);
    return { dispose: () => this.exitListeners.delete(listener) };
  }

  emitData(data: string): void {
    for (const listener of this.dataListeners) {
      listener(data);
    }
  }

  emitExit(exitCode: number, signal?: number): void {
    for (const listener of this.exitListeners) {
      listener({ exitCode, signal });
    }
  }

  write(data: string | Buffer): void {
    this.writes.push(data);
  }

  resize(cols: number, rows: number): void {
    this.cols = cols;
    this.rows = rows;
    this.resizes.push({ cols, rows });
  }

  clear(): void {}
  pause(): void {}
  resume(): void {}

  kill(): void {
    this.killed = true;
    if (this.exitOnKill) {
      this.emitExit(0);
    }
  }
}

describe("terminal service", () => {
  it("normalizes terminal dimensions into safe bounds", () => {
    expect(normalizeTerminalSize(1, 1)).toEqual({ cols: 20, rows: 5 });
    expect(normalizeTerminalSize(120.9, 42.7)).toEqual({
      cols: 120,
      rows: 42,
    });
    expect(normalizeTerminalSize(9_999, 9_999)).toEqual({
      cols: 400,
      rows: 200,
    });
  });

  it("selects the Windows shell and respects the environment override", () => {
    expect(resolveTerminalShell("win32", {})).toEqual({
      command: "powershell.exe",
      args: ["-NoLogo"],
    });
    expect(
      resolveTerminalShell("win32", {
        CODEX_DESKTOP_SHELL: "C:\\Windows\\System32\\cmd.exe",
      }),
    ).toEqual({
      command: "C:\\Windows\\System32\\cmd.exe",
      args: ["/K"],
    });
    expect(
      resolveTerminalShell("linux", { SHELL: "/bin/zsh" }),
    ).toEqual({
      command: "/bin/zsh",
      args: [],
    });
  });

  it("spawns in the authorized directory and forwards terminal events", async () => {
    const fakePty = new FakePty(100, 30);
    let spawnArgs: unknown[] = [];
    const fakeSpawn = ((...args: unknown[]) => {
      spawnArgs = args;
      return fakePty as unknown as nodePty.IPty;
    }) as typeof nodePty.spawn;
    const service = new TerminalService({
      resolveCwd: async () => "D:\\Authorized\\Project",
      platform: "win32",
      env: { PATH: "C:\\Windows\\System32" },
      spawn: fakeSpawn,
      createId: () => "terminal-1",
    });
    const dataEvents: unknown[] = [];
    const exitEvents: unknown[] = [];
    service.on("data", (event) => dataEvents.push(event));
    service.on("exit", (event) => exitEvents.push(event));

    const created = await service.create({
      cwd: "D:\\Authorized\\Project",
      cols: 100,
      rows: 30,
    });

    expect(created).toEqual({
      id: "terminal-1",
      cwd: "D:\\Authorized\\Project",
      shell: "powershell.exe",
    });
    expect(spawnArgs[0]).toBe("powershell.exe");
    expect(spawnArgs[1]).toEqual(["-NoLogo"]);
    expect(spawnArgs[2]).toMatchObject({
      cwd: "D:\\Authorized\\Project",
      cols: 100,
      rows: 30,
      env: {
        PATH: "C:\\Windows\\System32",
        TERM: "xterm-256color",
        COLORTERM: "truecolor",
      },
    });
    expect(service.activeCount).toBe(1);

    fakePty.emitData("PS D:\\Authorized\\Project> ");
    service.write("terminal-1", "Get-ChildItem\r");
    service.resize("terminal-1", 130.8, 41.2);
    expect(dataEvents).toEqual([
      { id: "terminal-1", data: "PS D:\\Authorized\\Project> " },
    ]);
    expect(fakePty.writes).toEqual(["Get-ChildItem\r"]);
    expect(fakePty.resizes).toEqual([{ cols: 130, rows: 41 }]);

    fakePty.emitExit(7);
    expect(exitEvents).toEqual([
      { id: "terminal-1", exitCode: 7, signal: null },
    ]);
    expect(service.activeCount).toBe(0);
  });

  it("disposes a session without forwarding its intentional kill as an exit", async () => {
    const fakePty = new FakePty(100, 30, true);
    const fakeSpawn = (() =>
      fakePty as unknown as nodePty.IPty) as typeof nodePty.spawn;
    const service = new TerminalService({
      resolveCwd: async (target) => target,
      platform: "win32",
      env: {},
      spawn: fakeSpawn,
      createId: () => "terminal-2",
    });
    const exits: unknown[] = [];
    service.on("exit", (event) => exits.push(event));
    await service.create({ cwd: "D:\\Project", cols: 80, rows: 24 });

    service.dispose("terminal-2");

    expect(fakePty.killed).toBe(true);
    expect(service.activeCount).toBe(0);
    expect(exits).toEqual([]);
  });
});
