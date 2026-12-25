import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkdownView } from "../../src/components/MarkdownView";

describe("Markdown file citation rendering", () => {
  it("renders a real citation directive as a clickable component", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        MarkdownView,
        null,
        '依据：:codex-file-citation{path="D:/26Fall/航空航天概论/output/pdf/要点总结.pdf" purpose="source"}',
      ),
    );
    expect(html).toContain('class="file-citation file-citation--source');
    expect(html).toContain("要点总结.pdf");
    expect(html).toContain("来源");
    expect(html).toContain('data-citation-path="D:/26Fall/航空航天概论/output/pdf/要点总结.pdf"');
    expect(html).not.toContain(":codex-file-citation{");
  });

  it("does not transform a directive inside fenced code", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        MarkdownView,
        null,
        '```text\n:codex-file-citation{path="D:/a/file.pdf" purpose="source"}\n```',
      ),
    );
    expect(html).not.toContain('class="file-citation');
    expect(html).toContain(":codex-file-citation{");
  });

  it("leaves placeholders and malformed paths as ordinary text", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        MarkdownView,
        null,
        ':codex-file-citation{...} :codex-file-citation{path="..." purpose="source"}',
      ),
    );
    expect(html).not.toContain('class="file-citation');
    expect(html).toContain(":codex-file-citation{...}");
  });
});
