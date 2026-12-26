import { useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import type { AgentMediaContext } from '../../agent-context';
import { getProviderState, subscribeProviderState } from '../providers/registry';
import { recipient, thumbnail } from '../teaching-vision';
import type { AgentAttachment } from '../types';
import { Keyline } from './Keyline';

export type ImageConsent = { image: AgentAttachment; recipientKey: string };
export type PendingVisionDraft = ImageConsent & {
  mediaKey: string;
  mediaTitle: string;
  recipientLabel: string;
};

export function TeachingImageButton({
  media,
  disabled,
  active,
  onReady,
}: {
  media: AgentMediaContext;
  disabled?: boolean;
  active?: boolean;
  onReady: (draft: PendingVisionDraft) => void;
}) {
  useSyncExternalStore(subscribeProviderState, getProviderState);
  const [loading, setLoading] = useState(false);
  const target = recipient();

  if (!target) {
    return (
      <button
        type="button"
        className="agent-ghost-btn compact-vision-btn"
        disabled
        title="当前模型未确认读图能力，默认仅用图注与教材"
      >
        <Keyline name="eye" size={13} /> 识图
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`agent-ghost-btn compact-vision-btn${active ? ' is-active' : ''}`}
      disabled={disabled || loading}
      title="将当前图片发送给模型进行视觉识别"
      onClick={async () => {
        setLoading(true);
        try {
          const preview = await thumbnail(media.src);
          onReady({
            image: preview,
            recipientKey: target.key,
            recipientLabel: target.label,
            mediaKey: media.id + media.src,
            mediaTitle: media.title,
          });
        } catch {
          toast.error('无法准备缩略图，未发送图片');
        } finally {
          setLoading(false);
        }
      }}
    >
      <Keyline name="eye" size={13} />
      {loading ? '准备中…' : '识图'}
    </button>
  );
}

export function TeachingImageConfirmCard({
  draft,
  question,
  onConfirm,
  onCancel,
}: {
  draft: PendingVisionDraft;
  question: string;
  onConfirm: (consent: ImageConsent) => void;
  onCancel: () => void;
}) {
  return (
    <div className="teaching-vision-confirm">
      <div className="teaching-vision-confirm-body">
        <img src={draft.image.dataUrl} alt={draft.mediaTitle} className="teaching-vision-thumb" />
        <div className="teaching-vision-confirm-meta">
          <div className="teaching-vision-confirm-q" title={question}>提问：{question}</div>
          <div className="teaching-vision-confirm-hint">
            仅本次发送缩略图至 <code>{draft.recipientLabel}</code>，可能产生费用。
          </div>
        </div>
      </div>
      <div className="teaching-vision-confirm-actions">
        <button
          type="button"
          className="agent-primary-btn"
          onClick={() => onConfirm({ image: draft.image, recipientKey: draft.recipientKey })}
        >
          确认发送一次
        </button>
        <button type="button" className="agent-ghost-btn" onClick={onCancel}>
          取消
        </button>
      </div>
    </div>
  );
}
