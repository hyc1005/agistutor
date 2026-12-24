import { useState } from 'react';
import { TactileTabs } from '../ui/TactileTabs';
import { setStudioHandoff, type StudioMapHandoffSpec } from '../agent/session-store';
import '../styles/studio-home-demos.css';

type DemoTab = 'ranking' | 'compare' | 'steps';

const RANKING_SAMPLE = [
  { id: 'usa', name: '美国', region: '北美洲', value: '21.4M', ratio: 1, swatch: '#253494' },
  { id: 'chn', name: '中国', region: '亚洲', value: '14.3M', ratio: 0.67, swatch: '#2c7fb8' },
  { id: 'deu', name: '德国', region: '欧洲', value: '3.86M', ratio: 0.18, swatch: '#41b6c4' },
] as const;

const COMPARE_PAIRS = {
  'usa-chn': {
    label: '美国 vs 中国',
    a: { name: '美国', gdp: '21.4M', gdpRatio: 1, pop: '328M', popRatio: 0.23 },
    b: { name: '中国', gdp: '14.3M', gdpRatio: 0.67, pop: '1.40B', popRatio: 1 },
    gdpDiff: '-33.1%',
    popDiff: '+325.8%',
  },
  'chn-deu': {
    label: '中国 vs 德国',
    a: { name: '中国', gdp: '14.3M', gdpRatio: 1, pop: '1.40B', popRatio: 1 },
    b: { name: '德国', gdp: '3.86M', gdpRatio: 0.27, pop: '83.1M', popRatio: 0.06 },
    gdpDiff: '-73.0%',
    popDiff: '-94.1%',
  },
} as const;

