import { Check, Copy, X } from "lucide-react";
import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import type { Element } from "hast";
import "katex/dist/katex.min.css";
import type { FileCitation as FileCitationData } from "../lib/fileCitations";
import { remarkFileCitations } from "../lib/remarkFileCitations";
import { FileCitation } from "./FileCitation";

function nodeText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(nodeText).join("");
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return nodeText(node.props.children);
  }
  return "";
}

function languageFromNode(node: ReactNode): string {
  if (isValidElement<{ className?: string }>(node)) {
    const match = node.props.className?.match(/language-([\w-]+)/);
    return match?.[1] || "text";
  }
  return "text";
}

let mermaidRenderCounter = 0;

function MermaidDiagram({ code }: { code: string }) {
  const reactId = useId();
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const themeKey =
    typeof document === "undefined"
      ? "dark"
      : document.documentElement.dataset.theme || "dark";

  useEffect(() => {
    let cancelled = false;
    setSvg(null);
    setError(null);
    const renderId = `codex-mermaid-${reactId.replace(/[^A-Za-z0-9_-]/g, "")}-${++mermaidRenderCounter}`;
    void import("mermaid")
      .then(async ({ default: mermaid }) => {
        const root = getComputedStyle(document.documentElement);
        const readColor = (name: string, fallback: string) =>
          root.getPropertyValue(name).trim() || fallback;
        const dark = themeKey !== "light";
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "base",
          fontFamily: '"Segoe UI", "Microsoft YaHei", sans-serif',
          themeVariables: {
            darkMode: dark,
            background: readColor("--panel", dark ? "#111722" : "#ffffff"),
            primaryColor: readColor("--accent", "#70a9ff"),
            primaryTextColor: readColor("--on-accent", "#08111f"),
            primaryBorderColor: readColor("--accent-border", "#4d82d8"),
            lineColor: readColor("--muted", "#8c9bb2"),
            secondaryColor: readColor("--panel-2", dark ? "#182130" : "#f4f6fb"),
            tertiaryColor: readColor("--panel-3", dark ? "#202b3d" : "#e9eef8"),
            textColor: readColor("--text", dark ? "#e8eef8" : "#142033"),
          },
        });
        const result = await mermaid.render(renderId, code);
        if (!cancelled) {
          setSvg(result.svg);
        }
      })
      .catch((renderError) => {
        if (!cancelled) {
          setError(
            renderError instanceof Error
              ? renderError.message
              : String(renderError),
          );
        }
      });
    return () => {
      cancelled = true;
      document.getElementById(`d${renderId}`)?.remove();
    };
  }, [code, reactId, themeKey]);

  if (error) {
    return (
      <div className="mermaid-error" role="alert">
        图表渲染失败：{error}
      </div>
    );
  }
  if (!svg) {
    return (
      <div className="mermaid-loading" role="status">
        正在渲染 Mermaid 图表...
      </div>
    );
  }
  return (
    <div
      className="mermaid-diagram"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function CodeBlock({ children, ...props }: ComponentPropsWithoutRef<"pre">) {
  const [copied, setCopied] = useState(false);
  const codeNode = Children.toArray(children)[0];
  const text = nodeText(codeNode);
  const language = languageFromNode(codeNode);

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1_500);
  };

  if (language === "mermaid") {
    return (
      <div className="code-block mermaid-block">
        <div className="code-block__header">
          <span>mermaid</span>
          <button type="button" onClick={() => void copy()} aria-label="复制 Mermaid 源码">
            {copied ? <Check size={13} /> : <Copy size={13} />}
            {copied ? "已复制" : "复制源码"}
          </button>
        </div>
        <MermaidDiagram code={text} />
        <details className="mermaid-source">
          <summary>查看 Mermaid 源码</summary>
          <pre>{text}</pre>
        </details>
      </div>
    );
  }

  return (
    <div className="code-block">
      <div className="code-block__header">
        <span>{language}</span>
        <button type="button" onClick={() => void copy()} aria-label="复制代码">
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "已复制" : "复制"}
        </button>
      </div>
      <pre {...props}>{children}</pre>
    </div>
  );
}

function MarkdownImage({
  src,
  alt,
  ...props
}: ComponentPropsWithoutRef<"img">) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <span
        className="markdown-image-wrap"
        role="button"
        tabIndex={0}
        title="点击放大图片"
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <img
          {...props}
          src={src}
          alt={alt || "图片"}
          loading="lazy"
          className="markdown-image"
        />
      </span>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="image-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={alt || "图片预览"}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setOpen(false);
              }
            }}
          >
            <button
              type="button"
              className="image-lightbox__close"
              onClick={() => setOpen(false)}
              aria-label="关闭图片预览"
            >
              <X size={21} />
            </button>
            <img src={src} alt={alt || "图片预览"} />
          </div>,
          document.body,
        )}
    </>
  );
}

const components: Components = {
  pre: CodeBlock,
  a: ({ href, children, ...props }) => (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        event.preventDefault();
        if (href) {
          void window.codexDesktop.openExternal(href);
        }
      }}
    >
      {children}
    </a>
  ),
  img: MarkdownImage,
  span: ({ node, children, ...props }) => {
    const citation = citationFromNode(node);
    if (citation) {
      return <FileCitation citation={citation} />;
    }
    return <span {...props}>{children}</span>;
  },
};

function citationFromNode(node: Element | undefined): FileCitationData | null {
  const encoded =
    node?.properties?.dataCodexFileCitation ??
    node?.properties?.["data-codex-file-citation"];
  if (typeof encoded !== "string") {
    return null;
  }
  try {
    return JSON.parse(decodeURIComponent(encoded)) as FileCitationData;
  } catch {
    return null;
  }
}

export function MarkdownView({ children }: { children: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath, remarkFileCitations]}
        rehypePlugins={[
          [rehypeHighlight, { detect: true, ignoreMissing: true }],
          [rehypeKatex, { strict: false }],
        ]}
        components={components}
        skipHtml
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
