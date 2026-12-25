import { describe, expect, it } from "vitest";
import { __binaryLocatorInternals } from "../../electron/codex/binaryLocator";

describe("binary locator helpers", () => {
  it("compares semantic versions including prereleases", () => {
    const { compareVersions } = __binaryLocatorInternals;
    expect(compareVersions("0.177.4", "0.175.0")).toBeGreaterThan(0);
    expect(compareVersions("1.2.0", "1.2.0-alpha.1")).toBeGreaterThan(0);
    expect(compareVersions("0.167.0-alpha.4.1", "0.167.0")).toBeLessThan(0);
  });

  it("extracts versions from packaged release directory names", () => {
    const { versionFromDirectoryName } = __binaryLocatorInternals;
    expect(versionFromDirectoryName("0.177.4-x86_64-pc-windows-msvc")).toBe("0.177.4");
    expect(versionFromDirectoryName("no-version")).toBe("0.0.0");
  });
});
