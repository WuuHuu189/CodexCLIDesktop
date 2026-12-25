import { describe, expect, it } from "vitest";
import { parseUnifiedDiff } from "../../src/components/DiffView";

describe("parseUnifiedDiff", () => {
  it("parses hunk line numbers and change kinds", () => {
    const diff = [
      "diff --git a/a.ts b/a.ts",
      "--- a/a.ts",
      "+++ b/a.ts",
      "@@ -2,2 +2,2 @@",
      " const a = 1;",
      "-const b = 2;",
      "+const b = 3;",
      " const c = 4;",
    ].join("\n");
    const lines = parseUnifiedDiff(diff);
    expect(lines.find((line) => line.content === "const b = 2;")).toMatchObject({
      kind: "delete",
      oldNumber: 3,
      newNumber: null,
    });
    expect(lines.find((line) => line.content === "const b = 3;")).toMatchObject({
      kind: "add",
      oldNumber: null,
      newNumber: 3,
    });
    expect(lines.find((line) => line.content === "const c = 4;")).toMatchObject({
      kind: "context",
      oldNumber: 4,
      newNumber: 4,
    });
  });

  it("returns header lines for empty or metadata-only diffs", () => {
    expect(parseUnifiedDiff("")).toHaveLength(1);
    const lines = parseUnifiedDiff("diff --git a/a b/a\nnew file mode 100644");
    expect(lines.every((line) => line.kind === "header" || line.kind === "context")).toBe(true);
  });
});
