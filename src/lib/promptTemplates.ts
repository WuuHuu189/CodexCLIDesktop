export interface PromptTemplate {
  id: string;
  name: string;
  description: string;
  content: string;
  builtin?: boolean;
}

export const PROMPT_TEMPLATES_STORAGE_KEY = "codex-desktop-prompt-templates";

export const BUILTIN_PROMPT_TEMPLATES: PromptTemplate[] = [
  {
    id: "builtin-code-review",
    name: "代码审查",
    description: "从正确性、边界条件、安全性与测试覆盖审查变更",
    content:
      "请审查当前变更，优先指出会导致错误、回归、安全问题或数据损坏的事项。请按严重程度排序，给出具体文件与行号，并说明建议的修复方式；最后补充缺失的测试。",
    builtin: true,
  },
  {
    id: "builtin-bug-fix",
    name: "定位并修复问题",
    description: "先复现和定位根因，再做最小修复并验证",
    content:
      "请定位并修复以下问题。先复现问题、分析根因和影响范围，再做最小必要修改；修改后运行相关测试或构建进行验证，并总结根因、改动和验证结果。问题描述：",
    builtin: true,
  },
  {
    id: "builtin-doc-summary",
    name: "文档要点总结",
    description: "提炼文档结构、关键结论、公式与可执行事项",
    content:
      "请阅读相关文档并输出结构化总结：核心主题、关键结论、重要公式或数据、可执行事项、风险与仍需确认的问题。引用文档时保留文件名、页码或章节定位。",
    builtin: true,
  },
  {
    id: "builtin-add-tests",
    name: "补充测试",
    description: "为当前修改补充覆盖正常、边界和失败路径的测试",
    content:
      "请为当前修改补充测试。先梳理需要覆盖的正常路径、边界条件和失败场景，再编写与项目现有测试风格一致的测试，并实际运行确认全部通过。",
    builtin: true,
  },
  {
    id: "builtin-explain-code",
    name: "解释代码",
    description: "解释模块职责、调用链、关键状态和潜在风险",
    content:
      "请解释相关代码的结构与执行流程：模块职责、主要入口、关键状态变化、数据流向、异常处理和潜在风险。尽量结合具体文件和函数说明。",
    builtin: true,
  },
  {
    id: "builtin-refactor",
    name: "安全重构",
    description: "在不改变外部行为的前提下拆分与清理代码",
    content:
      "请在不改变外部行为的前提下重构相关代码。先明确当前行为与约束，再拆分职责、移除重复逻辑并保持类型与错误处理完整；完成后运行测试和构建验证。",
    builtin: true,
  },
];

function normalizeTemplate(value: unknown): PromptTemplate | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (
    typeof record.id !== "string" ||
    typeof record.name !== "string" ||
    typeof record.content !== "string" ||
    !record.name.trim() ||
    !record.content.trim()
  ) {
    return null;
  }
  return {
    id: record.id,
    name: record.name.trim().slice(0, 60),
    description:
      typeof record.description === "string"
        ? record.description.trim().slice(0, 160)
        : "",
    content: record.content.trim(),
  };
}

export function loadCustomPromptTemplates(): PromptTemplate[] {
  if (typeof localStorage === "undefined") {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(PROMPT_TEMPLATES_STORAGE_KEY) || "[]",
    );
    return Array.isArray(parsed)
      ? parsed
          .map(normalizeTemplate)
          .filter((item): item is PromptTemplate => Boolean(item))
      : [];
  } catch {
    return [];
  }
}

export function saveCustomPromptTemplates(templates: PromptTemplate[]): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  localStorage.setItem(
    PROMPT_TEMPLATES_STORAGE_KEY,
    JSON.stringify(
      templates
        .map(normalizeTemplate)
        .filter((item): item is PromptTemplate => Boolean(item)),
    ),
  );
}
