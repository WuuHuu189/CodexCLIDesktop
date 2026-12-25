import { useMemo } from "react";

interface DiffLine {
  kind: "add" | "delete" | "context" | "header" | "meta";
  oldNumber: number | null;
  newNumber: number | null;
  content: string;
}

export function parseUnifiedDiff(diff: string): DiffLine[] {
  const lines = diff.replace(/\r\n/g, "\n").split("\n");
  const output: DiffLine[] = [];
  let oldNumber: number | null = null;
  let newNumber: number | null = null;

  for (const line of lines) {
    const hunk = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      oldNumber = Number(hunk[1]);
      newNumber = Number(hunk[2]);
      output.push({
        kind: "meta",
        oldNumber: null,
        newNumber: null,
        content: line,
      });
      continue;
    }
    if (
      line.startsWith("diff --git") ||
      line.startsWith("index ") ||
      line.startsWith("--- ") ||
      line.startsWith("+++ ") ||
      line.startsWith("new file mode") ||
      line.startsWith("deleted file mode") ||
      line.startsWith("similarity index") ||
      line.startsWith("rename ")
    ) {
      output.push({
        kind: "header",
        oldNumber: null,
        newNumber: null,
        content: line,
      });
      continue;
    }
    if (line.startsWith("+")) {
      output.push({
        kind: "add",
        oldNumber: null,
        newNumber: newNumber ?? 0,
        content: line.slice(1),
      });
      newNumber = (newNumber ?? 0) + 1;
      continue;
    }
    if (line.startsWith("-")) {
      output.push({
        kind: "delete",
        oldNumber: oldNumber ?? 0,
        newNumber: null,
        content: line.slice(1),
      });
      oldNumber = (oldNumber ?? 0) + 1;
      continue;
    }
    output.push({
      kind: "context",
      oldNumber: oldNumber ?? 0,
      newNumber: newNumber ?? 0,
      content: line.startsWith(" ") ? line.slice(1) : line,
    });
    if (oldNumber !== null) {
      oldNumber += 1;
    }
    if (newNumber !== null) {
      newNumber += 1;
    }
  }
  return output;
}

export function DiffView({
  diff,
  emptyLabel = "没有可显示的 Diff",
}: {
  diff: string;
  emptyLabel?: string;
}) {
  const lines = useMemo(() => parseUnifiedDiff(diff), [diff]);
  if (!diff.trim()) {
    return <div className="empty-inline">{emptyLabel}</div>;
  }
  return (
    <div className="diff-view" role="region" aria-label="代码差异">
      {lines.map((line, index) => (
        <div className={`diff-line diff-line--${line.kind}`} key={`${index}-${line.content}`}>
          <span className="diff-line__number">{line.oldNumber ?? ""}</span>
          <span className="diff-line__number">{line.newNumber ?? ""}</span>
          <span className="diff-line__marker">
            {line.kind === "add" ? "+" : line.kind === "delete" ? "-" : " "}
          </span>
          <span className="diff-line__content">{line.content || " "}</span>
        </div>
      ))}
    </div>
  );
}
