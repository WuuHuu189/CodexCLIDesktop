import {
  ArrowUp,
  ImagePlus,
  LoaderCircle,
  Paperclip,
  Square,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PickedImage } from "../shared/contracts";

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
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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