export function StudioHomeMicroDemos() {
  const [tab, setTab] = useState<DemoTab>('ranking');
  const [selectedCountry, setSelectedCountry] = useState<string>('usa');
  const [pairKey, setPairKey] = useState<keyof typeof COMPARE_PAIRS>('usa-chn');
  const [sqlOpen, setSqlOpen] = useState(true);

  const activeCountry = RANKING_SAMPLE.find((c) => c.id === selectedCountry) ?? RANKING_SAMPLE[0];
  const pair = COMPARE_PAIRS[pairKey];

  function launchInStudio(spec: StudioMapHandoffSpec) {
    setStudioHandoff({
      items: [],
      openPanel: 'rustgis',
      mapSpec: spec,
    });
    window.location.hash = '#/studio';
  }

  return (
    <section className="studio-demo-strip home-split" aria-label="AI 制图工作台交互微演示">
      <div className="split-intro">
        <h2>造 · AI 活地图工作台</h2>
        <p>本地 RustGIS 引擎直连，零延迟联动排行、双对象对比与出版自检。</p>
        <a href="#/studio">直接打开工作台 →</a>
      </div>

      <div className="studio-demo-stage">
        <div className="studio-demo-head">
          <TactileTabs<DemoTab>
            value={tab}
            onValueChange={setTab}
            layoutId="home-studio-demo-tabs"
            ariaLabel="工作台能力微演示"
            items={[
              { value: 'ranking', label: '分级设色与排行联动' },
              { value: 'compare', label: '双对象指标对比' },
              { value: 'steps', label: '透明步骤与出版自检' },
            ]}
          />
        </div>

        {tab === 'ranking' && (
          <div className="studio-demo-panel">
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
                </div>
                <div className="studio-demo-big-val">{activeCountry.value}</div>
                <p className="studio-demo-caption">点击排行条目直接调用本地引擎缩放高亮，零大模型延迟。</p>
                <button
                  type="button"
                  className="button primary studio-demo-cta"
                  onClick={() =>
                    launchInStudio({
                      title: '全球各国 GDP 5 级自然断点专题图',
                      sampleName: 'countries',
                      metricField: 'gdp_md',
                      classes: 5,
                      method: 'naturalBreaks',
                      ramp: 'YlGnBu',
                      activeWidget: 'ranking',
                    })
                  }
                >
                  在工作台真机体验 →
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'compare' && (
          <div className="studio-demo-panel">
            <div className="studio-demo-pair-bar">
              {(Object.keys(COMPARE_PAIRS) as Array<keyof typeof COMPARE_PAIRS>).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`button compact${pairKey === k ? ' is-active' : ''}`}
                  onClick={() => setPairKey(k)}
                >
                  {COMPARE_PAIRS[k].label}
                </button>
              ))}
            </div>
            <div className="studio-demo-compare-grid">
              <div className="studio-demo-metric-card">
                <div className="studio-demo-metric-top">
                  <strong>GDP（百万美元）</strong>
                  <span className="studio-demo-mono studio-demo-amber">B−A {pair.gdpDiff}</span>
                </div>
                <div className="studio-demo-dual">
                  <span className="studio-demo-tag-a">{pair.a.name}</span>
                  <span className="studio-demo-bar-track"><span className="studio-demo-bar-fill is-a" style={{ transform: `scaleX(${pair.a.gdpRatio})` }} /></span>
                  <span className="studio-demo-mono">{pair.a.gdp}</span>
                </div>
                <div className="studio-demo-dual">
                  <span className="studio-demo-tag-b">{pair.b.name}</span>
                  <span className="studio-demo-bar-track"><span className="studio-demo-bar-fill is-b" style={{ transform: `scaleX(${pair.b.gdpRatio})` }} /></span>
                  <span className="studio-demo-mono">{pair.b.gdp}</span>
                </div>
              </div>

              <div className="studio-demo-metric-card">
                <div className="studio-demo-metric-top">
                  <strong>估算人口</strong>
                  <span className="studio-demo-mono studio-demo-teal">B−A {pair.popDiff}</span>
                </div>
                <div className="studio-demo-dual">
                  <span className="studio-demo-tag-a">{pair.a.name}</span>
                  <span className="studio-demo-bar-track"><span className="studio-demo-bar-fill is-a" style={{ transform: `scaleX(${pair.a.popRatio})` }} /></span>
                  <span className="studio-demo-mono">{pair.a.pop}</span>
                </div>
                <div className="studio-demo-dual">
                  <span className="studio-demo-tag-b">{pair.b.name}</span>
                  <span className="studio-demo-bar-track"><span className="studio-demo-bar-fill is-b" style={{ transform: `scaleX(${pair.b.popRatio})` }} /></span>
                  <span className="studio-demo-mono">{pair.b.pop}</span>
                </div>
              </div>
            </div>
            <div className="studio-demo-foot">
              <p className="studio-demo-caption">非破坏性双要素选中定位，不覆盖当前专题设色。</p>
              <button
                type="button"
                className="button primary studio-demo-cta"
                onClick={() =>
                  launchInStudio({
                    title: '全球各国 GDP 与人口双对象对比',
                    sampleName: 'countries',
                    metricField: 'gdp_md',
                    classes: 5,
                    method: 'naturalBreaks',
                    ramp: 'YlGnBu',
                    activeWidget: 'compare',
                  })
                }
              >
                在工作台打开对比 →
              </button>
            </div>
          </div>
        )}

        {tab === 'steps' && (
          <div className="studio-demo-panel">
            <div className="studio-demo-steps-list">
              <div className="studio-demo-step-item">
                <span className="studio-demo-dot" />
                <span>01 · 按 gdp_md 分 5 级自然断点（Jenks）设色</span>
              </div>
              <button
                type="button"
                className="studio-demo-step-item is-clickable"
                aria-expanded={sqlOpen}
                onClick={() => setSqlOpen((v) => !v)}
              >
                <span className="studio-demo-dot" />
                <span>02 · 按属性条件过滤亚洲区域</span>
                <span className="studio-demo-sql-pill">SQL</span>
              </button>
              {sqlOpen && (
                <pre className="studio-demo-sql-box">continent = 'Asia'</pre>
              )}
              <div className="studio-demo-step-item">
                <span className="studio-demo-dot" />
                <span>03 · 出版自检通过（已清除残留高亮 · 防图例原始字段名泄漏）</span>
              </div>
            </div>
            <div className="studio-demo-foot">
              <p className="studio-demo-caption">每步空间推理可展开查 SQL 指令，并一键存为可复演自定义练习配方。</p>
              <button
                type="button"
                className="button primary studio-demo-cta"
                onClick={() =>
                  launchInStudio({
                    title: '亚洲各国 GDP 分级专题图',
                    sampleName: 'countries',
                    metricField: 'gdp_md',
                    classes: 5,
                    method: 'naturalBreaks',
                    ramp: 'YlGnBu',
                    where: "continent = 'Asia'",
                    activeWidget: 'ranking',
                  })
                }
              >
                在工作台复演该流程 →
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
