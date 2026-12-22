import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { requestAgentAssist, setAgentActiveMedia } from './agent-context';
import { assetUrl } from './base-url';
import { earthAge, GEO_ERA_CARDS as eras, timeGroups, type Era, type TimeSelection } from './earth-geologic-time';
import { loadImage, prefetch, prefetchGroup, preview, previewSrc } from './earth-image-loader';
import { ExhibitFrame } from './ui/ExhibitFrame';
import { pickText, useLocale } from './i18n';

type Selection = { active: TimeSelection; select: (id: string) => void };

function Painting({ active, full = false }: { active: Era; full?: boolean }) {
  const [shown, setShown] = useState<{ era: Era; src: string }>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    setFailed(false);
    const request = full ? loadImage(active.image) : preview(active);
    request.then(image => {
      if (cancelled) return;
      setShown({ era: active, src: image.src });
      if (!full) {
        const index = eras.indexOf(active);
        timer = window.setTimeout(() => {
          prefetch(eras[index - 1]);
          prefetch(eras[index + 1]);
        }, 250);
      }
    }, () => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [active, full, attempt]);

  if (failed) return (
    <button type="button" className="button compact" onClick={() => retry(n => n + 1)}>图片加载失败，重试</button>
  );
  return (
    <div className="earth-painting" aria-busy={shown?.era !== active}>
      {shown && <img className="earth-era-hero-img" src={shown.src}
        alt={shown.era.shortName + '古环境复原 · ' + shown.era.organism} />}
      {shown?.era !== active && <span>正在加载{active.shortName}复原图…</span>}
    </div>
  );
}

