import { describe, expect, it } from "vitest";
import {
  parseFileCitationAttributes,
  parseFileCitationDirective,
  splitTextByFileCitations,
} from "../../src/lib/fileCitations";

describe("codex-file-citation parser", () => {
  it("parses a source PDF citation with a Chinese path", () => {
    const citation = parseFileCitationDirective(
      ':codex-file-citation{path="D:/26Fall/航空航天概论/output/pdf/航空航天概论第一章_PPT要点总结.pdf" purpose="source"}',
    );
    expect(citation).toMatchObject({
      path: "D:/26Fall/航空航天概论/output/pdf/航空航天概论第一章_PPT要点总结.pdf",
      purpose: "source",
      label: "航空航天概论第一章_PPT要点总结.pdf",
      meta: ["来源"],
      openKind: "file",
    });
  });

  it("preserves Windows paths with escaped or single backslashes", () => {
    const escaped = parseFileCitationDirective(
      ':codex-file-citation{path="D:\\\\26Fall\\\\普通物理II\\\\output\\\\pdf\\\\Question-Set-solution.pdf" purpose="output"}',
    );
    const single = parseFileCitationDirective(
      ':codex-file-citation{path="D:\\26Fall\\普通物理II\\output\\pdf\\Question-Set-solution.pdf" purpose="output"}',
    );
    expect(escaped?.path).toBe("D:\\26Fall\\普通物理II\\output\\pdf\\Question-Set-solution.pdf");
    expect(single?.path).toBe(escaped?.path);
    expect(escaped?.meta).toEqual(["输出"]);
  });

  it("parses workbook locators regardless of attribute order", () => {
    const citation = parseFileCitationDirective(
      ':codex-file-citation{sheet="Revenue Model" path="D:/reports/book.xlsx" range="C27" purpose="source" artifact_kind="workbook"}',
    );
    expect(citation).toMatchObject({
      label: "book.xlsx",
      artifactKind: "workbook",
      sheet: "Revenue Model",
      range: "C27",
      meta: ["来源", "Revenue Model!C27"],
    });
  });

  it("parses document page locators", () => {
    const citation = parseFileCitationDirective(
      ':codex-file-citation{path="/absolute/path/not-real/review.docx" purpose="source" artifact_kind="document" page_number="4"}',
    );
    // This intentionally looks like a docs example prefix; it is left alone.
    expect(citation).toBeNull();

    const actual = parseFileCitationDirective(
      ':codex-file-citation{path="D:/papers/review.docx" purpose="source" artifact_kind="document" page_number="4"}',
    );
    expect(actual?.meta).toEqual(["来源", "第 4 页"]);
  });

  it("classifies URLs, live artifacts, and unsupported paths", () => {
    expect(
      parseFileCitationDirective(
        ':codex-file-citation{path="https://example.com/review.pdf" purpose="source"}',
      )?.openKind,
    ).toBe("url");
    expect(
      parseFileCitationDirective(
        ':codex-file-citation{path="artifact-ref-123" mode="live" artifact_kind="presentation" purpose="output"}',
      )?.openKind,
    ).toBe("live");
    expect(
      parseFileCitationDirective(
        ':codex-file-citation{path="relative/review.pdf" purpose="source"}',
      )?.openKind,
    ).toBe("unsupported");
  });

  it("leaves placeholders, malformed input, and unrelated directives as text", () => {
    expect(parseFileCitationDirective(":codex-file-citation{...}")).toBeNull();
    expect(
      parseFileCitationDirective(':codex-file-citation{path="..." purpose="source"}'),
    ).toBeNull();
    expect(parseFileCitationDirective(":import{n as foo}")).toBeNull();
    expect(parseFileCitationAttributes("bad attrs")).toBeNull();
  });

  it("splits multiple citations within prose while retaining surrounding text", () => {
    const text =
      '依据 :codex-file-citation{path="D:/a/source.pdf" purpose="source"}，结果见 :codex-file-citation{path="D:/b/output.pdf" purpose="output"}。';
    const segments = splitTextByFileCitations(text);
    expect(segments.map((segment) => segment.type)).toEqual([
      "text",
      "citation",
      "text",
      "citation",
      "text",
    ]);
    expect(segments[1].type === "citation" && segments[1].citation.label).toBe("source.pdf");
    expect(segments[3].type === "citation" && segments[3].citation.label).toBe("output.pdf");
  });
});
