import { ExternalLink, RotateCcw, TerminalSquare } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Terminal as XTerm, type ITheme } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import type {
  TerminalDataEvent,
  TerminalExitEvent,
  TerminalSessionInfo,
} from "../shared/contracts";
import { shortPath } from "../lib/format";

type TerminalStatus = "idle" | "starting" | "running" | "exited" | "error";

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

function cssColor(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || fallback;
}

function terminalTheme(): ITheme {
  const light = document.documentElement.dataset.theme === "light";
  return {
    foreground: cssColor("--text", light ? "#182234" : "#e9eef6"),
    background: cssColor("--code-bg", light ? "#f1f4f9" : "#080c12"),
    cursor: cssColor("--accent", light ? "#2d6bdc" : "#70a9ff"),
    cursorAccent: cssColor("--code-bg", light ? "#f1f4f9" : "#080c12"),
    selectionBackground: cssColor("--accent-soft", "rgba(112, 169, 255, 0.24)"),
    selectionInactiveBackground: light
      ? "rgba(45, 107, 220, 0.12)"
      : "rgba(112, 169, 255, 0.12)",
    black: light ? "#273449" : "#1b2230",
    red: light ? "#c63d4d" : "#ff7180",
    green: light ? "#16865a" : "#58d598",
    yellow: light ? "#a86611" : "#f3b562",
    blue: light ? "#2d6bdc" : "#70a9ff",
    magenta: light ? "#7152d9" : "#af94ff",
    cyan: light ? "#0d7b88" : "#5ed4df",
    white: light ? "#46536a" : "#bdc7d8",
    brightBlack: light ? "#69778f" : "#66758e",
    brightRed: light ? "#df5263" : "#ff8e9a",
    brightGreen: light ? "#1b9f6c" : "#77e3ad",
    brightYellow: light ? "#bf791f" : "#ffd08a",
    brightBlue: light ? "#3f81ef" : "#93beff",
    brightMagenta: light ? "#896ce7" : "#c7b3ff",
    brightCyan: light ? "#1595a1" : "#83e3eb",
    brightWhite: light ? "#182234" : "#f3f6fb",
  };
}

function statusLabel(status: TerminalStatus): string {
  switch (status) {
    case "starting":
      return "正在启动";
    case "running":
      return "运行中";
    case "exited":
      return "已退出";
    case "error":
      return "启动失败";
    default:
      return "未连接";
  }
}

