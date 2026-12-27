import { useMemo, useState } from 'react';
import { groundVisualTerms, type KbGroundingResult } from '../../gis-primitives/kb-grounding';

interface KbGroundingBarProps {
  title: string;
  summary: string;
  explicitTerms?: readonly string[];
  extraText?: string;
  running?: boolean;
  onAskTutor?: (prompt: string) => void;
}

/**
 * Development-only fail-closed KB verification strip.
 * Renders `null` silently in production builds or when `AGIS_LOCAL_KB_DIR` is not configured.
 */
export function KbGroundingBar({
  title,
  summary,
  explicitTerms,
  extraText,
  running = false,
  onAskTutor,
}: KbGroundingBarProps) {
  const grounding: KbGroundingResult | null = useMemo(
    () =>
      groundVisualTerms({
        title,
        summary,
        explicitTerms,
        extraText,
      }),
    [title, summary, explicitTerms, extraText],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!grounding || grounding.terms.length === 0) return null;

  const activeTerm = grounding.terms.find((t) => t.id === selectedId) ?? null;

  return (
    <div className="gis-kb-bar" data-kb-grounded="true">
      <div className="gis-kb-row">
        <span className="gis-kb-label">本地 KB 核验术语：</span>
        {grounding.terms.map((t) => {
          const isActive = t.id === selectedId;
          return (
            <button
              key={t.id}
              type="button"
              className={`gis-kb-chip${isActive ? ' is-active' : ''}`}
              aria-expanded={isActive}
              onClick={() => setSelectedId(isActive ? null : t.id)}
              title={`${t.term} (${t.en}) · 点击查看已审核定义`}
            >
              {t.term}
            </button>
          );
        })}
      </div>

      {activeTerm && (
        <div className="gis-kb-def-box">
          <strong>
            {activeTerm.term}（{activeTerm.en}）
          </strong>
          ：{activeTerm.shortDef}
          <div className="gis-prim-note">
            来源：{activeTerm.sourceTitle} · {activeTerm.chapter}
            {activeTerm.section ? ` / ${activeTerm.section}` : ''}
          </div>
        </div>
      )}

      {grounding.pitfalls.length > 0 && (
        <p className="gis-kb-pitfall">
          <strong>易错提示（{grounding.pitfalls[0].term}）：</strong>
          {grounding.pitfalls[0].pitfall}
        </p>
      )}

      {grounding.relations.length > 0 && onAskTutor && (
        <div className="gis-kb-row">
          <span className="gis-kb-label">延伸追问：</span>
          {grounding.relations.map((rel) => (
            <button
              key={rel.id}
              type="button"
              className="gis-kb-chip is-rel"
              disabled={running}
              onClick={() => onAskTutor(rel.askPrompt)}
              title={rel.note ?? rel.askPrompt}
            >
              {rel.type === 'confusable' ? '对比易混' : '先修概念'}：{rel.targetTerm}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
