import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkdownView } from "../../src/components/MarkdownView";

describe("Markdown document enhancements", () => {
  it("renders inline and block LaTeX with KaTeX", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        MarkdownView,
        null,
        "质能方程为 $E = mc^2$。\n\n$$\n\\int_0^1 x^2 dx = \\frac{1}{3}\n$$",
      ),
    );
    expect(html).toContain('class="katex"');
    expect(html).toContain("katex-display");
    expect(html).not.toContain("$$");
  });

  it("recognizes fenced Mermaid blocks and keeps source available", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        MarkdownView,
        null,
        "```mermaid\ngraph TD\n  A[输入] --> B[输出]\n```",
      ),
    );
    expect(html).toContain("mermaid-block");
    expect(html).toContain("正在渲染 Mermaid 图表");
    expect(html).toContain("A[输入] --&gt; B[输出]");
  });

  it("wraps Markdown images in an accessible zoom trigger", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        MarkdownView,
        null,
        "![架构图](https://example.com/architecture.png)",
      ),
    );
    expect(html).toContain('class="markdown-image-wrap"');
    expect(html).toContain('role="button"');
    expect(html).toContain('title="点击放大图片"');
  });
});
