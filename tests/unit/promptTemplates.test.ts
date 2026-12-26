import { describe, expect, it } from "vitest";
import {
  BUILTIN_PROMPT_TEMPLATES,
  PROMPT_TEMPLATES_STORAGE_KEY,
} from "../../src/lib/promptTemplates";

describe("prompt templates", () => {
  it("provides unique built-in templates with practical content", () => {
    const ids = new Set(BUILTIN_PROMPT_TEMPLATES.map((item) => item.id));
    expect(ids.size).toBe(BUILTIN_PROMPT_TEMPLATES.length);
    expect(BUILTIN_PROMPT_TEMPLATES.length).toBeGreaterThanOrEqual(5);
    expect(
      BUILTIN_PROMPT_TEMPLATES.every(
        (item) => item.name.length > 0 && item.content.length > 20,
      ),
    ).toBe(true);
  });

  it("uses a version-independent local storage key", () => {
    expect(PROMPT_TEMPLATES_STORAGE_KEY).toBe(
      "codex-desktop-prompt-templates",
    );
  });
});
