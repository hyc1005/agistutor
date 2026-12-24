import {parseMarkdownBlocks, type ParsedBlock} from './markdown-blocks';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {useStreamText} from './useStreamText';
import { useReplyPreferences } from './reply-prefs';
import { createGisBlockContext, isGisBlockEnabled, transformProseWithGisBlocks } from '../gis-blocks/registry';
import { FormulaBlock, parseMathAst } from '../gis-blocks/formula';
import { DataTableBlock } from '../gis-blocks/table';
import type { GisBlockRenderContext, GisInlineMatchContext } from '../gis-blocks/types';
import '../gis-blocks/gis-blocks.css';

const words = new Intl.Segmenter(undefined, {granularity:'word'});

// Animate only the trailing words. Stable offsets keep earlier words from replaying.
function enteringText(text:string) {
  const segments = words.segment(text);
  const start = segments.containing(Math.max(0,text.length-64))?.index ?? 0;
  return [text.slice(0,start), ...Array.from(words.segment(text.slice(start)), part =>
    part.isWordLike && !/\d/.test(part.segment)
      ? <span key={start+part.index} className="agent-word">{part.segment}</span>
      : part.segment
  )];
}

function isSafeHref(href: string): boolean {
  const trimmed = href.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('#/')
  );
}

function renderPlainText(
  text: string,
  keyPrefix: string,
  entering: boolean,
  gisContext: GisBlockRenderContext | null,
  matchContext?: GisInlineMatchContext,
): ReactNode {
  if (entering) return enteringText(text);
  if (gisContext) return transformProseWithGisBlocks(text, keyPrefix, gisContext, undefined, matchContext);
  return text;
}

