import { useState } from 'react';
import { pickText, useLocale } from './i18n';

type AnatomyStep = {
  id: string;
  num: string;
  title: string;
  titleEn: string;
  subtitle: string;
  subtitleEn: string;
  whatYouDo: string;
  whatYouDoEn: string;
  earthExample: string;
  earthExampleEn: string;
  visualKind: 'data' | 'scene' | 'stage' | 'share';
};

const STEPS: readonly AnatomyStep[] = [
  {
    id: 'data',
    num: '01',
    title: '放进地理数据',
    titleEn: 'Add GeoJSON Data',
    subtitle: '点 · 线 · 面三类图层',
    subtitleEn: 'Points · Lines · Polygons',
    whatYouDo: '无需写代码，直接拖入或上传标准 WGS84 GeoJSON 文件，给每个图层起好中文名并调整叠放顺序。',
    whatYouDoEn: 'Upload standard WGS84 GeoJSON files without coding, name each layer, and order how they stack.',
    earthExample: '地概样板放入 3 层：典型构造活动区（面）+ 全球板块边界（线）+ 强震与深源震例（点）。',
    earthExampleEn: 'Earth showcase uses 3 layers: Tectonic Zones (polygons), Plate Boundaries (lines), and Earthquakes (points).',
    visualKind: 'data',
  },
  {
    id: 'scene',
    num: '02',
    title: '编排概念讲解',
    titleEn: 'Arrange Guided Scenes',
    subtitle: '镜头 · 高亮 · 文案 · 属性表',
    subtitleEn: 'Camera · Focus · Copy · Table',
    whatYouDo: '像做幻灯片一样添加讲解步骤：每步填标题/正文/问题，再点选地图视野、高亮对象和底部联动属性表，右侧即时可见最终效果。',
    whatYouDoEn: 'Add slide-like teaching steps with title, body, question, saved camera bounds, highlighted features, and synced attribute table.',
    earthExample: '地概样板共 4 步：从全球格局切到西太平洋深源震，再对比大西洋中脊浅源震与喜马拉雅斜线填充碰撞带。',
    earthExampleEn: '4 scenes move from global overview to West Pacific deep quakes, Mid-Atlantic shallow quakes, and hatched Himalaya collision.',
    visualKind: 'scene',
  },
  {
    id: 'stage',
    num: '03',
    title: '设计实操关卡',
    titleEn: 'Design Lab Stages',
    subtitle: 'RustGIS 图层 · SQL 自动核对',
    subtitleEn: 'RustGIS Layers · SQL Check',
    whatYouDo: '配置学生进入 RustGIS 工作台时的初始图层与提示；勾选「检查属性查询结果」后，只要选好预期对象，系统就能自动判题。',
    whatYouDoEn: 'Configure initial layers and hints in RustGIS; enable attribute query checking to verify student selections automatically.',
    earthExample: '地概样板设 2 关：第 1 关手动打开地震点图层对照边界；第 2 关输入 depth_km >= 300 筛出全部 6 个深源震例。',
    earthExampleEn: '2 stages: toggle earthquake layer visibility, then run depth_km >= 300 to select all 6 deep-focus earthquakes.',
    visualKind: 'stage',
  },
  {
    id: 'share',
    num: '04',
    title: '保存与打包分享',
    titleEn: 'Save & Share Package',
    subtitle: '本地运行 · 导出 .json',
    subtitleEn: 'Local Run · Export .json',
    whatYouDo: '点「检查与保存」即可在本机立即上课；点击「导出课程包」会生成单个 .json 文件，发给学生或同事导入就能还原整门课。',
    whatYouDoEn: 'Save to teach immediately in this browser, or export a single portable .json package for students and colleagues to import.',
    earthExample: '地概样板整包仅约 18 KB，完全离线可用；你可以直接点击「复制并改写」，把文字和图层换成自己的课程。',
    earthExampleEn: 'The full Earth showcase package is compact and works offline—duplicate and adapt it into your own lesson.',
    visualKind: 'share',
  },
];

