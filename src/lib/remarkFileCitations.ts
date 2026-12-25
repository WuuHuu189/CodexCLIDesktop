import type { Parent, PhrasingContent, Root, Text } from "mdast";
import { visit } from "unist-util-visit";
import {
  splitTextByFileCitations,
  type FileCitation,
} from "./fileCitations";

function citationHost(citation: FileCitation): PhrasingContent {
  const node: PhrasingContent = {
    type: "link",
    url: "#",
    title: null,
    data: {
      hName: "span",
      hProperties: {
        className: ["file-citation-host"],
        "data-codex-file-citation": encodeURIComponent(JSON.stringify(citation)),
      },
    },
    children: [{ type: "text", value: citation.label }],
  };
  return node;
}

export function remarkFileCitations() {
  return (tree: Root) => {
    visit(tree, "text", (node: Text, index, parent) => {
      if (!parent || typeof index !== "number") {
        return;
      }
      // Actual citations are written as plain directives. Do not mutate
      // directive-looking text that the author explicitly placed in a link.
      if (parent.type === "link" || parent.type === "linkReference") {
        return;
      }

      const segments = splitTextByFileCitations(node.value);
      if (!segments.some((segment) => segment.type === "citation")) {
        return;
      }
      const replacement: PhrasingContent[] = segments.map((segment) =>
        segment.type === "text"
          ? { type: "text", value: segment.value }
          : citationHost(segment.citation),
      );
      (parent as Parent).children.splice(index, 1, ...replacement);
      return index + replacement.length;
    });
  };
}
