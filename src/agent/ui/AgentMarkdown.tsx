import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {useStreamText} from './useStreamText';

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

function renderInline(text: string, keyPrefix: string, entering=false): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Match inline code, links, bold, italic
  const pattern = /(`[^`]+`|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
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
      nodes.push(<strong key={key}>{renderInline(token.slice(2, -2), key)}</strong>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key}>{renderInline(token.slice(1, -1), key)}</em>);
    } else {
      nodes.push(token);
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    const rest = text.slice(lastIndex);
    nodes.push(entering ? enteringText(rest) : rest);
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
        <span className="agent-md-codelang">{lang || 'text'}</span>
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

interface ParsedBlock {
  type: 'code' | 'heading' | 'hr' | 'blockquote' | 'ul' | 'ol' | 'table' | 'paragraph';
  lang?: string;
  level?: number;
  text?: string;
  items?: string[];
  headers?: string[];
  rows?: string[][];
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  return /^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(line.trim());
}

function parseMarkdownBlocks(source: string): ParsedBlock[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: ParsedBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block (also tolerates unclosed fence during streaming)
    const fenceMatch = /^```([\w.+-]*)\s*$/.exec(line.trim());
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && /^```\s*$/.test(lines[i].trim())) {
        i += 1;
      }
      blocks.push({ type: 'code', lang, text: codeLines.join('\n') });
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line.trim());
    if (headingMatch) {
      blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2].trim() });
      i += 1;
      continue;
    }

    // Table
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(line.trim())) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', text: quoteLines.join('\n') });
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(line.trim())) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line.trim())) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```[\w.+-]*\s*$/.test(lines[i].trim()) &&
      !(lines[i].includes('|') && i+1<lines.length && isTableSeparator(lines[i+1])) &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^>\s?/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join('\n') });
  }

  return blocks;
}

export function AgentMarkdown({
  content,
  streaming = false,
  citations,
  onProgress,
  streamSpeed,
}: {
  onProgress?: () => void;
  content: string;
  streaming?: boolean;
  citations?: string[];
  streamSpeed?: number;
}) {
  const {text,busy} = useStreamText(content,streaming,streamSpeed);
  const blocks = parseMarkdownBlocks(text);
  const wasBusy = useRef(false);
  useLayoutEffect(() => {
    if (busy || wasBusy.current) onProgress?.();
    wasBusy.current = busy;
  }, [text,busy,onProgress]);

  return (
    <div aria-busy={busy} className={`agent-md${busy ? ' is-streaming' : ''}`}>
      {blocks.map((block, index) => {
        const key = `b_${index}`;
        const entering = busy && index === blocks.length-1;
        if (block.type === 'code') {
          return <CodeBlock key={key} lang={block.lang ?? ''} code={block.text ?? ''} />;
        }
        if (block.type === 'hr') {
          return <hr key={key} className="agent-md-hr" />;
        }
        if (block.type === 'heading') {
          const Tag = block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5';
          return (
            <Tag key={key} className={`agent-md-h agent-md-h${block.level}`}>
              {renderInline(block.text ?? '', key)}
            </Tag>
          );
        }
        if (block.type === 'blockquote') {
          return (
            <blockquote key={key} className="agent-md-quote">
              {(block.text ?? '').split('\n').map((line, li) => (
                <Fragment key={`${key}_q_${li}`}>
                  {li > 0 && <br />}
                  {renderInline(line, `${key}_q_${li}`)}
                </Fragment>
              ))}
            </blockquote>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={key} className="agent-md-list">
              {(block.items ?? []).map((item, li) => (
                <li key={`${key}_ul_${li}`}>{renderInline(item, `${key}_ul_${li}`, entering && li===block.items!.length-1)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={key} className="agent-md-list">
              {(block.items ?? []).map((item, li) => (
                <li key={`${key}_ol_${li}`}>{renderInline(item, `${key}_ol_${li}`, entering && li===block.items!.length-1)}</li>
              ))}
            </ol>
          );
        }
        if (block.type === 'table') {
          return (
            <div key={key} className="agent-md-table-wrap agent-scroll">
              <table className="agent-md-table">
                <thead>
                  <tr>
                    {(block.headers ?? []).map((h, hi) => (
                      <th key={`${key}_th_${hi}`}>{renderInline(h, `${key}_th_${hi}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(block.rows ?? []).map((row, ri) => (
                    <tr key={`${key}_tr_${ri}`}>
                      {row.map((cell, ci) => (
                        <td key={`${key}_td_${ri}_${ci}`}>{renderInline(cell, `${key}_td_${ri}_${ci}`)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        const lines = (block.text ?? '').split('\n');
        return (
          <p key={key} className="agent-md-p">
            {lines.map((line, li) => (
              <Fragment key={`${key}_p_${li}`}>
                {li > 0 && <br />}
                {renderInline(line, `${key}_p_${li}`, entering && li===lines.length-1)}
              </Fragment>
            ))}
          </p>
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