function AnatomyDiagram({ kind }: { kind: AnatomyStep['visualKind'] }) {
  if (kind === 'data') {
    return (
      <svg className="anatomy-svg" viewBox="0 0 360 150" role="img" aria-label="点线面三类图层叠放示意">
        <rect x="16" y="88" width="150" height="44" rx="8" className="ana-poly" />
        <text x="91" y="114" textAnchor="middle" className="ana-label">底层 · 面（构造活动区）</text>
        <rect x="46" y="52" width="150" height="44" rx="8" className="ana-line-card" />
        <path d="M62 78 C88 64, 124 88, 178 66" className="ana-line-stroke" fill="none" />
        <text x="121" y="80" textAnchor="middle" className="ana-label">中层 · 线（板块边界）</text>
        <rect x="76" y="16" width="150" height="44" rx="8" className="ana-point-card" />
        <circle cx="104" cy="38" r="5" className="ana-dot" />
        <circle cx="132" cy="30" r="4" className="ana-dot" />
        <circle cx="164" cy="42" r="5.5" className="ana-dot" />
        <text x="151" y="50" textAnchor="middle" className="ana-label">顶层 · 点（强震震例）</text>
        <path d="M242 75 L264 75" className="ana-arrow" />
        <polygon points="264,70 274,75 264,80" className="ana-arrow-head" />
        <rect x="280" y="24" width="66" height="102" rx="8" className="ana-panel" />
        <rect x="290" y="42" width="46" height="62" rx="5" className="ana-poly" />
        <path d="M292 86 C306 68, 320 76, 334 52" className="ana-line-stroke" fill="none" />
        <circle cx="305" cy="74" r="3.5" className="ana-dot" />
        <circle cx="322" cy="60" r="4" className="ana-dot" />
        <text x="313" y="118" textAnchor="middle" className="ana-mini">叠加地图</text>
      </svg>
    );
  }
  if (kind === 'scene') {
    return (
      <svg className="anatomy-svg" viewBox="0 0 360 150" role="img" aria-label="讲解步骤与右侧地图属性表联动示意">
        <rect x="14" y="14" width="128" height="122" rx="8" className="ana-panel" />
        <rect x="24" y="24" width="62" height="12" rx="4" className="ana-pill" />
        <rect x="24" y="44" width="104" height="10" rx="3" className="ana-bar-strong" />
        <rect x="24" y="62" width="96" height="7" rx="3" className="ana-bar" />
        <rect x="24" y="74" width="84" height="7" rx="3" className="ana-bar" />
        <rect x="24" y="92" width="108" height="18" rx="4" className="ana-highlight-box" />
        <text x="78" y="104" textAnchor="middle" className="ana-mini">问题与观察提示</text>
        <text x="78" y="128" textAnchor="middle" className="ana-mini">左侧 · 表单填写</text>
        <path d="M148 75 L168 75" className="ana-arrow" />
        <polygon points="168,70 178,75 168,80" className="ana-arrow-head" />
        <rect x="184" y="14" width="162" height="122" rx="8" className="ana-panel" />
        <rect x="194" y="24" width="142" height="62" rx="6" className="ana-poly" />
        <path d="M204 74 C232 48, 272 64, 322 36" className="ana-line-stroke" fill="none" />
        <circle cx="242" cy="54" r="6" className="ana-focus-ring" />
        <circle cx="242" cy="54" r="3.5" className="ana-dot" />
        <rect x="252" y="34" width="58" height="16" rx="4" className="ana-tag-bg" />
        <text x="281" y="45" textAnchor="middle" className="ana-mini">高亮+标注</text>
        <rect x="194" y="92" width="142" height="34" rx="5" className="ana-table-box" />
        <text x="265" y="113" textAnchor="middle" className="ana-mini">底部联动属性表（点行定位）</text>
      </svg>
    );
  }
  if (kind === 'stage') {
    return (
      <svg className="anatomy-svg" viewBox="0 0 360 150" role="img" aria-label="RustGIS 实操关卡与 SQL 自动核对示意">
        <rect x="14" y="18" width="146" height="114" rx="8" className="ana-panel" />
        <text x="87" y="40" textAnchor="middle" className="ana-label">任务卡 + SQL 条件</text>
        <rect x="26" y="52" width="122" height="26" rx="5" className="ana-code-box" />
        <text x="87" y="69" textAnchor="middle" className="ana-code">depth_km &gt;= 300</text>
        <rect x="26" y="88" width="122" height="28" rx="5" className="ana-highlight-box" />
        <text x="87" y="106" textAnchor="middle" className="ana-mini">预期选中：6 个深源震</text>
        <path d="M166 75 L186 75" className="ana-arrow" />
        <polygon points="186,70 196,75 186,80" className="ana-arrow-head" />
        <rect x="202" y="18" width="144" height="114" rx="8" className="ana-panel" />
        <text x="274" y="40" textAnchor="middle" className="ana-label">RustGIS 自动判题</text>
        <circle cx="242" cy="74" r="6" className="ana-focus-ring" />
        <circle cx="242" cy="74" r="3.5" className="ana-dot" />
        <circle cx="276" cy="64" r="6" className="ana-focus-ring" />
        <circle cx="276" cy="64" r="3.5" className="ana-dot" />
        <circle cx="308" cy="80" r="6" className="ana-focus-ring" />
        <circle cx="308" cy="80" r="3.5" className="ana-dot" />
        <rect x="220" y="96" width="108" height="22" rx="11" className="ana-ok-pill" />
        <text x="274" y="111" textAnchor="middle" className="ana-ok-text">✓ 6/6 对象核对通过</text>
      </svg>
    );
  }
  return (
    <svg className="anatomy-svg" viewBox="0 0 360 150" role="img" aria-label="保存与导出单文件课程包示意">
      <rect x="20" y="28" width="106" height="94" rx="8" className="ana-panel" />
      <text x="73" y="64" textAnchor="middle" className="ana-label">你的自定义课</text>
      <text x="73" y="84" textAnchor="middle" className="ana-mini">数据 + 讲解 + 关卡</text>
      <text x="73" y="102" textAnchor="middle" className="ana-mini">保存在本机浏览器</text>
      <path d="M132 75 L154 75" className="ana-arrow" />
      <polygon points="154,70 164,75 154,80" className="ana-arrow-head" />
      <rect x="170" y="40" width="76" height="70" rx="8" className="ana-highlight-box" />
      <text x="208" y="72" textAnchor="middle" className="ana-label">.json</text>
      <text x="208" y="92" textAnchor="middle" className="ana-mini">单文件课程包</text>
      <path d="M252 75 L274 75" className="ana-arrow" />
      <polygon points="274,70 284,75 274,80" className="ana-arrow-head" />
      <rect x="290" y="28" width="56" height="94" rx="8" className="ana-ok-pill" />
      <text x="318" y="68" textAnchor="middle" className="ana-ok-text">学生</text>
      <text x="318" y="88" textAnchor="middle" className="ana-ok-text">导入</text>
    </svg>
  );
}

