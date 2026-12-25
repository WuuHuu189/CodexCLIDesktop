import { describe, expect, it } from "vitest";
import {
  formatUpdateBytes,
  updateBannerTitle,
  updateNotesSummary,
  updatePhaseLabel,
} from "../../src/lib/updatePresentation";
import type { UpdateState } from "../../src/shared/contracts";

const baseState: UpdateState = {
  supported: true,
  phase: "available",
  currentVersion: "0.4.2",
  latestVersion: "0.4.3",
  releaseName: "v0.4.3",
  releaseDate: "2026-12-25T00:00:00.000Z",
  releaseNotes: "## 新功能\n- 一键更新\n- 更新说明",
  progressPercent: null,
  bytesPerSecond: null,
  transferred: null,
  total: null,
  message: null,
  checkedAt: null,
};

describe("update presentation", () => {
  it("formats update phases and banner titles", () => {
    expect(updatePhaseLabel(baseState)).toBe("发现新版本");
    expect(updateBannerTitle(baseState)).toBe("发现新版本 v0.4.3");
    expect(
      updateBannerTitle({
        ...baseState,
        phase: "downloading",
        progressPercent: 42.4,
      }),
    ).toBe("正在下载 v0.4.3 · 42%");
  });

  it("turns markdown release notes into a compact summary", () => {
    expect(updateNotesSummary(baseState)).toBe("新功能 · 一键更新 · 更新说明");
    expect(updateNotesSummary(baseState, 12)).toBe("新功能 · 一键更新 …");
  });

  it("formats transfer sizes", () => {
    expect(formatUpdateBytes(512)).toBe("512 B");
    expect(formatUpdateBytes(1536)).toBe("1.5 KB");
    expect(formatUpdateBytes(12.5 * 1024 * 1024)).toBe("12.5 MB");
    expect(formatUpdateBytes(null)).toBe("");
  });
});
