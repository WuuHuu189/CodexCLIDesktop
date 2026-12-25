import {
  AlertCircle,
  ExternalLink,
  File,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
  Presentation,
} from "lucide-react";
import { useState } from "react";
import type { FileCitation as FileCitationData } from "../lib/fileCitations";

function iconForCitation(citation: FileCitationData) {
  const extension = citation.label.toLowerCase().split(".").pop() || "";
  if (
    citation.artifactKind === "workbook" ||
    ["xlsx", "xlsm", "xls", "csv", "ods"].includes(extension)
  ) {
    return <FileSpreadsheet size={14} />;
  }
  if (
    citation.artifactKind === "presentation" ||
    ["pptx", "ppt", "odp", "key"].includes(extension)
  ) {
    return <Presentation size={14} />;
  }
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"].includes(extension)) {
    return <FileImage size={14} />;
  }
  if (
    ["js", "jsx", "ts", "tsx", "py", "rs", "go", "java", "cs", "cpp", "c", "sh", "ps1"].includes(
      extension,
    )
  ) {
    return <FileCode2 size={14} />;
  }
  if (
    citation.artifactKind === "document" ||
    ["pdf", "docx", "doc", "odt", "rtf", "md", "tex", "txt"].includes(extension)
  ) {
    return <FileText size={14} />;
  }
  return <File size={14} />;
}

export function FileCitation({ citation }: { citation: FileCitationData }) {
  const [state, setState] = useState<"idle" | "opening" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    if (state === "opening") {
      return;
    }
    setState("opening");
    setError(null);
    try {
      if (citation.openKind === "url") {
        await window.codexDesktop.openExternal(citation.path);
      } else if (citation.openKind === "file") {
        await window.codexDesktop.openFilePath(citation.path);
      } else if (citation.openKind === "live") {
        throw new Error("在线 Artifact 引用无法作为本机文件直接打开。");
      } else {
        throw new Error(`无法打开的引用路径：${citation.path}`);
      }
      setState("idle");
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : String(openError));
      setState("error");
    }
  };

  const purposeClass = ["source", "output"].includes(citation.purpose)
    ? citation.purpose
    : "file";
  const meta = citation.meta.join(" · ");
  const title = [
    citation.path,
    meta,
    state === "error" && error ? `打开失败：${error}` : "点击打开",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <button
      type="button"
      className={`file-citation file-citation--${purposeClass} ${
        state === "error" ? "file-citation--error" : ""
      }`}
      onClick={() => void open()}
      title={title}
      aria-label={`打开文件引用：${citation.label}${meta ? `，${meta}` : ""}`}
      data-citation-path={citation.path}
      data-citation-purpose={citation.purpose}
    >
      <span className="file-citation__icon">
        {state === "error" ? <AlertCircle size={14} /> : iconForCitation(citation)}
      </span>
      <span className="file-citation__copy">
        <span className="file-citation__name">{citation.label}</span>
        {(meta || state === "error") && (
          <span className="file-citation__meta">
            {state === "error" ? "打开失败 · 点击重试" : meta}
          </span>
        )}
      </span>
      <span className="file-citation__open" aria-hidden="true">
        {state === "opening" ? (
          <LoaderCircle size={13} className="spin" />
        ) : (
          <ExternalLink size={13} />
        )}
      </span>
    </button>
  );
}
