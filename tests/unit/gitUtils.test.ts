import { describe, expect, it } from "vitest";
import { parseGitStatus } from "../../electron/desktop/gitUtils";

describe("parseGitStatus", () => {
  it("parses branch tracking and porcelain entries", () => {
    const parsed = parseGitStatus(
      [
        "## feature/v1.2...origin/feature/v1.2 [ahead 2, behind 1]",
        " M src/app.ts",
        "A  src/new.ts",
        " D old.txt",
      ].join("\n"),
    );
    expect(parsed.branch).toBe("feature/v1.2");
    expect(parsed.ahead).toBe(2);
    expect(parsed.behind).toBe(1);
    expect(parsed.entries).toEqual([
      { index: " ", worktree: "M", path: "src/app.ts" },
      { index: "A", worktree: " ", path: "src/new.ts" },
      { index: " ", worktree: "D", path: "old.txt" },
    ]);
  });

  it("handles a repository without commits", () => {
    const parsed = parseGitStatus("## No commits yet on main\n?? README.md");
    expect(parsed.branch).toBe("main");
    expect(parsed.entries[0]).toMatchObject({ index: "?", worktree: "?", path: "README.md" });
  });
});
