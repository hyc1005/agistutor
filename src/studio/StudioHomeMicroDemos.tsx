import { useState } from 'react';
import { TactileTabs } from '../ui/TactileTabs';
import { setStudioHandoff, type StudioMapHandoffSpec } from '../agent/session-store';
import '../styles/studio-home-demos.css';

type DemoTab = 'ranking' | 'raster' | 'steps';

const RANKING_SAMPLE = [
  { id: 'usa', name: '美国', region: '北美洲', value: '21.4M', ratio: 1, swatch: '#253494' },
  { id: 'chn', name: '中国', region: '亚洲', value: '14.3M', ratio: 0.67, swatch: '#2c7fb8' },
  { id: 'deu', name: '德国', region: '欧洲', value: '3.86M', ratio: 0.18, swatch: '#41b6c4' },
] as const;

const RASTER_PRESETS = {
  relief: {
    label: 'DEM 地形晕渲',
    command: 'raster.reliefPreset { preset: "swiss", zFactor: 1.8 }',
    metric: '42 m – 2,303 m',
    desc: '浏览器内直读 GeoTIFF DEM，自动合成高程设色与山体阴影。',
    ramp: ['#2b6a4e', '#76a865', '#d9d08c', '#c88c55', '#8c5a3c', '#f4f6f8'],
  },
  ndvi: {
    label: 'NDVI 植被指数',
    command: 'raster.index { index: "ndvi", nirBand: 5, redBand: 4 }',
    metric: '-0.28 – +0.84',
    desc: '内置 Imagery 扩展直算多光谱植被指数（NDVI / NDWI / NBR）。',
    ramp: ['#8c510a', '#d8b365', '#f6e8c3', '#c7eae5', '#5ab4ac', '#01665e'],
  },
  los: {
    label: '通视与视域',
    command: 'analysis.lineOfSight { observerHeight: 1.8, targetHeight: 10 }',
    metric: '100 pts → 8 关键点',
    desc: '基于 DEM 计算通视遮挡与视域范围，自动压缩剖面供助教解读。',
    ramp: ['#0f766e', '#14b8a6', '#94a3b8', '#e2a357', '#c2410c'],
  },
} as const;

