import { useState, useSyncExternalStore } from 'react';
import type { AgentMediaContext } from '../../agent-context';
import { getProviderState, subscribeProviderState } from '../providers/registry';
import { recipient, thumbnail } from '../teaching-vision';
import type { AgentAttachment } from '../types';

export type ImageConsent = { image: AgentAttachment; recipientKey: string };

export function TeachingImage({media, question, onConfirm}: {
  question: string;
  media: AgentMediaContext;
  onConfirm: (consent: ImageConsent) => void;
}) {
  useSyncExternalStore(subscribeProviderState, getProviderState);
  const target = recipient();
  if (!target) return <div>仅依据图注和教材。当前模型的读图能力未确认，无法核实图中细节。</div>;
  return <ImagePrompt question={question} key={target.key} target={target} media={media} onConfirm={onConfirm} />;
}

function ImagePrompt({media, target, question, onConfirm}: {
  question: string;
  media: AgentMediaContext;
  target: { key: string; label: string };
  onConfirm: (consent: ImageConsent) => void;
}) {
  const [preview, setPreview] = useState<AgentAttachment>();
  const [status, setStatus] = useState('');
  if (!preview) return <div>默认仅用图注和教材。
    <button type="button" disabled={status === '准备中'} onClick={async () => {
      setStatus('准备中');
      try { setPreview(await thumbnail(media.src)); setStatus(''); }
      catch { setStatus('无法准备缩略图，未发送图片。'); }
    }}>使用这张图识别</button>{status}
  </div>;
  return <div>
    <img src={preview.dataUrl} alt={media.title} style={{maxWidth:'100%',maxHeight:90,display:'block'}} />
    <div>提问：{question}</div>
    仅本次将此缩略图、问题与教学资料发送至 {target.label}。可能产生费用。
    <button type="button" onClick={() => onConfirm({image:preview,recipientKey:target.key})}>确认发送一次</button>
    <button type="button" onClick={() => setPreview(undefined)}>取消读图</button>
  </div>;
}