export function EarthTimeGallery({ active, select }: Selection) {
  const [locale] = useLocale();
  const dialogPanel = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLElement>(null);
  const enlargeBtn = useRef<HTMLButtonElement>(null);
  const focusEnlargeRef = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const overview = 'members' in active;
  const [notice, setNotice] = useState<'opened' | 'unavailable' | null>(null);

  const closeLightbox = () => {
    setExpanded(false);
    enlargeBtn.current?.focus();
  };

  const ensureHeroVisible = () => {
    if (hero.current && hero.current.getBoundingClientRect().top < 0) {
      hero.current.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  };

  useEffect(() => {
    if (overview) {
      prefetchGroup(active.members);
      return;
    }
    if (focusEnlargeRef.current) {
      focusEnlargeRef.current = false;
      enlargeBtn.current?.focus();
    }
  }, [active, overview]);
  useEffect(() => {
    setNotice(null);
    if (!expanded || overview) return;
    setAgentActiveMedia({
      id: 'geo-time-' + active.id, kind: 'plate', title: active.era,
      subtitle: active.organism, tag: active.span, src: assetUrl(active.image),
      caption: active.summary, zoomed: true,
      facts: [{ label: '古环境', value: active.environment }],
    });
    return () => setAgentActiveMedia(null);
  }, [active, expanded, overview]);
  const index = overview ? -1 : eras.indexOf(active);
  const older = eras[index + 1];
  const newer = eras[index - 1];
  const navigate = (target?: Era) => { if (target) select(target.id); };

  useEffect(() => {
    if (!expanded || overview) return;
    dialogPanel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('.compact-agent-drawer')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeLightbox();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        navigate(older);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        navigate(newer);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded, overview, older, newer]);
  const controls = (
    <div className="earth-era-nav">
      <button type="button" className="button compact" disabled={!older} onClick={() => navigate(older)}>← 更早</button>
      <span>{active.span}</span>
      <button type="button" className="button compact" disabled={!newer} onClick={() => navigate(newer)}>更晚 →</button>
    </div>
  );

  return (
    <ExhibitFrame code="05" title={pickText(locale, active.era, active.enEra)}
      meta="ICS v2024/12" variant="gallery" className="earth-time">
      <div className="earth-ics-split">
        <div className="earth-ics-column" role="group" aria-label="显生宙十二个纪与前寒武纪，下老上新">
          <div className="earth-ics-col-head" aria-hidden="true">
            <span>代</span><span>纪 ↑新↓老</span><span>底界 Ma</span>
          </div>
          <div className="earth-ics-grid">
            {timeGroups.filter(group => group.count > 1).map(group => (
              <button type="button" key={group.id} className={'earth-ics-era-bar is-' + group.id}
                aria-label={group.label + '总览'} aria-pressed={active.id === group.id}
                onPointerEnter={e => { if (e.pointerType === 'mouse') prefetchGroup(group.members); }}
                onFocus={() => prefetchGroup(group.members)}
                onClick={event => {
                  select(group.id);
                  if (event.detail) ensureHeroVisible();
                }}
                style={{ gridRow: group.startRow + ' / span ' + group.count }}>{group.label}</button>
            ))}
            {eras.map((era, i) => (
              <button key={era.id} type="button" className="earth-ics-row"
                style={{ backgroundColor: era.icsColor, gridRow: i + 1,
                  gridColumn: era.group === 'precambrian' ? '1 / -1' : '2',
                  color: era.id === 'triassic' ? '#fff' : '#090d12' }}
                aria-label={era.era + '，底界 ' + era.baseMa + ' Ma'}
                aria-pressed={active === era} data-in-group={overview && active.group === era.group}
                onPointerEnter={e => { if (e.pointerType === 'mouse') prefetch(era); }}
                onFocus={() => prefetch(era)}
                onClick={event => {
                  select(era.id);
                  if (event.detail) ensureHeroVisible();
                }}>
                <strong>{era.shortName}</strong><span>{era.baseMa}</span>
              </button>
            ))}
          </div>
        </div>
        <figure className="earth-era-hero" ref={hero}>
          {overview ? (
            <div className="earth-era-overview" aria-label={active.era + '各纪'}>
              {active.members.map(period => (
                <button type="button" key={period.id}
                  onClick={event => {
                    if (event.detail === 0) focusEnlargeRef.current = true;
                    select(period.id);
                  }}
                  onFocus={() => prefetch(period)} onPointerEnter={() => prefetch(period)}>
                  <img src={assetUrl(previewSrc(period, 768))}
                    alt={period.organism}
                    onError={event => {
                      if (event.currentTarget.getAttribute('src') !== assetUrl(period.image))
                        event.currentTarget.src = assetUrl(period.image);
                    }} />
                  <strong>{period.shortName}</strong>
                </button>
              ))}
            </div>
          ) : <>
          <div className="earth-painting-frame">
            <Painting active={active} />
            <button ref={enlargeBtn} className="earth-enlarge" type="button" aria-label={'放大查看' + active.shortName + '古环境'}
              onClick={() => setExpanded(true)} />
          </div>
          <figcaption className="earth-era-hero-caption" aria-live="polite">
            <strong>{pickText(locale, active.organism, active.organismEn)}</strong>
            <span>{pickText(locale, active.environment, active.enEnvironment)}</span>
          </figcaption>
          {controls}
          {active.group !== 'precambrian' && (
            <button type="button" className="earth-up" onClick={() => select(active.group)}>
              ↑ 返回{timeGroups.find(item => item.id === active.group)?.label}总览
            </button>
          )}
          </>}
        </figure>
      </div>
      {expanded && !overview && typeof document !== 'undefined' && createPortal(
        <div
          className="earth-time-dialog-backdrop"
          onClick={closeLightbox}
        >
          <div
            className="earth-time-dialog"
            ref={dialogPanel}
            role="dialog"
            aria-modal="true"
            aria-label="古环境高清复原图"
            tabIndex={-1}
            onClick={event => event.stopPropagation()}
          >
            <header><strong>{active.shortName} · {active.organism}</strong>
              <button className="button compact earth-ask" type="button" onClick={() => {
                const suppress = (e: Event) => {
                  if (!window.__AGIS_AGENT_MOUNTED__) e.preventDefault();
                };
                window.addEventListener('agis:agent-assist', suppress, { once: true });
                requestAgentAssist({ intent: 'inspect-media', prompt: '请讲解这张古环境复原图中的生物与环境。' });
                window.removeEventListener('agis:agent-assist', suppress);
                setNotice(window.__AGIS_AGENT_MOUNTED__ ? 'opened' : 'unavailable');
              }}>问助教</button>
              <button className="button compact" type="button" onClick={closeLightbox}>关闭</button>
            </header>
            {notice && <p role="status">{notice === 'opened'
              ? <>{active.shortName} · 已打开助教面板，可在面板中查看回复或配置模型。</>
              : <>暂时无法向助教提问。你正在查看{active.shortName}。</>}</p>}
            <Painting active={active} full />
            {controls}
            <p className="earth-time-dialog-note">图中生物的大小不按实际比例绘制。</p>
          </div>
        </div>,
        document.body,
      )}
    </ExhibitFrame>
  );
}

export function EarthTimeScale({ active, select }: Selection) {
  const midpoint = (Number(active.baseMa) + active.topMa) / 2;
  return (
    <div className="earth-era-scale">
      <div className="earth-era-scale-head"><strong>地球历史</strong><span>Ma 表示百万年前</span></div>
      <div className="earth-era-scale-bar" aria-hidden="true">
        {timeGroups.map(group => <i key={group.id}
          style={{ width: group.percent + '%', backgroundColor: group.color }} />)}
        {'members' in active || active.id === 'precambrian'
          ? <em style={{ left: (1 - Number(active.baseMa) / earthAge) * 100 + '%',
              width: (Number(active.baseMa) - active.topMa) / earthAge * 100 + '%' }} />
          : <b style={{ left: (1 - midpoint / earthAge) * 100 + '%' }} />}
      </div>
      <div className="earth-era-scale-ticks"><span>{earthAge} Ma</span><span>现在</span></div>
      <div className="earth-era-jumps" title="前寒武纪为冥古·太古·元古宙统称，其余为显生宙三代">
        {timeGroups.map(group => (
          <button type="button" key={group.id} aria-pressed={active.id === group.id}
            title={group.id === 'precambrian' ? '跨宙统称（冥古·太古·元古宙）' : undefined}
            onPointerEnter={e => { if (e.pointerType === 'mouse') prefetchGroup(group.members); }}
            onFocus={() => prefetchGroup(group.members)}
            onClick={event => {
              select(group.id);
              if (event.detail) {
                const exhibit = document.querySelector('.earth-time');
                if (exhibit && exhibit.getBoundingClientRect().top < 0) {
                  exhibit.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
                }
              }
            }}>
            {group.label}<span>{group.percent.toFixed(1)}%</span>
          </button>
        ))}
      </div>
    </div>
  );
}