export function TerminalPanel({
  active,
  workspacePath,
  onOpenExternal,
}: {
  active: boolean;
  workspacePath: string | null;
  onOpenExternal: (path: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const sessionWorkspaceRef = useRef<string | null>(null);
  const generationRef = useRef(0);
  const startingRef = useRef<{ workspacePath: string; generation: number } | null>(
    null,
  );
  const pendingDataRef = useRef(new Map<string, string[]>());
  const pendingExitRef = useRef(new Map<string, TerminalExitEvent>());
  const [status, setStatus] = useState<TerminalStatus>("idle");
  const [session, setSession] = useState<TerminalSessionInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restartKey, setRestartKey] = useState(0);
  const consumedRestartRef = useRef(restartKey);

  const invalidateSession = useCallback(() => {
    generationRef.current += 1;
    const id = sessionIdRef.current;
    sessionIdRef.current = null;
    sessionWorkspaceRef.current = null;
    startingRef.current = null;
    if (id) {
      void window.codexDesktop.disposeTerminal(id).catch(() => undefined);
    }
  }, []);

  const fitAndResize = useCallback(() => {
    const host = hostRef.current;
    const term = terminalRef.current;
    const fitAddon = fitAddonRef.current;
    if (
      !host ||
      !term ||
      !fitAddon ||
      host.offsetParent === null ||
      host.clientWidth < 120 ||
      host.clientHeight < 64
    ) {
      return;
    }
    try {
      fitAddon.fit();
      const id = sessionIdRef.current;
      if (id && term.cols >= 20 && term.rows >= 5) {
        void window.codexDesktop
          .resizeTerminal(id, term.cols, term.rows)
          .catch(() => undefined);
      }
    } catch {
      // A fit can race with the panel being hidden or the terminal being disposed.
    }
  }, []);

  const finishExit = useCallback((event: TerminalExitEvent, term: XTerm) => {
    if (sessionIdRef.current !== event.id) {
      return;
    }
    sessionIdRef.current = null;
    sessionWorkspaceRef.current = null;
    startingRef.current = null;
    setStatus("exited");
    const suffix = event.signal === null ? "" : `，信号 ${event.signal}`;
    term.write(
      `\r\n\x1b[33m[终端进程已退出，代码 ${event.exitCode}${suffix}]\x1b[0m\r\n`,
    );
  }, []);

  const connect = useCallback(
    async (targetWorkspace: string) => {
      const term = terminalRef.current;
      if (!term) {
        return;
      }
      const generation = generationRef.current + 1;
      generationRef.current = generation;
      const previousId = sessionIdRef.current;
      sessionIdRef.current = null;
      sessionWorkspaceRef.current = null;
      if (previousId) {
        void window.codexDesktop.disposeTerminal(previousId).catch(() => undefined);
      }
      startingRef.current = { workspacePath: targetWorkspace, generation };
      setError(null);
      setSession(null);
      setStatus("starting");
      term.reset();

      await nextFrame();
      await nextFrame();
      if (generationRef.current !== generation) {
        return;
      }
      fitAndResize();
      try {
        const info = await window.codexDesktop.createTerminal({
          cwd: targetWorkspace,
          cols: term.cols || 100,
          rows: term.rows || 30,
        });
        if (
          generationRef.current !== generation ||
          terminalRef.current !== term
        ) {
          void window.codexDesktop.disposeTerminal(info.id).catch(() => undefined);
          return;
        }
        sessionIdRef.current = info.id;
        sessionWorkspaceRef.current = targetWorkspace;
        startingRef.current = null;
        setSession(info);
        setStatus("running");
        const pending = pendingDataRef.current.get(info.id);
        pendingDataRef.current.delete(info.id);
        if (pending) {
          for (const chunk of pending) {
            term.write(chunk);
          }
        }
        const pendingExit = pendingExitRef.current.get(info.id);
        pendingExitRef.current.delete(info.id);
        if (pendingExit) {
          finishExit(pendingExit, term);
        } else {
          fitAndResize();
          term.focus();
        }
      } catch (caught) {
        if (generationRef.current !== generation) {
          return;
        }
        startingRef.current = null;
        const message =
          caught instanceof Error ? caught.message : String(caught);
        setError(message);
        setStatus("error");
        term.write(`\x1b[31m无法启动内嵌终端：${message}\x1b[0m\r\n`);
      }
    },
    [finishExit, fitAndResize],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }
    const term = new XTerm({
      allowTransparency: false,
      convertEol: false,
      cursorBlink: true,
      cursorStyle: "bar",
      fontFamily:
        '"Cascadia Mono", "Cascadia Code", "JetBrains Mono", Consolas, monospace',
      fontSize: 13,
      fontWeight: "400",
      fontWeightBold: 650,
      letterSpacing: 0,
      lineHeight: 1.24,
      minimumContrastRatio: 1,
      scrollback: 8_000,
      smoothScrollDuration: 80,
      theme: terminalTheme(),
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(host);
    terminalRef.current = term;
    fitAddonRef.current = fitAddon;

    const inputSubscription = term.onData((data) => {
      const id = sessionIdRef.current;
      if (!id) {
        return;
      }
      void window.codexDesktop.writeTerminal(id, data).catch((caught) => {
        term.write(
          `\r\n\x1b[31m发送输入失败：${
            caught instanceof Error ? caught.message : String(caught)
          }\x1b[0m\r\n`,
        );
      });
    });

    term.attachCustomKeyEventHandler((event) => {
      if (event.type !== "keydown" || !event.ctrlKey || !event.shiftKey) {
        return true;
      }
      if (event.code === "KeyC") {
        const selection = term.getSelection();
        if (selection) {
          void navigator.clipboard?.writeText(selection).catch(() => undefined);
        }
        return false;
      }
      if (event.code === "KeyV") {
        void navigator.clipboard
          ?.readText()
          .then((text) => term.paste(text))
          .catch(() => undefined);
        return false;
      }
      return true;
    });

    const offData = window.codexDesktop.onTerminalData(
      (event: TerminalDataEvent) => {
        if (event.id === sessionIdRef.current) {
          term.write(event.data);
          return;
        }
        const chunks = pendingDataRef.current.get(event.id) ?? [];
        const bufferedSize = chunks.reduce((total, chunk) => total + chunk.length, 0);
        if (bufferedSize + event.data.length <= 256 * 1024) {
          chunks.push(event.data);
          pendingDataRef.current.set(event.id, chunks);
        }
        while (pendingDataRef.current.size > 8) {
          const oldest = pendingDataRef.current.keys().next().value;
          if (typeof oldest !== "string") {
            break;
          }
          pendingDataRef.current.delete(oldest);
        }
      },
    );
    const offExit = window.codexDesktop.onTerminalExit(
      (event: TerminalExitEvent) => {
        if (event.id === sessionIdRef.current) {
          finishExit(event, term);
          return;
        }
        pendingExitRef.current.set(event.id, event);
        while (pendingExitRef.current.size > 8) {
          const oldest = pendingExitRef.current.keys().next().value;
          if (typeof oldest !== "string") {
            break;
          }
          pendingExitRef.current.delete(oldest);
        }
      },
    );

    const resizeObserver = new ResizeObserver(() => {
      requestAnimationFrame(fitAndResize);
    });
    resizeObserver.observe(host);
    const handleWindowResize = () => requestAnimationFrame(fitAndResize);
    window.addEventListener("resize", handleWindowResize);
    const themeObserver = new MutationObserver(() => {
      term.options.theme = terminalTheme();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "style"],
    });

    return () => {
      resizeObserver.disconnect();
      themeObserver.disconnect();
      window.removeEventListener("resize", handleWindowResize);
      offData();
      offExit();
      inputSubscription.dispose();
      invalidateSession();
      pendingDataRef.current.clear();
      pendingExitRef.current.clear();
      fitAddon.dispose();
      term.dispose();
      fitAddonRef.current = null;
      terminalRef.current = null;
    };
  }, [finishExit, fitAndResize, invalidateSession]);

  useEffect(() => {
    if (!active) {
      return;
    }
    const term = terminalRef.current;
    if (!term) {
      return;
    }
    if (!workspacePath) {
      invalidateSession();
      term.reset();
      setSession(null);
      setError(null);
      setStatus("idle");
      return;
    }
    if (consumedRestartRef.current !== restartKey) {
      consumedRestartRef.current = restartKey;
      void connect(workspacePath);
      return;
    }
    const sessionMatches =
      sessionIdRef.current !== null &&
      sessionWorkspaceRef.current === workspacePath;
    const startingMatches =
      startingRef.current?.workspacePath === workspacePath &&
      startingRef.current.generation === generationRef.current;
    if (sessionMatches || startingMatches) {
      requestAnimationFrame(() => {
        fitAndResize();
        term.focus();
      });
      return;
    }
    void connect(workspacePath);
  }, [
    active,
    connect,
    fitAndResize,
    invalidateSession,
    restartKey,
    workspacePath,
  ]);

  return (
    <section
      className={`terminal-panel ${active ? "" : "is-hidden"}`}
      aria-label="内嵌终端"
    >
      <div className="terminal-panel__bar">
        <div className="terminal-panel__meta">
          <span className={`terminal-panel__status is-${status}`}>
            <i aria-hidden="true" />
            {statusLabel(status)}
          </span>
          <span
            className="terminal-panel__cwd mono"
            title={workspacePath ?? undefined}
          >
            {workspacePath ? shortPath(workspacePath, 48) : "未选择工作区"}
          </span>
        </div>
        <div className="terminal-panel__actions">
          <button
            type="button"
            aria-label="重启终端"
            title="重新启动终端"
            disabled={!workspacePath}
            onClick={() => setRestartKey((value) => value + 1)}
          >
            <RotateCcw size={13} />
            <span>重启</span>
          </button>
          <button
            type="button"
            aria-label="在外部终端打开"
            title="继续使用原来的外部终端入口"
            disabled={!workspacePath}
            onClick={() => workspacePath && onOpenExternal(workspacePath)}
          >
            <ExternalLink size={13} />
            <span>外部打开</span>
          </button>
        </div>
      </div>
      <div className="terminal-panel__stage">
        <div
          ref={hostRef}
          className="terminal-host"
          aria-label="终端命令输入与输出"
        />
        {!workspacePath && (
          <div className="terminal-panel__empty">
            <TerminalSquare size={24} />
            <strong>还没有可用的工作区</strong>
            <span>先在左侧选择项目或对话，再回到这里运行命令。</span>
          </div>
        )}
        {error && (
          <div className="terminal-panel__error" role="alert">
            {error}
          </div>
        )}
      </div>
      <div className="terminal-panel__footer">
        <span>
          {session?.shell
            ? `Shell：${session.shell}`
            : "在当前工作目录中直接运行命令"}
        </span>
        <span>Ctrl+Shift+C 复制 · Ctrl+Shift+V 粘贴</span>
      </div>
    </section>
  );
}
