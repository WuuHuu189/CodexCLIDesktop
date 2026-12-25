import { describe, expect, it } from "vitest";
import {
  cleanUpdateText,
  describeUpdateFailure,
  normalizeUpdateReleaseNotes,
} from "../../src/shared/updateUtils";

describe("update utilities", () => {
  it("normalizes string and structured GitHub release notes", () => {
    expect(normalizeUpdateReleaseNotes("## 新功能\r\n- 一键更新")).toBe(
      "## 新功能\n- 一键更新",
    );
    expect(
      normalizeUpdateReleaseNotes([
        { version: "0.4.3", note: "修复更新流程" },
        { version: "v0.4.2", note: "加入更新入口" },
        { version: "0.4.1", note: " " },
      ]),
    ).toBe("v0.4.3\n修复更新流程\n\nv0.4.2\n加入更新入口");
  });

  it("sanitizes text and caps release notes", () => {
    expect(cleanUpdateText("a\0b\r\nc", 12)).toBe("ab\nc");
    expect(normalizeUpdateReleaseNotes("x".repeat(20_000))).toHaveLength(12_000);
  });

  it("maps common GitHub updater errors to actionable Chinese messages", () => {
    expect(describeUpdateFailure(new Error("403 rate limit exceeded"))).toContain(
      "访问频率限制",
    );
    expect(describeUpdateFailure(new Error("404 Not Found"))).toContain(
      "尚未发布",
    );
    expect(describeUpdateFailure(new Error("net::ERR_INTERNET_DISCONNECTED"))).toContain(
      "无法连接 GitHub",
    );
    expect(describeUpdateFailure(new Error("cannot find app-update.yml"))).toContain(
      "打包安装版",
    );
    expect(describeUpdateFailure(new Error("unexpected checksum"))).toBe(
      "更新失败：unexpected checksum",
    );
  });
});