function renderInline(
  text: string,
  keyPrefix: string,
  entering = false,
  gisContext: GisBlockRenderContext | null = null,
  matchContext?: GisInlineMatchContext,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Match inline code, links, bold, italic
  const pattern = /(`[^`]+`|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(renderPlainText(text.slice(lastIndex, match.index), `${keyPrefix}_t_${idx}`, false, gisContext, matchContext));
    }
    const token = match[0];
    const key = `${keyPrefix}_i_${idx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key} className="agent-md-inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        const external = linkMatch[2].startsWith('http');
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target={external ? '_blank' : undefined}
            rel={external ? 'noreferrer noopener' : undefined}
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={key}>{renderInline(token.slice(2, -2), key, false, gisContext, matchContext)}</strong>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key}>{renderInline(token.slice(1, -1), key, false, gisContext, matchContext)}</em>);
    } else {
      nodes.push(token);
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    const rest = text.slice(lastIndex);
    nodes.push(renderPlainText(rest, `${keyPrefix}_tail`, entering, gisContext, matchContext));
  }
  return nodes;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard permission errors.
    }
  }

  return (
    <div className="agent-md-codeblock">
      <div className="agent-md-codehead">
        <span className="agent-md-codehead-meta">
          <span className="agent-md-codelang">{lang || 'text'}</span>
          <span className="agent-md-codehint">示例代码 · 未执行</span>
        </span>
        <button type="button" className="agent-md-copy-btn" onClick={() => void handleCopy()}>
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre className="agent-md-pre agent-scroll">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function noteClass(text = '') {
  // Only a standalone, explicitly labelled note gets the lighter treatment.
  const label = /^\*\*(检查|检查点|提示|读图提示|范围|适用范围|尚未导出|未完成|警告)\*\*[\s：:]+/.exec(text)?.[1];
  if (!label || text.includes('\n')) return '';
  return /^(尚未导出|未完成|警告)$/.test(label) ? ' agent-md-notice is-important' : ' agent-md-notice';
}

function blockGuardContext(block: ParsedBlock): string {
  const strip = (text: string) => text
    .replace(/`[^`]+`/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1');
  if (block.type === 'table') {
    const lines = [block.headers ?? [], ...(block.rows ?? [])];
    return lines.map((row) => row.map(strip).join('\t')).join('\n');
  }
  if (block.type === 'ul' || block.type === 'ol') return (block.items ?? []).map(strip).join('\n');
  if (block.type === 'heading' || block.type === 'blockquote' || block.type === 'paragraph') {
    return strip(block.text ?? '');
  }
  return '';
}

export function AgentMarkdown({
  content,
  streaming = false,
  citations,
  onProgress,
  streamSpeed,
  enableGisBlocks,
}: {
  onProgress?: () => void;
  content: string;
  streaming?: boolean;
  citations?: string[];
  streamSpeed?: number;
  enableGisBlocks?: boolean;
}) {
  const {text,busy} = useStreamText(content,streaming,streamSpeed);
  const { gisBlocks: prefGisBlocks } = useReplyPreferences();
  const blocksEnabled = enableGisBlocks ?? prefGisBlocks;
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const blocks = parseMarkdownBlocks(text);
  const wasBusy = useRef(false);
  useEffect(() => {
    if (!blocksEnabled) setActiveBlockId(null);
  }, [blocksEnabled]);
  useLayoutEffect(() => {
    if (busy || wasBusy.current) onProgress?.();
    wasBusy.current = busy;
  }, [text,busy,onProgress]);

  const sharedGisContext = blocksEnabled
    ? createGisBlockContext(activeBlockId, setActiveBlockId)
    : null;

  return (
    <div aria-busy={busy} className={`agent-md${busy ? ' is-streaming' : ''}`}>
      {blocks.map((block, index) => {
        const key = `b_${index}`;
        const entering = busy && index === blocks.length-1;
        const blockClosed = !streaming || index < blocks.length - 1;
        const gisContext = blockClosed && !entering ? sharedGisContext : null;
        const blockMatchContext = gisContext ? { contextText: blockGuardContext(block) } : undefined;
        if (gisContext) gisContext.blockCards = [];
        const flushCards = () =>
          gisContext && gisContext.blockCards.length > 0 ? (
            <Fragment>{gisContext.blockCards}</Fragment>
          ) : null;

        if (block.type === 'code') {
          return <CodeBlock key={key} lang={block.lang ?? ''} code={block.text ?? ''} />;
        }
        if (block.type === 'formula') {
          const latex = block.text ?? '';
          const ast = gisContext && isGisBlockEnabled('formula') ? parseMathAst(latex) : null;
          if (ast) {
            return <FormulaBlock key={key} latex={latex} ast={ast} />;
          }
          return (
            <p key={key} className="agent-md-p">
              {`$$${latex}$$`}
            </p>
          );
        }
        if (block.type === 'hr') {
          return <hr key={key} className="agent-md-hr" />;
        }
        if (block.type === 'heading') {
          const Tag = block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5';
          const contentNode = renderInline(block.text ?? '', key, false, gisContext, blockMatchContext);
          return (
            <Fragment key={key}>
              <Tag className={`agent-md-h agent-md-h${block.level}`}>{contentNode}</Tag>
              {flushCards()}
            </Fragment>
          );
        }
        if (block.type === 'blockquote') {
          const note = noteClass(block.text);
          const quoteNodes = (block.text ?? '').split('\n').map((line, li) => (
            <Fragment key={`${key}_q_${li}`}>
              {li > 0 && <br />}
              {renderInline(line, `${key}_q_${li}`, false, gisContext, blockMatchContext)}
            </Fragment>
          ));
          return (
            <Fragment key={key}>
              {note ? <p className={'agent-md-p'+note}>{quoteNodes}</p>
                : <blockquote className="agent-md-quote">{quoteNodes}</blockquote>}
              {flushCards()}
            </Fragment>
          );
        }
        if (block.type === 'ul') {
          const listNodes = (block.items ?? []).map((item, li) => (
            <li key={`${key}_ul_${li}`}>{renderInline(item, `${key}_ul_${li}`, entering && li===block.items!.length-1, gisContext, blockMatchContext)}</li>
          ));
          return (
            <Fragment key={key}>
              <ul className="agent-md-list">{listNodes}</ul>
              {flushCards()}
            </Fragment>
          );
        }
        if (block.type === 'ol') {
          const listNodes = (block.items ?? []).map((item, li) => (
            <li key={`${key}_ol_${li}`}>{renderInline(item, `${key}_ol_${li}`, entering && li===block.items!.length-1, gisContext, blockMatchContext)}</li>
          ));
          return (
            <Fragment key={key}>
              <ol className="agent-md-list">{listNodes}</ol>
              {flushCards()}
            </Fragment>
          );
        }
        if (block.type === 'table') {
          if (gisContext && isGisBlockEnabled('table')) {
            return (
              <Fragment key={key}>
                <DataTableBlock
                  headers={block.headers ?? []}
                  rows={block.rows ?? []}
                  keyPrefix={key}
                  renderCell={(cell, cellKey) => renderInline(cell, cellKey, false, gisContext, blockMatchContext)}
                />
                {flushCards()}
              </Fragment>
            );
          }
          return (
            <div key={key} className="agent-md-table-wrap agent-scroll">
              <table className="agent-md-table">
                <thead>
                  <tr>
                    {(block.headers ?? []).map((h, hi) => (
                      <th key={`${key}_th_${hi}`}>{renderInline(h, `${key}_th_${hi}`, false, gisContext, blockMatchContext)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(block.rows ?? []).map((row, ri) => (
                    <tr key={`${key}_tr_${ri}`}>
                      {row.map((cell, ci) => (
                        <td key={`${key}_td_${ri}_${ci}`}>{renderInline(cell, `${key}_td_${ri}_${ci}`, false, gisContext, blockMatchContext)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        const lines = (block.text ?? '').split('\n');
        const paraNodes = lines.map((line, li) => (
          <Fragment key={`${key}_p_${li}`}>
            {li > 0 && <br />}
            {renderInline(line, `${key}_p_${li}`, entering && li===lines.length-1, gisContext, blockMatchContext)}
          </Fragment>
        ));
        return (
          <Fragment key={key}>
            <p className={'agent-md-p'+noteClass(block.text)}>{paraNodes}</p>
            {flushCards()}
          </Fragment>
        );
      })}
      {citations && citations.length > 0 && (
        <div className="agent-md-citations">
          {citations.map((c) => (
            <span key={c} className="agent-md-citation-tag">
              {c}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
