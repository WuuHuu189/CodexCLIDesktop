export type FileCitationOpenKind = "file" | "url" | "live" | "unsupported";

export interface FileCitation {
  raw: string;
  attributes: Record<string, string>;
  path: string;
  purpose: string;
  artifactKind: string | null;
  pageNumber: string | null;
  sheet: string | null;
  range: string | null;
  mode: string | null;
  label: string;
  meta: string[];
  openKind: FileCitationOpenKind;
}

export type FileCitationTextSegment =
  | { type: "text"; value: string }
  | { type: "citation"; citation: FileCitation };

const DIRECTIVE_PATTERN = /:codex-file-citation\{([^{}\r\n]*)\}/g;
const ATTRIBUTE_PATTERN =
  /([a-zA-Z_][\w-]*)\s*=\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^\s}]+))/g;

function decodeAttributeValue(value: string): string {
  // Paths commonly contain Windows single backslashes. Only unescape quote and
  // backslash escape pairs so sequences such as \26Fall remain intact.
  return value.replace(/\\(["'\\])/g, "$1");
}

export function parseFileCitationAttributes(
  source: string,
): Record<string, string> | null {
  const attributes: Record<string, string> = {};
  for (const match of source.matchAll(ATTRIBUTE_PATTERN)) {
    const key = match[1];
    const rawValue = match[2] ?? match[3] ?? match[4] ?? "";
    attributes[key] = decodeAttributeValue(rawValue);
  }
  return Object.keys(attributes).length > 0 ? attributes : null;
}

function isPlaceholderPath(value: string): boolean {
  const path = value.trim();
  return (
    !path ||
    path === "..." ||
    path.startsWith(".../") ||
    path.startsWith("...\\") ||
    path.includes("/...") ||
    path.includes("\\...") ||
    /^<[^>]+>$/.test(path) ||
    path.startsWith("/absolute/path/") ||
    path.startsWith("/abs/path/")
  );
}

function fileNameFromPath(value: string): string {
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      return decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() || url.hostname);
    } catch {
      return value;
    }
  }
  const withoutQuery = value.split(/[?#]/, 1)[0];
  const parts = withoutQuery.split(/[\\/]/).filter(Boolean);
  return parts.pop() || value;
}

function classifyOpenKind(path: string, mode: string | null): FileCitationOpenKind {
  if (/^https?:\/\//i.test(path)) {
    return "url";
  }
  if (mode === "live") {
    return "live";
  }
  if (
    /^[a-zA-Z]:[\\/]/.test(path) ||
    path.startsWith("\\\\") ||
    path.startsWith("/")
  ) {
    return "file";
  }
  return "unsupported";
}

function citationMeta(attributes: Record<string, string>): string[] {
  const meta: string[] = [];
  const purpose = attributes.purpose;
  if (purpose === "source") {
    meta.push("来源");
  } else if (purpose === "output") {
    meta.push("输出");
  }

  const pageNumber = attributes.page_number;
  if (pageNumber) {
    meta.push(`第 ${pageNumber} 页`);
  }
  const sheet = attributes.sheet;
  const range = attributes.range;
  if (sheet && range) {
    meta.push(`${sheet}!${range}`);
  } else if (sheet) {
    meta.push(sheet);
  } else if (range) {
    meta.push(range);
  }
  return meta;
}

export function parseFileCitationDirective(raw: string): FileCitation | null {
  if (!raw.startsWith(":codex-file-citation{") || !raw.endsWith("}")) {
    return null;
  }
  const source = raw.slice(":codex-file-citation{".length, -1);
  const attributes = parseFileCitationAttributes(source);
  if (!attributes?.path || isPlaceholderPath(attributes.path)) {
    return null;
  }

  return {
    raw,
    attributes,
    path: attributes.path,
    purpose: attributes.purpose || "",
    artifactKind: attributes.artifact_kind || null,
    pageNumber: attributes.page_number || null,
    sheet: attributes.sheet || null,
    range: attributes.range || null,
    mode: attributes.mode || null,
    label: fileNameFromPath(attributes.path),
    meta: citationMeta(attributes),
    openKind: classifyOpenKind(attributes.path, attributes.mode || null),
  };
}

export function splitTextByFileCitations(text: string): FileCitationTextSegment[] {
  const segments: FileCitationTextSegment[] = [];
  let cursor = 0;
  for (const match of text.matchAll(DIRECTIVE_PATTERN)) {
    const index = match.index ?? 0;
    const raw = match[0];
    const citation = parseFileCitationDirective(raw);
    if (!citation) {
      continue;
    }
    if (index > cursor) {
      segments.push({ type: "text", value: text.slice(cursor, index) });
    }
    segments.push({ type: "citation", citation });
    cursor = index + raw.length;
  }
  if (cursor < text.length) {
    segments.push({ type: "text", value: text.slice(cursor) });
  }
  return segments.length > 0 ? segments : [{ type: "text", value: text }];
}
