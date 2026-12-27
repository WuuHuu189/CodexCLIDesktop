import {
  AlertTriangle,
  Blocks,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  FolderOpen,
  LoaderCircle,
  Package,
  Plus,
  RefreshCw,
  Search,
  ServerCog,
  Sparkles,
  Trash2,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  MarketplaceRecord,
  McpServerConfigInput,
  McpServerConfigRecord,
  McpServerRecord,
  PluginCatalogSnapshot,
  PluginDetailRecord,
  PluginRecord,
  PluginSearchRecord,
  SettingsSnapshot,
} from "../shared/contracts";
import { prettyJson, shortPath } from "../lib/format";

type FeedbackTone = "success" | "error" | "warning";

interface FeedbackState {
  tone: FeedbackTone;
  text: string;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function Feedback({ value }: { value: FeedbackState | null }) {
  if (!value) {
    return null;
  }
  return (
    <div className={`settings-alert settings-alert--${value.tone}`}>
      {value.tone === "success" ? (
        <CheckCircle2 size={15} />
      ) : value.tone === "error" ? (
        <XCircle size={15} />
      ) : (
        <CircleAlert size={15} />
      )}
      {value.text}
    </div>
  );
}

function useCapabilityAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const run = useCallback(
    async <T,>(
      key: string,
      action: () => Promise<T>,
      successMessage?: string,
    ): Promise<T | null> => {
      setBusy(key);
      setFeedback(null);
      try {
        const result = await action();
        if (successMessage) {
          setFeedback({ tone: "success", text: successMessage });
        }
        return result;
      } catch (error) {
        setFeedback({ tone: "error", text: errorText(error) });
        return null;
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  return { busy, feedback, setFeedback, run };
}

function parsePatchText(text: string): Record<string, string | null> {
  const patch: Record<string, string | null> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    if (line.startsWith("!")) {
      const key = line.slice(1).trim();
      if (!key) {
        throw new Error("删除项格式应为 !KEY。");
      }
      patch[key] = null;
      continue;
    }
    const separator = line.indexOf("=");
    if (separator <= 0) {
      throw new Error(`格式错误：${line}，应为 KEY=value 或 !KEY。`);
    }
    patch[line.slice(0, separator).trim()] = line.slice(separator + 1);
  }
  return patch;
}

function optionalNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const number = Number(trimmed);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function mcpStatusView(server: McpServerRecord): {
  key: string;
  label: string;
} {
  const toolCount = Object.keys(server.tools).length;
  if (server.toolsError) {
    return { key: "failed", label: "启动失败" };
  }
  const runtime = (server.runtimeStatus || "").toLowerCase();
  if (
    runtime === "authenticationrequired" ||
    server.authStatus === "authenticationRequired"
  ) {
    return { key: "authenticationRequired", label: "需要认证" };
  }
  if (
    ["connected", "ready", "running"].includes(runtime) ||
    toolCount > 0
  ) {
    return { key: "connected", label: "已连接" };
  }
  if (["starting", "startingup", "loading"].includes(runtime)) {
    return { key: "starting", label: "启动中" };
  }
  if (["failed", "error"].includes(runtime)) {
    return { key: "failed", label: "启动失败" };
  }
  if (server.runtimeStatus) {
    return { key: server.runtimeStatus, label: server.runtimeStatus };
  }
  return { key: "unknown", label: "未报告状态" };
}

interface McpFormState {
  name: string;
  transport: "stdio" | "http";
  command: string;
  argsText: string;
  cwd: string;
  url: string;
  bearerTokenEnvVar: string;
  startupTimeoutSec: string;
  toolTimeoutSec: string;
  enabled: boolean;
  required: boolean;
  envPatchText: string;
  httpHeadersPatchText: string;
}

const EMPTY_MCP_FORM: McpFormState = {
  name: "",
  transport: "stdio",
  command: "",
  argsText: "",
  cwd: "",
  url: "",
  bearerTokenEnvVar: "",
  startupTimeoutSec: "",
  toolTimeoutSec: "",
  enabled: true,
  required: false,
  envPatchText: "",
  httpHeadersPatchText: "",
};

function mcpFormFromConfig(config: McpServerConfigRecord | null): McpFormState {
  if (!config) {
    return { ...EMPTY_MCP_FORM };
  }
  return {
    name: config.name,
    transport: config.transport === "http" ? "http" : "stdio",
    command: config.command ?? "",
    argsText: config.args.join("\n"),
    cwd: config.cwd ?? "",
    url: config.url ?? "",
    bearerTokenEnvVar: config.bearerTokenEnvVar ?? "",
    startupTimeoutSec:
      config.startupTimeoutSec === null ? "" : String(config.startupTimeoutSec),
    toolTimeoutSec:
      config.toolTimeoutSec === null ? "" : String(config.toolTimeoutSec),
    enabled: config.enabled,
    required: config.required,
    envPatchText: "",
    httpHeadersPatchText: "",
  };
}

export function McpCapabilityPanel({
  snapshot,
  activeThreadId,
  onRefresh,
}: {
  snapshot: SettingsSnapshot;
  activeThreadId: string | null;
  onRefresh: () => Promise<void>;
}) {
  const { busy, feedback, setFeedback, run } = useCapabilityAction();
  const [configs, setConfigs] = useState<McpServerConfigRecord[]>([]);
  const [details, setDetails] = useState<Record<string, McpServerRecord>>({});
  const [editingName, setEditingName] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<McpFormState>({ ...EMPTY_MCP_FORM });
  const [toolDraft, setToolDraft] = useState<{
    server: string;
    tool: string;
    argsText: string;
    result: string | null;
    error: string | null;
  } | null>(null);
  const [resourceDraft, setResourceDraft] = useState<{
    server: string;
    uri: string;
    result: string | null;
    error: string | null;
  } | null>(null);

  const loadConfigs = useCallback(async () => {
    const next = await window.codexDesktop.listMcpConfigs();
    setConfigs(next);
  }, []);

  useEffect(() => {
    void loadConfigs().catch((error) => {
      setFeedback({ tone: "error", text: errorText(error) });
    });
  }, [loadConfigs, setFeedback]);

  const configByName = useMemo(
    () => new Map(configs.map((config) => [config.name, config])),
    [configs],
  );
  const serverMap = useMemo(() => {
    const map = new Map<string, McpServerRecord>();
    for (const server of snapshot.mcpServers) {
      map.set(server.name, server);
    }
    for (const config of configs) {
      if (!map.has(config.name)) {
        map.set(config.name, {
          name: config.name,
          runtimeStatus: "notLoaded",
          pluginId: null,
          httpOrigin: null,
          serverInfo: null,
          tools: {},
          resources: [],
          resourceTemplates: [],
          authStatus: "unknown",
          toolsError: null,
        });
      }
    }
    return map;
  }, [configs, snapshot.mcpServers]);
  const serverNames = [...serverMap.keys()].sort((left, right) =>
    left.localeCompare(right),
  );

  const openEditor = useCallback((name?: string) => {
    if (!name) {
      setEditingName("new");
      setForm({ ...EMPTY_MCP_FORM });
      return;
    }
    setEditingName(name);
    setForm(mcpFormFromConfig(configByName.get(name) ?? null));
  }, [configByName]);

  const saveServer = async () => {
    const envPatch = parsePatchText(form.envPatchText);
    const httpHeadersPatch = parsePatchText(form.httpHeadersPatchText);
    const input: McpServerConfigInput = {
      name: form.name.trim(),
      transport: form.transport,
      command: form.transport === "stdio" ? form.command : null,
      args:
        form.transport === "stdio"
          ? form.argsText
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter(Boolean)
          : [],
      cwd: form.transport === "stdio" ? form.cwd.trim() || null : null,
      url: form.transport === "http" ? form.url.trim() : null,
      bearerTokenEnvVar: form.bearerTokenEnvVar.trim() || null,
      startupTimeoutSec: optionalNumber(form.startupTimeoutSec),
      toolTimeoutSec: optionalNumber(form.toolTimeoutSec),
      enabled: form.enabled,
      required: form.required,
      envPatch,
      httpHeadersPatch,
    };
    const saved = await run(
      "save",
      async () => {
        await window.codexDesktop.saveMcpServer(input);
        await onRefresh();
        await loadConfigs();
      },
      editingName === "new" ? "MCP Server 已添加并重新加载。" : "MCP Server 已更新并重新加载。",
    );
    if (saved !== null) {
      setEditingName(null);
    }
  };

  const deleteServer = async (name: string) => {
    if (!window.confirm(`确认删除 MCP Server「${name}」？此操作会修改官方 Codex 配置。`)) {
      return;
    }
    await run(
      `delete:${name}`,
      async () => {
        await window.codexDesktop.deleteMcpServer(name);
        await onRefresh();
        await loadConfigs();
        setDetails((current) => {
          const next = { ...current };
          delete next[name];
          return next;
        });
      },
      `已删除 MCP Server「${name}」。`,
    );
  };

  return (
    <>
      <section className="settings-hero">
        <div className="settings-hero__icon"><ServerCog size={23} /></div>
        <div>
          <h3>MCP Servers（{serverNames.length}）</h3>
          <p>
            管理官方配置中的 MCP 服务、OAuth 授权和运行状态，并在当前会话中测试工具调用。
          </p>
        </div>
      </section>
      <div className="capability-toolbar">
        <div className="capability-toolbar__group">
          <button
            type="button"
            className="button button--small"
            disabled={Boolean(busy)}
            onClick={() =>
              void run(
                "reload",
                async () => {
                  await window.codexDesktop.reloadMcpServers();
                  await onRefresh();
                  await loadConfigs();
                },
                "已重新加载 MCP Servers。",
              )
            }
          >
            <RefreshCw size={13} className={busy === "reload" ? "spin" : ""} />
            重新加载全部
          </button>
          <button
            type="button"
            className="button button--primary button--small"
            onClick={() => openEditor()}
          >
            <Plus size={13} />
            添加 MCP Server
          </button>
        </div>
      </div>
      <Feedback value={feedback} />

      {editingName && (
        <section className="settings-card capability-editor">
          <div className="settings-card__heading">
            <Wrench size={17} />
            <div>
              <h3>{editingName === "new" ? "添加 MCP Server" : `编辑 ${editingName}`}</h3>
              <p>写入官方配置后应用会调用 config/mcpServer/reload。已有敏感环境变量值不会显示。</p>
            </div>
          </div>
          <div className="capability-form-grid">
            <label>
              <span>名称</span>
              <input
                value={form.name}
                disabled={editingName !== "new"}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="例如 node_repl"
              />
            </label>
            <label>
              <span>传输方式</span>
              <select
                value={form.transport}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    transport: event.target.value as "stdio" | "http",
                  }))
                }
              >
                <option value="stdio">stdio · 本地进程</option>
                <option value="http">HTTP / Streamable HTTP</option>
              </select>
            </label>
            {form.transport === "stdio" ? (
              <>
                <label>
                  <span>启动命令</span>
                  <input
                    value={form.command}
                    onChange={(event) => setForm((current) => ({ ...current, command: event.target.value }))}
                    placeholder="例如 node、uvx 或 npx"
                  />
                </label>
                <label>
                  <span>工作目录</span>
                  <input
                    value={form.cwd}
                    onChange={(event) => setForm((current) => ({ ...current, cwd: event.target.value }))}
                    placeholder="可选"
                  />
                </label>
                <label className="capability-field--wide">
                  <span>命令参数（每行一个）</span>
                  <textarea
                    rows={4}
                    value={form.argsText}
                    onChange={(event) => setForm((current) => ({ ...current, argsText: event.target.value }))}
                  />
                </label>
              </>
            ) : (
              <>
                <label className="capability-field--wide">
                  <span>服务 URL</span>
                  <input
                    value={form.url}
                    onChange={(event) => setForm((current) => ({ ...current, url: event.target.value }))}
                    placeholder="https://example.com/mcp"
                  />
                </label>
                <label>
                  <span>Bearer Token 环境变量名</span>
                  <input
                    value={form.bearerTokenEnvVar}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, bearerTokenEnvVar: event.target.value }))
                    }
                    placeholder="例如 MCP_ACCESS_TOKEN"
                  />
                </label>
              </>
            )}
            <label>
              <span>启动超时（秒）</span>
              <input
                type="number"
                min={1}
                value={form.startupTimeoutSec}
                onChange={(event) =>
                  setForm((current) => ({ ...current, startupTimeoutSec: event.target.value }))
                }
              />
            </label>
            <label>
              <span>工具超时（秒）</span>
              <input
                type="number"
                min={1}
                value={form.toolTimeoutSec}
                onChange={(event) =>
                  setForm((current) => ({ ...current, toolTimeoutSec: event.target.value }))
                }
              />
            </label>
            <label className="capability-field--wide">
              <span>环境变量更新（每行 KEY=value；!KEY 删除；留空保留已有值）</span>
              <textarea
                rows={3}
                value={form.envPatchText}
                onChange={(event) =>
                  setForm((current) => ({ ...current, envPatchText: event.target.value }))
                }
                placeholder="API_KEY=新的值&#10;!OLD_KEY"
              />
            </label>
            {form.transport === "http" && (
              <label className="capability-field--wide">
                <span>HTTP Headers 更新（每行 Header=value；!Header 删除；留空保留已有值）</span>
                <textarea
                  rows={3}
                  value={form.httpHeadersPatchText}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      httpHeadersPatchText: event.target.value,
                    }))
                  }
                />
              </label>
            )}
          </div>
          {editingName !== "new" && (
            <p className="settings-note">
              现有环境变量键：{configByName.get(editingName)?.envKeys.join("、") || "无"}
              ；HTTP Header 键：{configByName.get(editingName)?.httpHeaderKeys.join("、") || "无"}。
              敏感值不会回显到界面。
            </p>
          )}
          <label className="capability-check-row">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(event) => setForm((current) => ({ ...current, enabled: event.target.checked }))}
            />
            启用此 MCP Server
          </label>
          <label className="capability-check-row">
            <input
              type="checkbox"
              checked={form.required}
              onChange={(event) => setForm((current) => ({ ...current, required: event.target.checked }))}
            />
            标记为必需服务
          </label>
          <div className="capability-editor__actions">
            <button
              type="button"
              className="button button--primary"
              disabled={busy === "save"}
              onClick={() => void saveServer()}
            >
              {busy === "save" ? <LoaderCircle size={14} className="spin" /> : <CheckCircle2 size={14} />}
              保存并重新加载
            </button>
            <button type="button" className="button" onClick={() => setEditingName(null)}>
              取消
            </button>
          </div>
        </section>
      )}

      <div className="settings-list">
        {serverNames.map((name) => {
          const server = serverMap.get(name)!;
          const config = configByName.get(name);
          const detail = details[name] ?? server;
          const toolNames = Object.keys(detail.tools);
          const statusView = mcpStatusView(detail);
          const resources = detail.resources
            .map((resource) => {
              if (!resource || typeof resource !== "object") {
                return null;
              }
              const item = resource as Record<string, unknown>;
              return {
                name: typeof item.name === "string" ? item.name : "",
                uri: typeof item.uri === "string" ? item.uri : "",
              };
            })
            .filter((item): item is { name: string; uri: string } => Boolean(item?.uri));
          return (
            <details className="settings-list-item capability-mcp-item" key={name} open={editingName === name}>
              <summary>
                <div className="settings-list-item__main">
                  <span className={`status-dot status-dot--${statusView.key}`} />
                  <div>
                    <strong>{name}</strong>
                    <span>
                      {config?.transport === "http"
                        ? config.url || server.httpOrigin || "HTTP"
                        : config?.command
                          ? `${config.command} ${config.args.join(" ")}`
                          : server.httpOrigin || "stdio / 本地进程"}
                    </span>
                  </div>
                </div>
                <div className="settings-list-item__meta">
                  <span>{toolNames.length} tools</span>
                  <span>{server.authStatus || "unknown"}</span>
                  <span>{statusView.label}</span>
                  <ChevronDown size={15} />
                </div>
              </summary>
              <div className="settings-list-item__body">
                <div className="capability-action-row">
                  <button
                    type="button"
                    className="button button--small"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      void run(
                        `detail:${name}`,
                        async () => {
                          const next = await window.codexDesktop.getMcpServerDetail(name);
                          setDetails((current) => ({ ...current, [name]: next }));
                        },
                        "已刷新 MCP 完整状态。",
                      )
                    }
                  >
                    <RefreshCw size={13} className={busy === `detail:${name}` ? "spin" : ""} />
                    刷新详情
                  </button>
                  <button
                    type="button"
                    className="button button--small"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      void run(
                        `oauth:${name}`,
                        async () => {
                          const result = await window.codexDesktop.startMcpOauthLogin(name);
                          if (result.authorizationUrl) {
                            await window.codexDesktop.openExternal(result.authorizationUrl);
                          }
                        },
                        "已打开 MCP OAuth 登录页，完成后请刷新状态。",
                      )
                    }
                  >
                    OAuth 登录
                  </button>
                  <button
                    type="button"
                    className="button button--small"
                    onClick={() => openEditor(name)}
                  >
                    <Wrench size={13} />
                    编辑配置
                  </button>
                  <button
                    type="button"
                    className="button button--danger button--small"
                    disabled={Boolean(busy)}
                    onClick={() => void deleteServer(name)}
                  >
                    <Trash2 size={13} />
                    删除
                  </button>
                </div>
                {config && (
                  <dl className="context-list">
                    <div><dt>传输方式</dt><dd>{config.transport}</dd></div>
                    <div><dt>环境变量键</dt><dd>{config.envKeys.join("、") || "无"}</dd></div>
                    <div><dt>Header 键</dt><dd>{config.httpHeaderKeys.join("、") || "无"}</dd></div>
                    <div><dt>Plugin</dt><dd>{server.pluginId || "无"}</dd></div>
                  </dl>
                )}
                {detail.toolsError && <div className="inline-error">{detail.toolsError}</div>}
                <div className="capability-subsection">
                  <strong>工具（{toolNames.length}）</strong>
                  {toolNames.length === 0 ? (
                    <span className="muted">当前没有发现工具。</span>
                  ) : (
                    <div className="capability-chip-row">
                      {toolNames.map((tool) => (
                        <button
                          type="button"
                          key={tool}
                          className="settings-chip capability-tool-chip"
                          onClick={() =>
                            setToolDraft({
                              server: name,
                              tool,
                              argsText: "{}",
                              result: null,
                              error: null,
                            })
                          }
                        >
                          {tool}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {toolDraft?.server === name && (
                  <div className="capability-test-box">
                    <strong>测试工具：{toolDraft.tool}</strong>
                    {!activeThreadId && (
                      <div className="inline-error">请先在主界面打开一个会话，再测试 MCP 工具。</div>
                    )}
                    <textarea
                      rows={4}
                      className="mono"
                      value={toolDraft.argsText}
                      onChange={(event) =>
                        setToolDraft((current) =>
                          current ? { ...current, argsText: event.target.value } : current,
                        )
                      }
                    />
                    <div className="capability-action-row">
                      <button
                        type="button"
                        className="button button--primary button--small"
                        disabled={!activeThreadId || busy === `tool:${name}`}
                        onClick={() => {
                          let parsed: unknown;
                          try {
                            parsed = JSON.parse(toolDraft.argsText || "{}");
                          } catch (error) {
                            setToolDraft((current) =>
                              current ? { ...current, error: `JSON 无效：${errorText(error)}` } : current,
                            );
                            return;
                          }
                          void run(`tool:${name}`, async () => {
                            try {
                              const result = await window.codexDesktop.callMcpTool({
                                threadId: activeThreadId!,
                                server: name,
                                tool: toolDraft.tool,
                                arguments: parsed as never,
                              });
                              setToolDraft((current) =>
                                current
                                  ? { ...current, result: prettyJson(result), error: null }
                                  : current,
                              );
                            } catch (error) {
                              setToolDraft((current) =>
                                current ? { ...current, result: null, error: errorText(error) } : current,
                              );
                            }
                          });
                        }}
                      >
                        <Wrench size={13} />
                        执行测试
                      </button>
                      <button type="button" className="button button--small" onClick={() => setToolDraft(null)}>
                        <X size={13} />
                        关闭
                      </button>
                    </div>
                    {toolDraft.error && <div className="inline-error">{toolDraft.error}</div>}
                    {toolDraft.result && <pre className="json-output">{toolDraft.result}</pre>}
                  </div>
                )}
                <div className="capability-subsection">
                  <strong>资源（{resources.length}）</strong>
                  {resources.length > 0 && (
                    <div className="capability-chip-row">
                      {resources.slice(0, 12).map((resource) => (
                        <button
                          type="button"
                          key={resource.uri}
                          className="settings-chip"
                          title={resource.uri}
                          onClick={() =>
                            setResourceDraft({
                              server: name,
                              uri: resource.uri,
                              result: null,
                              error: null,
                            })
                          }
                        >
                          {resource.name || resource.uri}
                        </button>
                      ))}
                    </div>
                  )}
                  {(!config || config.transport === "http" || resources.length === 0) && (
                    <div className="capability-inline-form">
                      <input
                        value={resourceDraft?.server === name ? resourceDraft.uri : ""}
                        placeholder="输入 Resource URI，例如 file:///..."
                        onChange={(event) =>
                          setResourceDraft({
                            server: name,
                            uri: event.target.value,
                            result: null,
                            error: null,
                          })
                        }
                      />
                      <button
                        type="button"
                        className="button button--small"
                        disabled={!resourceDraft?.uri || busy === `resource:${name}`}
                        onClick={() =>
                          void run(`resource:${name}`, async () => {
                            try {
                              const result = await window.codexDesktop.readMcpResource({
                                server: name,
                                uri: resourceDraft!.uri,
                                threadId: activeThreadId,
                              });
                              setResourceDraft((current) =>
                                current
                                  ? { ...current, result: prettyJson(result), error: null }
                                  : current,
                              );
                            } catch (error) {
                              setResourceDraft((current) =>
                                current ? { ...current, result: null, error: errorText(error) } : current,
                              );
                            }
                          })
                        }
                      >
                        读取资源
                      </button>
                    </div>
                  )}
                  {resourceDraft?.server === name && (
                    <div className="capability-test-box">
                      <span className="mono">{resourceDraft.uri}</span>
                      {resourceDraft.error && <div className="inline-error">{resourceDraft.error}</div>}
                      {resourceDraft.result && <pre className="json-output">{resourceDraft.result}</pre>}
                    </div>
                  )}
                </div>
                <details className="raw-details">
                  <summary>
                    <span>原始工具与认证状态</span>
                    <ChevronDown size={14} />
                  </summary>
                  <pre>{prettyJson({ tools: detail.tools, resources: detail.resources, serverInfo: detail.serverInfo })}</pre>
                </details>
              </div>
            </details>
          );
        })}
        {serverNames.length === 0 && (
          <div className="settings-empty">官方配置中当前没有 MCP Server，可点击“添加 MCP Server”。</div>
        )}
      </div>
    </>
  );
}

export function SkillsCapabilityPanel({
  snapshot,
  workspacePath,
  onRefresh,
}: {
  snapshot: SettingsSnapshot;
  workspacePath: string | null;
  onRefresh: () => Promise<void>;
}) {
  const { busy, feedback, run } = useCapabilityAction();
  const extraRoots = useMemo(
    () =>
      [
        ...new Set(
          snapshot.skills
            .map((group) => group.cwd)
            .filter((cwd) => cwd && cwd !== workspacePath),
        ),
      ],
    [snapshot.skills, workspacePath],
  );

  const addExtraRoot = async () => {
    const folder = await window.codexDesktop.pickFolder();
    if (!folder) {
      return;
    }
    await run(
      "add-root",
      async () => {
        await window.codexDesktop.setSkillExtraRoots([...extraRoots, folder]);
        await onRefresh();
      },
      `已添加 Skills 扫描目录：${shortPath(folder, 60)}`,
    );
  };

  return (
    <>
      <section className="settings-hero">
        <div className="settings-hero__icon"><Sparkles size={23} /></div>
        <div>
          <h3>Skills</h3>
          <p>启用或停用官方 Skills、重新扫描目录，并管理额外的 Skills 来源；不直接改写 SKILL.md。</p>
        </div>
      </section>
      <div className="capability-toolbar">
        <div className="capability-toolbar__group">
          <button
            type="button"
            className="button button--small"
            disabled={Boolean(busy)}
            onClick={() =>
              void run(
                "reload-skills",
                async () => {
                  await window.codexDesktop.reloadSkills(workspacePath);
                  await onRefresh();
                },
                "已强制重新扫描 Skills。",
              )
            }
          >
            <RefreshCw size={13} className={busy === "reload-skills" ? "spin" : ""} />
            重新扫描
          </button>
          <button type="button" className="button button--small" onClick={() => void addExtraRoot()}>
            <Plus size={13} />
            添加扫描目录
          </button>
        </div>
      </div>
      <Feedback value={feedback} />
      {extraRoots.length > 0 && (
        <section className="settings-card">
          <div className="settings-card__heading">
            <FolderOpen size={17} />
            <div>
              <h3>额外扫描目录（{extraRoots.length}）</h3>
              <p>通过官方 skills/extraRoots/set 持久化管理。</p>
            </div>
          </div>
          <div className="capability-root-list">
            {extraRoots.map((root) => (
              <div className="capability-root-row" key={root}>
                <span className="mono" title={root}>{shortPath(root, 70)}</span>
                <button
                  type="button"
                  className="icon-button icon-button--small"
                  aria-label={`移除扫描目录 ${root}`}
                  disabled={Boolean(busy)}
                  onClick={() =>
                    void run(
                      `remove-root:${root}`,
                      async () => {
                        await window.codexDesktop.setSkillExtraRoots(
                          extraRoots.filter((item) => item !== root),
                        );
                        await onRefresh();
                      },
                      "已移除 Skills 扫描目录。",
                    )
                  }
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      {snapshot.skills.map((group) => (
        <section className="settings-card" key={group.cwd || "default"}>
          <div className="settings-card__heading">
            <FolderOpen size={17} />
            <div>
              <h3 className="mono">{shortPath(group.cwd || "默认扫描目录", 64)}</h3>
              <p>{group.skills.length} 个 Skills</p>
            </div>
          </div>
          {group.errors.map((error, index) => (
            <div className="inline-error" key={index}>{error.path}：{error.message}</div>
          ))}
          <div className="settings-grid">
            {group.skills.map((skill) => (
              <div className={`skill-card ${skill.enabled ? "" : "is-disabled"}`} key={`${skill.path}-${skill.name}`}>
                <div className="skill-card__top">
                  <span className="skill-card__icon"><Sparkles size={15} /></span>
                  <strong>{skill.name}</strong>
                  <span className={`settings-chip ${skill.enabled ? "" : "is-disabled"}`}>
                    {skill.enabled ? "已启用" : "已停用"}
                  </span>
                </div>
                <p>{skill.shortDescription || skill.description}</p>
                <code title={skill.path}>{shortPath(skill.path, 50)}</code>
                <div className="skill-card__actions">
                  <button
                    type="button"
                    className={`button button--small ${skill.enabled ? "" : "button--primary"}`}
                    disabled={Boolean(busy)}
                    onClick={() =>
                      void run(
                        `skill:${skill.path}`,
                        async () => {
                          await window.codexDesktop.setSkillEnabled({
                            path: skill.path,
                            name: skill.name,
                            enabled: !skill.enabled,
                          });
                          await onRefresh();
                        },
                        skill.enabled
                          ? `已停用 Skill「${skill.name}」。`
                          : `已启用 Skill「${skill.name}」。`,
                      )
                    }
                  >
                    {busy === `skill:${skill.path}` && <LoaderCircle size={13} className="spin" />}
                    {skill.enabled ? "停用" : "启用"}
                  </button>
                </div>
              </div>
            ))}
          </div>
          {group.skills.length === 0 && (
            <div className="settings-empty">该目录下没有可用 Skills。</div>
          )}
        </section>
      ))}
      {snapshot.skills.length === 0 && (
        <div className="settings-empty">没有返回 Skills 数据。</div>
      )}
    </>
  );
}

function pluginKey(plugin: PluginRecord): string {
  return `${plugin.marketplace}:${plugin.id || plugin.name}:${plugin.localVersion || plugin.version || ""}`;
}

export function PluginsCapabilityPanel({
  snapshot,
  workspacePath,
  onRefresh,
}: {
  snapshot: SettingsSnapshot;
  workspacePath: string | null;
  onRefresh: () => Promise<void>;
}) {
  const { busy, feedback, setFeedback, run } = useCapabilityAction();
  const [catalog, setCatalog] = useState<PluginCatalogSnapshot | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<PluginSearchRecord[] | null>(null);
  const [details, setDetails] = useState<Record<string, PluginDetailRecord>>({});
  const [marketplaceSource, setMarketplaceSource] = useState("");
  const [marketplaceRef, setMarketplaceRef] = useState("");

  const loadCatalog = useCallback(
    async (forceRefetch = false) => {
      const next = await window.codexDesktop.getPluginCatalog(
        workspacePath,
        forceRefetch,
      );
      setCatalog(next);
    },
    [workspacePath],
  );

  useEffect(() => {
    void loadCatalog(false).catch((error) => {
      setFeedback({ tone: "error", text: errorText(error) });
    });
  }, [loadCatalog, setFeedback]);

  const plugins = catalog?.plugins ?? snapshot.plugins;
  const marketplaces = catalog?.marketplaces ?? [];

  const refreshAfterMutation = async (forceRefetch = true) => {
    await onRefresh();
    await loadCatalog(forceRefetch);
  };

  const search = async () => {
    if (!searchTerm.trim()) {
      setSearchResults(null);
      return;
    }
    const result = await run(
      "search",
      () =>
        window.codexDesktop.searchPlugins({
          searchTerm: searchTerm.trim(),
          cwd: workspacePath,
          limit: 50,
        }),
    );
    if (result) {
      setSearchResults(result.data);
    }
  };

  const installPlugin = async (plugin: PluginRecord) => {
    const searchPlugin = plugin as PluginSearchRecord;
    const result = await run(
      `install:${pluginKey(plugin)}`,
      async () => {
        const installed = await window.codexDesktop.installPlugin({
          pluginName: plugin.name || plugin.id,
          marketplacePath: searchPlugin.marketplacePath ?? null,
          remoteMarketplaceName: searchPlugin.marketplacePath
            ? null
            : plugin.marketplace || null,
        });
        await refreshAfterMutation(true);
        return installed;
      },
    );
    if (result) {
      setSearchResults((current) =>
        current
          ? current.map((item) =>
              item.id === plugin.id && item.marketplace === plugin.marketplace
                ? {
                    ...item,
                    installed: true,
                    enabled: true,
                    localVersion: item.version,
                  }
                : item,
            )
          : current,
      );
      const authCount = result.appsNeedingAuth.length;
      setFeedback({
        tone: authCount > 0 ? "warning" : "success",
        text:
          authCount > 0
            ? `Plugin 已安装，但有 ${authCount} 个关联应用仍需要登录：${result.appsNeedingAuth
                .map((app) => app.name)
                .join("、")}`
            : `Plugin「${plugin.name}」已安装。`,
      });
    }
  };

  const uninstallPlugin = async (plugin: PluginRecord) => {
    if (!window.confirm(`确认卸载 Plugin「${plugin.name}」？`)) {
      return;
    }
    const result = await run(
      `uninstall:${plugin.id}`,
      async () => {
        await window.codexDesktop.uninstallPlugin(plugin.id);
        await refreshAfterMutation(true);
      },
      `已卸载 Plugin「${plugin.name}」。`,
    );
    if (result !== null) {
      setSearchResults((current) =>
        current
          ? current.map((item) =>
              item.id === plugin.id && item.marketplace === plugin.marketplace
                ? { ...item, installed: false, enabled: false }
                : item,
            )
          : current,
      );
      setDetails((current) => {
        const next = { ...current };
        delete next[plugin.id];
        return next;
      });
    }
  };

  const readDetail = async (plugin: PluginRecord) => {
    const searchPlugin = plugin as PluginSearchRecord;
    const detail = await run(
      `read:${pluginKey(plugin)}`,
      () =>
        window.codexDesktop.readPlugin({
          pluginName: plugin.name || plugin.id,
          marketplacePath: searchPlugin.marketplacePath ?? null,
          remoteMarketplaceName: searchPlugin.marketplacePath
            ? null
            : plugin.marketplace || null,
        }),
    );
    if (detail) {
      setDetails((current) => ({
        ...current,
        [plugin.id || plugin.name]: detail,
      }));
    }
  };

  const renderPlugin = (plugin: PluginRecord) => {
    const key = pluginKey(plugin);
    const detail = details[plugin.id || plugin.name];
    return (
      <details className="settings-list-item capability-plugin-item" key={key}>
        <summary>
          <div className="settings-list-item__main">
            <span className={`status-dot ${plugin.installed && plugin.enabled ? "status-dot--connected" : ""}`} />
            <div>
              <strong>{plugin.name}</strong>
              <span>{plugin.marketplace} · {plugin.version || plugin.localVersion || "version —"}</span>
            </div>
          </div>
          <div className="settings-list-item__meta">
            <span>{plugin.installed ? (plugin.enabled ? "enabled" : "disabled") : "not installed"}</span>
            <ChevronDown size={15} />
          </div>
        </summary>
        <div className="settings-list-item__body">
          <p>{plugin.description || "官方市场未提供描述。"}</p>
          {plugin.keywords.length > 0 && (
            <div className="capability-chip-row">
              {plugin.keywords.slice(0, 8).map((keyword) => (
                <span className="settings-chip" key={keyword}>#{keyword}</span>
              ))}
            </div>
          )}
          <div className="capability-action-row">
            <button
              type="button"
              className="button button--small"
              disabled={Boolean(busy)}
              onClick={() => void readDetail(plugin)}
            >
              查看详情
            </button>
            {plugin.installed ? (
              <button
                type="button"
                className="button button--danger button--small"
                disabled={Boolean(busy)}
                onClick={() => void uninstallPlugin(plugin)}
              >
                <Trash2 size={13} />
                卸载
              </button>
            ) : (
              <button
                type="button"
                className="button button--primary button--small"
                disabled={Boolean(busy)}
                onClick={() => void installPlugin(plugin)}
              >
                <Package size={13} />
                安装
              </button>
            )}
          </div>
          {detail && (
            <div className="capability-detail-box">
              <p>{detail.description || "没有更多描述。"}</p>
              <dl className="context-list">
                <div><dt>Skills</dt><dd>{detail.skills.join("、") || "无"}</dd></div>
                <div><dt>MCP Servers</dt><dd>{detail.mcpServers.join("、") || "无"}</dd></div>
                <div><dt>Apps</dt><dd>{detail.apps.join("、") || "无"}</dd></div>
                <div><dt>Hooks</dt><dd>{detail.hooks.join("、") || "无"}</dd></div>
                <div><dt>计划任务</dt><dd>{detail.scheduledTasks === null ? "未提供" : detail.scheduledTasks}</dd></div>
              </dl>
            </div>
          )}
        </div>
      </details>
    );
  };

  return (
    <>
      <section className="settings-hero">
        <div className="settings-hero__icon"><Package size={23} /></div>
        <div>
          <h3>Plugins 与 Marketplaces</h3>
          <p>搜索、安装、卸载和修复官方 Plugins，并管理 Git 或本地 Marketplace 来源。</p>
        </div>
      </section>
      <div className="capability-toolbar">
        <div className="capability-toolbar__group capability-search">
          <Search size={14} />
          <input
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void search();
              }
            }}
            placeholder="搜索插件或能力..."
          />
          <button
            type="button"
            className="button button--primary button--small"
            disabled={busy === "search"}
            onClick={() => void search()}
          >
            {busy === "search" ? <LoaderCircle size={13} className="spin" /> : <Search size={13} />}
            搜索
          </button>
        </div>
        <div className="capability-toolbar__group">
          <button
            type="button"
            className="button button--small"
            disabled={Boolean(busy)}
            onClick={() =>
              void run(
                "refresh",
                async () => {
                  await loadCatalog(true);
                  await onRefresh();
                },
                "已刷新插件目录与安装状态。",
              )
            }
          >
            <RefreshCw size={13} className={busy === "refresh" ? "spin" : ""} />
            刷新目录
          </button>
          <button
            type="button"
            className="button button--small"
            disabled={Boolean(busy)}
            onClick={() =>
              void run(
                "reconcile",
                async () => {
                  await window.codexDesktop.reconcilePlugins("manual refresh");
                  await refreshAfterMutation(true);
                },
                "已重新同步 Plugin 安装状态。",
              )
            }
          >
            <Wrench size={13} />
            修复安装状态
          </button>
        </div>
      </div>
      <Feedback value={feedback} />
      {catalog?.errors.map((error, index) => (
        <div className="inline-error" key={`${error.marketplace}-${index}`}>
          {error.marketplace}：{error.message}
        </div>
      ))}

      {searchResults !== null && (
        <section className="settings-card">
          <div className="settings-card__heading">
            <Search size={17} />
            <div>
              <h3>搜索结果（{searchResults.length}）</h3>
              <p>来自官方 plugin/search；安装前可展开查看描述和详情。</p>
            </div>
          </div>
          <div className="settings-list">
            {searchResults.map((plugin) => renderPlugin(plugin))}
            {searchResults.length === 0 && (
              <div className="settings-empty">没有找到匹配的 Plugin。</div>
            )}
          </div>
        </section>
      )}

      <section className="settings-card">
        <div className="settings-card__heading">
          <Package size={17} />
          <div>
            <h3>已发现 Plugins（{plugins.length}）</h3>
            <p>安装状态与版本来自官方 plugin/list。</p>
          </div>
        </div>
        <div className="settings-list">
          {plugins.map((plugin) => renderPlugin(plugin))}
          {plugins.length === 0 && (
            <div className="settings-empty">当前没有发现 Plugins。</div>
          )}
        </div>
      </section>

      <section className="settings-card">
        <div className="settings-card__heading">
          <ServerCog size={17} />
          <div>
            <h3>Marketplaces（{marketplaces.length}）</h3>
            <p>添加 Git 市场或本地市场后，可刷新目录和移除来源。</p>
          </div>
        </div>
        <div className="capability-inline-form">
          <input
            value={marketplaceSource}
            onChange={(event) => setMarketplaceSource(event.target.value)}
            placeholder="Git URL 或本地 Marketplace 路径"
          />
          <input
            value={marketplaceRef}
            onChange={(event) => setMarketplaceRef(event.target.value)}
            placeholder="分支 / Tag（可选）"
          />
          <button
            type="button"
            className="button button--primary button--small"
            disabled={!marketplaceSource.trim() || Boolean(busy)}
            onClick={() =>
              void run(
                "marketplace-add",
                async () => {
                  const result = await window.codexDesktop.addMarketplace({
                    source: marketplaceSource.trim(),
                    refName: marketplaceRef.trim() || null,
                  });
                  setMarketplaceSource("");
                  setMarketplaceRef("");
                  await refreshAfterMutation(true);
                  setFeedback({
                    tone: "success",
                    text: result.alreadyAdded
                      ? `Marketplace「${result.marketplaceName}」已经存在。`
                      : `已添加 Marketplace「${result.marketplaceName}」。`,
                  });
                },
              )
            }
          >
            <Plus size={13} />
            添加市场
          </button>
        </div>
        {marketplaces.map((marketplace: MarketplaceRecord) => (
          <div className="capability-root-row" key={marketplace.name}>
            <div>
              <strong>{marketplace.name}</strong>
              <span className="mono">{marketplace.path ? shortPath(marketplace.path, 64) : "远程目录"}</span>
              <span className="muted">{marketplace.pluginCount} plugins</span>
            </div>
            <div className="capability-action-row">
              <button
                type="button"
                className="button button--small"
                disabled={Boolean(busy)}
                onClick={() =>
                  void run(
                    `marketplace-upgrade:${marketplace.name}`,
                    async () => {
                      await window.codexDesktop.upgradeMarketplace(marketplace.name);
                      await refreshAfterMutation(true);
                    },
                    `已升级 Marketplace「${marketplace.name}」。`,
                  )
                }
              >
                升级
              </button>
              <button
                type="button"
                className="button button--danger button--small"
                disabled={Boolean(busy)}
                onClick={() => {
                  if (!window.confirm(`确认移除 Marketplace「${marketplace.name}」？`)) {
                    return;
                  }
                  void run(
                    `marketplace-remove:${marketplace.name}`,
                    async () => {
                      await window.codexDesktop.removeMarketplace(marketplace.name);
                      await refreshAfterMutation(true);
                    },
                    `已移除 Marketplace「${marketplace.name}」。`,
                  );
                }}
              >
                <Trash2 size={13} />
                移除
              </button>
            </div>
          </div>
        ))}
        {marketplaces.length === 0 && (
          <div className="settings-empty">没有返回 Marketplace 目录。</div>
        )}
      </section>
    </>
  );
}

export function FeaturesHooksPanel({
  snapshot,
  onRefresh,
}: {
  snapshot: SettingsSnapshot;
  onRefresh: () => Promise<void>;
}) {
  const { busy, feedback, run } = useCapabilityAction();
  const hookCount = snapshot.hooks.reduce((sum, group) => sum + group.hooks.length, 0);

  return (
    <>
      <section className="settings-hero">
        <div className="settings-hero__icon"><Blocks size={23} /></div>
        <div>
          <h3>实验功能与 Hooks</h3>
          <p>通过官方接口切换当前进程的实验能力，并只读查看项目加载的 Hooks。</p>
        </div>
      </section>
      <Feedback value={feedback} />

      <section className="settings-card">
        <div className="settings-card__heading">
          <AlertTriangle size={17} />
          <div>
            <h3>实验功能（{snapshot.features.length}）</h3>
            <p>实验功能可能改变协议或界面行为；enablement/set 是进程级运行时开关。</p>
          </div>
        </div>
        <div className="settings-list">
          {snapshot.features.map((feature) => (
            <div className="feature-row" key={feature.name}>
              <span className={`status-dot ${feature.enabled ? "status-dot--connected" : ""}`} />
              <div>
                <strong>{feature.displayName || feature.name}</strong>
                <span>{feature.description || feature.name}</span>
              </div>
              <span className="settings-chip">{feature.stage}</span>
              <button
                type="button"
                className={`button button--small ${feature.enabled ? "" : "button--primary"}`}
                disabled={Boolean(busy)}
                onClick={() =>
                  void run(
                    `feature:${feature.name}`,
                    async () => {
                      await window.codexDesktop.setExperimentalFeatures({
                        [feature.name]: !feature.enabled,
                      });
                      await onRefresh();
                    },
                    feature.enabled
                      ? `已关闭实验功能「${feature.displayName || feature.name}」。`
                      : `已开启实验功能「${feature.displayName || feature.name}」。`,
                  )
                }
              >
                {busy === `feature:${feature.name}` && <LoaderCircle size={13} className="spin" />}
                {feature.enabled ? "关闭" : "开启"}
              </button>
            </div>
          ))}
          {snapshot.features.length === 0 && (
            <div className="settings-empty">没有返回实验功能列表。</div>
          )}
        </div>
      </section>

      <section className="settings-card">
        <div className="settings-card__heading">
          <Wrench size={17} />
          <div>
            <h3>Hooks（{hookCount}）</h3>
            <p>只读展示 hooks/list；Hooks 可能自动运行命令或调用 MCP，本版本不提供直接编辑。</p>
          </div>
        </div>
        {snapshot.hooks.map((group) => (
          <div className="capability-hook-group" key={group.cwd || "default"}>
            <div className="capability-subsection">
              <strong className="mono">{shortPath(group.cwd || "默认扫描目录", 64)}</strong>
            </div>
            {group.errors.map((error, index) => (
              <div className="inline-error" key={index}>{error.path}：{error.message}</div>
            ))}
            {group.warnings.map((warning, index) => (
              <div className="settings-alert settings-alert--warning" key={index}>{warning}</div>
            ))}
            {group.hooks.map((hook) => (
              <div className="capability-hook-row" key={hook.key}>
                <div>
                  <strong>{hook.eventName}</strong>
                  <span>{hook.handlerType}</span>
                </div>
                <code title={hook.sourcePath}>
                  {hook.command || (hook.server && hook.tool ? `${hook.server} / ${hook.tool}` : hook.sourcePath)}
                </code>
                <div className="capability-chip-row">
                  <span className={`settings-chip ${hook.enabled ? "" : "is-disabled"}`}>
                    {hook.enabled ? "enabled" : "disabled"}
                  </span>
                  <span className="settings-chip">{hook.trustStatus}</span>
                  <span className="settings-chip">{hook.source}</span>
                </div>
              </div>
            ))}
            {group.hooks.length === 0 && (
              <div className="settings-empty">该目录没有配置 Hooks。</div>
            )}
          </div>
        ))}
        {snapshot.hooks.length === 0 && (
          <div className="settings-empty">没有返回 Hooks 数据。</div>
        )}
      </section>
    </>
  );
}