/**
 * 面向零代码用户的可视化课程结构解剖图：
 * 用 4 步交互流程图 + SVG 示意图讲清「图层 → 讲解 → 实操 → 课程包」的映射关系。
 */
export function CustomCourseAnatomy({ onCopyEarth }: { onCopyEarth: () => void }) {
  const [locale] = useLocale();
  const [activeId, setActiveId] = useState<string>(STEPS[0].id);
  const current = STEPS.find((item) => item.id === activeId) ?? STEPS[0];

  return (
    <details className="anatomy-panel" open>
      <summary className="anatomy-summary">
        <span>{pickText(locale, '3 分钟看懂：一门自定义课程是怎么搭出来的？', '3-Minute Visual Guide: How a Custom Course Fits Together')}</span>
        <span className="status-chip">{pickText(locale, '零代码图解', 'No-Code Diagram')}</span>
      </summary>
      <div className="anatomy-body">
        <div className="anatomy-steps" role="tablist" aria-label={pickText(locale, '建课四步解剖', 'Course authoring stages')}>
          {STEPS.map((item) => {
            const selected = item.id === current.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={selected ? 'anatomy-step is-active' : 'anatomy-step'}
                onClick={() => setActiveId(item.id)}
              >
                <span className="anatomy-step-num">{item.num}</span>
                <strong>{pickText(locale, item.title, item.titleEn)}</strong>
                <span className="anatomy-step-sub">{pickText(locale, item.subtitle, item.subtitleEn)}</span>
              </button>
            );
          })}
        </div>

        <div className="anatomy-detail" role="tabpanel">
          <div className="anatomy-visual">
            <AnatomyDiagram kind={current.visualKind} />
          </div>
          <div className="anatomy-copy">
            <p className="anatomy-kicker">
              {pickText(locale, `第 ${current.num} 步 · ${current.title}`, `Step ${current.num} · ${current.titleEn}`)}
            </p>
            <p>{pickText(locale, current.whatYouDo, current.whatYouDoEn)}</p>
            <p className="anatomy-example">
              <strong>{pickText(locale, '地概样板对照：', 'Earth Science Example: ')}</strong>
              {pickText(locale, current.earthExample, current.earthExampleEn)}
            </p>
            <div className="anatomy-actions">
              <button type="button" className="button compact primary" onClick={onCopyEarth}>
                {pickText(locale, '直接拿地概样板练手（进入编辑器）', 'Open Earth Showcase in Editor')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </details>
  );
}
