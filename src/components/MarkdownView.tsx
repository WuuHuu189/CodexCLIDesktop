import { Check, Copy } from "lucide-react";
import {
  Children,
  isValidElement,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import type { Element } from "hast";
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
  img: ({ src, alt, ...props }) => (
    <img
      {...props}
      src={src}
      alt={alt || "图片"}
      loading="lazy"
      className="markdown-image"
    />
  ),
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
        remarkPlugins={[remarkGfm, remarkFileCitations]}
        rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}
        components={components}
        skipHtml
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