export function StudioHomeMicroDemos() {
  const [tab, setTab] = useState<DemoTab>('ranking');
  const [selectedCountry, setSelectedCountry] = useState<string>('usa');
  const [rasterKey, setRasterKey] = useState<keyof typeof RASTER_PRESETS>('relief');
  const [sqlOpen, setSqlOpen] = useState(false);

  const activeCountry = RANKING_SAMPLE.find((c) => c.id === selectedCountry) ?? RANKING_SAMPLE[0];
  const activeRaster = RASTER_PRESETS[rasterKey];

  function launchInStudio(spec?: StudioMapHandoffSpec) {
    if (spec) {
      setStudioHandoff({
        items: [],
        openPanel: 'rustgis',
        mapSpec: spec,
      });
    }
    window.location.hash = '#/studio';
  }

  return (
    <section className="studio-demo-strip home-section" aria-label="RustGIS 同源引擎与 AI 辅助制图">
      <header className="home-section-head">
        <div className="home-section-copy">
          <span className="editorial-eyebrow">03 / RUSTGIS STUDIO</span>
          <h2>同源 WASM 引擎与 AI 辅助制图</h2>
          <p className="home-section-lead">
            在浏览器内直接运行矢量、栅格与地形分析，零延迟联动排行与遥感。
          </p>
        </div>
        <div className="home-section-aside">
          <a className="home-section-link" href="#/studio">打开制图工作台 →</a>
        </div>
      </header>

      <div className="studio-demo-stage">
        <div className="studio-demo-head">
          <TactileTabs<DemoTab>
            value={tab}
            onValueChange={setTab}
            layoutId="home-studio-demo-tabs"
            ariaLabel="工作台能力微演示"
            items={[
              { value: 'ranking', label: '分级设色与排行' },
              { value: 'raster', label: '地形晕渲与 NDVI' },
              { value: 'steps', label: '步骤审计与自检' },
            ]}
          />
          <button
            type="button"
            className="button compact primary"
            onClick={() =>
              tab === 'raster'
                ? launchInStudio()
                : launchInStudio({
                    title: '全球各国 GDP 5 级自然断点专题图',
                    sampleName: 'countries',
                    metricField: 'gdp_md',
                    classes: 5,
                    method: 'naturalBreaks',
                    ramp: 'YlGnBu',
                  })
            }
          >
            {tab === 'raster' ? '上传 GeoTIFF 体验 →' : '在工作台真机打开 →'}
          </button>
        </div>

        {tab === 'ranking' && (
          <div className="studio-demo-grid">
            <div className="studio-demo-list" role="listbox" aria-label="排行示例">
              {RANKING_SAMPLE.map((item, idx) => {
                const active = item.id === activeCountry.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`studio-demo-row${active ? ' is-active' : ''}`}
                    onClick={() => setSelectedCountry(item.id)}
                  >
                    <span className="studio-demo-rank">0{idx + 1}</span>
                    <span className="studio-demo-row-main">
                      <span className="studio-demo-row-top">
                        <strong>{item.name}</strong>
                        <span className="studio-demo-mono">{item.value}</span>
                      </span>
                      <span className="studio-demo-bar-track" aria-hidden="true">
                        <span
                          className="studio-demo-bar-fill"
                          style={{ transform: `scaleX(${item.ratio})`, backgroundColor: item.swatch }}
                        />
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="studio-demo-readout">
              <div className="studio-demo-readout-head">
                <span className="studio-demo-swatch" style={{ backgroundColor: activeCountry.swatch }} />
                <strong>{activeCountry.name}</strong>
                <span className="studio-demo-muted">{activeCountry.region}</span>
                <span className="studio-demo-mono studio-demo-readout-val">{activeCountry.value}</span>
              </div>
              <p className="studio-demo-caption">
                点击排行条目即直接调用本地 RustGIS 引擎缩放高亮，零大模型往返延迟。
              </p>
            </div>
          </div>
        )}

        {tab === 'raster' && (
          <div className="studio-demo-raster-card">
            <div className="studio-demo-raster-top">
              <div className="studio-demo-pair-bar" role="group" aria-label="栅格与地形预设">
                {(Object.keys(RASTER_PRESETS) as Array<keyof typeof RASTER_PRESETS>).map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={`button compact${rasterKey === key ? ' primary' : ''}`}
                    onClick={() => setRasterKey(key)}
                  >
                    {RASTER_PRESETS[key].label}
                  </button>
                ))}
              </div>
              <span className="studio-demo-mono studio-demo-muted">{activeRaster.metric}</span>
            </div>

            <div
              className="studio-demo-ramp-bar"
              aria-label="色带预览"
              style={{ background: `linear-gradient(90deg, ${activeRaster.ramp.join(', ')})` }}
            />

            <div className="studio-demo-raster-foot">
              <p className="studio-demo-caption">{activeRaster.desc}</p>
              <code className="studio-demo-cmd">{activeRaster.command}</code>
            </div>
          </div>
        )}

        {tab === 'steps' && (
          <div className="studio-demo-steps-list">
            <div className="studio-demo-step-item">
              <span className="studio-demo-dot" />
              <span>1. 载入图层并执行 Jenks 5 级自然断点分层设色</span>
            </div>
            <button
              type="button"
              className="studio-demo-step-item is-clickable"
              aria-expanded={sqlOpen}
              onClick={() => setSqlOpen((v) => !v)}
            >
              <span className="studio-demo-dot" />
              <span>2. 按属性条件筛选并高亮目标要素</span>
              <span className="studio-demo-sql-pill">{sqlOpen ? '收起 SQL' : '查看 SQL'}</span>
            </button>
            {sqlOpen && (
              <pre className="studio-demo-sql-box">
                <code>{`WHERE "name" IN ('United States of America', 'China')`}</code>
              </pre>
            )}
            <div className="studio-demo-step-item">
              <span className="studio-demo-dot" />
              <span>3. 出版后视觉自检：自动清理残留高亮并校验图例遮挡</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
