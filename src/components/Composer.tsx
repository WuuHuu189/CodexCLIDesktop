import {
  ArrowUp,
  ImagePlus,
  ListTree,
  LoaderCircle,
  Paperclip,
  Plus,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PickedImage } from "../shared/contracts";
import {
  BUILTIN_PROMPT_TEMPLATES,
  loadCustomPromptTemplates,
  saveCustomPromptTemplates,
  type PromptTemplate,
} from "../lib/promptTemplates";

export function Composer({
  disabled,
  activeTurnId,
  running,
  placeholder,
  onSend,
  onInterrupt,
}: {
  disabled: boolean;
  activeTurnId: string | null;
  running: boolean;
  placeholder: string;
  onSend: (text: string, images: PickedImage[]) => Promise<boolean>;
  onInterrupt: () => void;
}) {
  const [text, setText] = useState("");
  const [images, setImages] = useState<PickedImage[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [customTemplates, setCustomTemplates] = useState<PromptTemplate[]>(() =>
    loadCustomPromptTemplates(),
  );
  const [templateName, setTemplateName] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const templateButtonRef = useRef<HTMLButtonElement>(null);
  const [templatePosition, setTemplatePosition] = useState({
    left: 16,
    bottom: 80,
  });
  const templates = [...BUILTIN_PROMPT_TEMPLATES, ...customTemplates];

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    textarea.style.height = "0px";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 220)}px`;
  }, [text]);

  useEffect(() => {
    if (!activeTurnId) {
      return;
    }
    setImages([]);
  }, [activeTurnId]);

  useEffect(() => {
    if (!templatesOpen) {
      return;
    }
    const updatePosition = () => {
      const rect = templateButtonRef.current?.getBoundingClientRect();
      if (!rect) {
        return;
      }
      const width = Math.min(430, window.innerWidth - 24);
      setTemplatePosition({
        left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
        bottom: Math.max(12, window.innerHeight - rect.top + 8),
      });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setTemplatesOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [templatesOpen]);

  const submit = async () => {
    if (disabled || submitting) {
      return;
    }
    if (!text.trim() && images.length === 0) {
      return;
    }
    if (activeTurnId && images.length > 0) {
      return;
    }
    setSubmitting(true);
    const accepted = await onSend(text.trim(), images);
    setSubmitting(false);
    if (accepted) {
      setText("");
      setImages([]);
    }
  };

  const pickImages = async () => {
    if (disabled || activeTurnId) {
      return;
    }
    const picked = await window.codexDesktop.pickImages();
    if (picked.length > 0) {
      setImages((current) => {
        const combined = [...current];
        for (const image of picked) {
          if (!combined.some((entry) => entry.path === image.path)) {
            combined.push(image);
          }
        }
        return combined.slice(0, 8);
      });
    }
  };

  const applyTemplate = (template: PromptTemplate) => {
    setText((current) =>
      current.trim() ? `${current.trim()}\n\n${template.content}` : template.content,
    );
    setTemplatesOpen(false);
    window.requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      textarea?.focus();
      textarea?.setSelectionRange(
        textarea.value.length,
        textarea.value.length,
      );
    });
  };

  const saveCurrentAsTemplate = () => {
    const content = text.trim();
    if (!content) {
      return;
    }
    const name = templateName.trim() || `自定义模板 ${customTemplates.length + 1}`;
    const next = [
      ...customTemplates,
      {
        id: `custom-${Date.now()}`,
        name: name.slice(0, 60),
        description: "从当前输入保存的本机模板",
        content,
      },
    ];
    setCustomTemplates(next);
    saveCustomPromptTemplates(next);
    setTemplateName("");
  };

  const removeCustomTemplate = (id: string) => {
    const next = customTemplates.filter((template) => template.id !== id);
    setCustomTemplates(next);
    saveCustomPromptTemplates(next);
  };

  return (
    <div className="composer-shell">
      {images.length > 0 && (
        <div className="composer-attachments">
          {images.map((image) => (
            <div className="composer-attachment" key={image.path}>
              <img src={image.dataUrl} alt={image.name} />
              <span>{image.name}</span>
              <button
                type="button"
                aria-label={`移除 ${image.name}`}
                onClick={() =>
                  setImages((current) => current.filter((entry) => entry.path !== image.path))
                }
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="composer">
        <div className="composer-template-anchor">
          <button
            ref={templateButtonRef}
            type="button"
            className={`composer__icon-button ${templatesOpen ? "is-active" : ""}`}
            onClick={() => setTemplatesOpen((value) => !value)}
            title="提示词模板"
            aria-label="提示词模板"
            aria-expanded={templatesOpen}
          >
            <ListTree size={18} />
          </button>
          {templatesOpen &&
            typeof document !== "undefined" &&
            createPortal(
              <div
                className="template-picker-backdrop"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget) {
                    setTemplatesOpen(false);
                  }
                }}
              >
              <div
                className="template-picker"
                role="dialog"
                aria-label="提示词模板"
                style={{
                  left: `${templatePosition.left}px`,
                  bottom: `${templatePosition.bottom}px`,
                }}
              >
              <div className="template-picker__header">
                <strong>提示词模板</strong>
                <button
                  type="button"
                  aria-label="关闭提示词模板"
                  onClick={() => setTemplatesOpen(false)}
                >
                  <X size={14} />
                </button>
              </div>
              <div className="template-picker__list">
                {templates.map((template) => (
                  <div className="template-card" key={template.id}>
                    <button
                      type="button"
                      className="template-card__apply"
                      onClick={() => applyTemplate(template)}
                    >
                      <strong>{template.name}</strong>
                      <span>{template.description}</span>
                    </button>
                    {!template.builtin && (
                      <button
                        type="button"
                        className="template-card__delete"
                        aria-label={`删除模板 ${template.name}`}
                        onClick={() => removeCustomTemplate(template.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="template-picker__save">
                <input
                  value={templateName}
                  onChange={(event) => setTemplateName(event.target.value)}
                  placeholder="给当前输入命名（可选）"
                  aria-label="新模板名称"
                />
                <button
                  type="button"
                  className="button button--small"
                  disabled={!text.trim()}
                  onClick={saveCurrentAsTemplate}
                  title={text.trim() ? "将当前输入保存为模板" : "请先输入内容"}
                >
                  <Plus size={13} />
                  保存当前输入
                </button>
              </div>
              </div>
              </div>,
              document.body,
            )}
        </div>
        <button
          type="button"
          className="composer__icon-button"
          disabled={disabled || Boolean(activeTurnId)}
          onClick={() => void pickImages()}
          title={activeTurnId ? "任务执行中仅支持追加文本" : "添加图片附件"}
          aria-label="添加图片附件"
        >
          {activeTurnId ? <Paperclip size={18} /> : <ImagePlus size={18} />}
        </button>
        <textarea
          ref={textareaRef}
          value={text}
          disabled={disabled || submitting}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              void submit();
            }
          }}
          placeholder={
            activeTurnId
              ? "向当前任务追加指令（Enter 提交，Shift+Enter 换行）"
              : placeholder
          }
          rows={1}
          aria-label="发送给 Codex 的消息"
        />
        {running || activeTurnId ? (
          <button
            type="button"
            className="composer__stop"
            onClick={onInterrupt}
            disabled={!activeTurnId || disabled}
            title="中断当前回合"
            aria-label="中断当前回合"
          >
            <Square size={14} fill="currentColor" />
            中断
          </button>
        ) : (
          <button
            type="button"
            className="composer__send"
            disabled={disabled || submitting || (!text.trim() && images.length === 0)}
            onClick={() => void submit()}
            title="发送（Enter）"
            aria-label={activeTurnId ? "追加指令" : "发送消息"}
          >
            {submitting ? <LoaderCircle size={17} className="spin" /> : <ArrowUp size={18} />}
          </button>
        )}
      </div>
      <div className="composer-hint">
        <span>Enter 发送 · Shift+Enter 换行</span>
        <span>模型调用、工具与审批均由本机官方 Codex CLI 执行</span>
      </div>
    </div>
  );
}
