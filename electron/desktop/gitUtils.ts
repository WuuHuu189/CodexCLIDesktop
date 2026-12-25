import type { GitStatusEntry } from "../../src/shared/contracts";

export function parseGitStatus(output: string): {
  branch: string | null;
  ahead: number;
  behind: number;
  entries: GitStatusEntry[];
} {
  const lines = output.split(/\r?\n/);
  let branch: string | null = null;
  let ahead = 0;
  let behind = 0;
  const entries: GitStatusEntry[] = [];

  for (const line of lines) {
    if (!line) {
      continue;
    }
    if (line.startsWith("## ")) {
      const header = line.slice(3);
      const aheadMatch = header.match(/ahead (\d+)/);
      const behindMatch = header.match(/behind (\d+)/);
      ahead = aheadMatch ? Number(aheadMatch[1]) : 0;
      behind = behindMatch ? Number(behindMatch[1]) : 0;

      let branchPart = header.replace(/\s+\[[^\]]+\]$/, "");
      const trackingSeparator = branchPart.indexOf("...");
      if (trackingSeparator !== -1) {
        branchPart = branchPart.slice(0, trackingSeparator);
      }
      if (branchPart.startsWith("No commits yet on ")) {
        branchPart = branchPart.slice("No commits yet on ".length);
      } else if (branchPart.startsWith("Initial commit on ")) {
        branchPart = branchPart.slice("Initial commit on ".length);
      }
      branch = branchPart || "HEAD";
      continue;
    }
    if (line.length >= 4) {
      entries.push({
        index: line[0],
        worktree: line[1],
        path: line.slice(3),
      });
    }
  }
  return { branch, ahead, behind, entries };
}
