import {
  ArrowRight,
  CalendarHeart,
  PartyPopper,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useRef } from "react";
import type { NewYearCampaign } from "../lib/newYearCampaign";

export function NewYearDialog({
  campaign,
  onDismiss,
}: {
  campaign: NewYearCampaign;
  onDismiss: () => void;
}) {
  const primaryButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    primaryButtonRef.current?.focus();
  }, []);

  return (
    <div
      className="new-year-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onDismiss();
        }
      }}
    >
      <div className="new-year-sky" aria-hidden="true">
        {Array.from({ length: 14 }, (_, index) => (
          <i key={index} />
        ))}
      </div>

      <section
        className="new-year-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-year-title"
        aria-describedby="new-year-description"
      >
        <div className="new-year-dialog__halo" aria-hidden="true" />
        <button
          type="button"
          className="new-year-dialog__close"
          aria-label="关闭新年祝福"
          onClick={onDismiss}
        >
          <X size={17} />
        </button>

        <div className="new-year-dialog__eyebrow">
          <Sparkles size={13} />
          <span>Codex CLI Desktop 新年特别问候</span>
        </div>

        <div className="new-year-dialog__emblem" aria-hidden="true">
          <div className="new-year-dialog__emblem-orbit" />
          <div className="new-year-dialog__emblem-icon">
            <PartyPopper size={25} strokeWidth={1.8} />
          </div>
          <strong>{campaign.targetYear}</strong>
          <span>NEW YEAR</span>
        </div>

        <div className="new-year-dialog__dates">
          <span>{campaign.startYear}</span>
          <i aria-hidden="true" />
          <span>{campaign.targetYear}</span>
        </div>

        <h2 id="new-year-title">新年快乐</h2>
        <p id="new-year-description" className="new-year-dialog__lead">
          愿你在 {campaign.targetYear} 年，每一个想法都有回响，
          每一次出发都抵达新的远方。
        </p>

        <div className="new-year-dialog__wishes" aria-label="新年祝愿">
          <span>思路清澈</span>
          <i aria-hidden="true" />
          <span>代码顺遂</span>
          <i aria-hidden="true" />
          <span>灵感常新</span>
        </div>

        <div className="new-year-dialog__signature">
          <CalendarHeart size={14} />
          <span>愿所有任务都稳稳落地，愿所有期待都如约而至。</span>
        </div>

        <button
          ref={primaryButtonRef}
          type="button"
          className="new-year-dialog__primary"
          onClick={onDismiss}
        >
          <span>带着好运继续</span>
          <ArrowRight size={16} />
        </button>
      </section>
    </div>
  );
}
