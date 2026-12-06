import { useState } from 'react';
import { StageShell } from './ui/StageShell';
import { TactileTabs } from './ui/TactileTabs';
import { recordCourseInteraction } from './progress-store';
import './styles/stage-3s.css';

type ScenarioId = 'flood' | 'fire' | 'farmland';

type PipelineStep = {
  tech: 'GNSS' | 'RS' | 'GIS';
  role: string;
  input: string;
  output: string;
  detail: string;
};

type Scenario = {
  id: ScenarioId;
  label: string;
  summary: string;
  steps: readonly [PipelineStep, PipelineStep, PipelineStep];
};

const SCENARIOS: readonly Scenario[] = [
  {
    id: 'flood',
    label: '城市内涝应急',
    summary: '暴雨来袭时，三者接力完成「现场定位 → 淹没范围提取 → 排水与救援路线调度」。',
    steps: [
      {
        tech: 'GNSS',
        role: '外业积水点精确定位',
        input: '巡检车 RTK / 手机双频定位',
        output: '带坐标与积水深度的点要素（EPSG:4326）',
        detail: '巡检员在桥洞、路口现场回报积水深度与高精度坐标，作为遥感校验与模型边界条件。',
      },
      {
        tech: 'RS',
        role: '雷达穿透云层提取水体',
        input: 'Sentinel-1 SAR 微波遥感影像',
        output: '全城淹没水体掩膜栅格',
        detail: '暴雨天云层厚，光学卫星看不清地面；合成孔径雷达（SAR）穿透云雨，快速圈出积水范围。',
      },
      {
        tech: 'GIS',
        role: '叠加 DEM 与路网规划救援',
        input: '淹没掩膜 + DEM + 道路/医院图层',
        output: '受淹小区清单与绕行救援最短路',
        detail: '把水体范围与低洼地形、路网叠加，自动封堵受淹路段，为排涝车和救护车算出可通行路径。',
      },
    ],
  },
  {
    id: 'fire',
    label: '森林火情监测',
    summary: '林区面积大、交通不便，先由卫星发现热点，再由 GIS 预判火线蔓延，最后由 GNSS 引导扑救。',
    steps: [
      {
        tech: 'RS',
        role: '热红外波段识别火点',
        input: '气象/极轨卫星中红外与热红外影像',
        output: '疑似火点经纬度与过火面积轮廓',
        detail: '高温火场在中红外与热红外波段辐射剧增，卫星每隔数十分钟自动告警异常热源。',
      },
      {
        tech: 'GIS',
        role: '叠加坡度坡向与风场预判蔓延',
        input: '火点 + DEM 坡度/坡向 + 林地植被 + 风向',
        output: '火线蔓延风险区与隔离带选址',
        detail: '上坡风向区域火势蔓延最快；GIS 结合林区道路与水源点，划定优先开设防火隔离带的位置。',
      },
      {
        tech: 'GNSS',
        role: '扑救队员导航与火线轨迹回传',
        input: '北斗短报文 / 便携定位终端',
        output: '实时队员位置与安全撤离轨迹',
        detail: '无公网信号的深山林区依赖北斗定位与短报文回传队员位置，保障指挥调度与安全撤离。',
      },
    ],
  },
  {
    id: 'farmland',
    label: '耕地变化核查',
    summary: '对比两期影像发现疑似图斑，GIS 叠合权属红线筛出重点，再派人持 GNSS 到现场举证。',
    steps: [
      {
        tech: 'RS',
        role: '多时相高分影像变化检测',
        input: '2025 与 2026 两期亚米级光学影像',
        output: '疑似新增建设/地类变化图斑',
        detail: '通过前后两期影像比对与近红外植被指数变化，大范围筛出地表形态发生改变的地块。',
      },
      {
        tech: 'GIS',
        role: '与永久基本农田红线空间叠加',
        input: '变化图斑 + 永久基本农田矢量红线',
        output: '落入红线内的优先核查任务清单',
        detail: '用空间相交（Intersect）剔除合规建设区，只把占用基本农田红线的图斑派发外业核查。',
      },
      {
        tech: 'GNSS',
        role: '外业实地拍照与坐标举证',
        input: '移动端 GNSS 定位 + 现场实景照片',
        output: '带经纬度水印与方位角的核查报告',
        detail: '核查员按导航到达图斑现场，记录准确坐标与现场照片，形成可追溯的空间举证档案。',
      },
    ],
  },
];

const MATCH_QUIZ = [
  {
    q: '暴雨天浓云密布，急需在 2 小时内掌握全市积水范围，应优先选用哪种数据源？',
    options: ['微波雷达遥感（SAR，可穿透云雨）', '普通光学航空照片', '手工逐条街道水准测量'],
    answer: 0,
    explain: '光学影像会被厚云完全遮挡；SAR 微波雷达能全天时、全天候穿透云雨提取水体边界。',
  },
  {
    q: '在 3S 协同里，GNSS、RS、GIS 分别最擅长哪一件事？',
    options: [
      'GNSS 负责精确定位与授时，RS 负责大范围面状观测，GIS 负责多源叠加分析与决策',
      '三者功能完全相同，只是数据格式不同',
      'GIS 负责发射卫星，RS 负责画地图，GNSS 负责建数据库',
    ],
    answer: 0,
    explain: '3S 各自互补：GNSS 解决“点在哪”，RS 解决“面上发生了什么”，GIS 解决“怎么叠加分析与决策”。',
  },
];

export function Integrated3SStage() {
  const [scenarioId, setScenarioId] = useState<ScenarioId>('flood');
  const [activeStep, setActiveStep] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});

  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0];
  const current = scenario.steps[activeStep];

  return (
    <section className="s3-section" aria-label="3S 协同工作流演练">
      <StageShell
        kicker="3S 协同链路 · GNSS + RS + GIS"
        controls={
          <TactileTabs
            value={scenarioId}
            onValueChange={(v) => {
              setScenarioId(v);
              setActiveStep(0);
              recordCourseInteraction('3s', `3s:${v}`);
            }}
            layoutId="s3-scenario-tabs"
            ariaLabel="切换 3S 实践场景"
            items={SCENARIOS.map((s) => ({ value: s.id, label: s.label }))}
          />
        }
        dock={
          <span className="stage-hint" aria-live="polite">
            {scenario.summary}
          </span>
        }
      >
        <div className="s3-body">
          <div className="s3-pipeline" role="tablist" aria-label="3S 协同步骤">
            {scenario.steps.map((step, idx) => (
              <button
                key={`${scenario.id}-${step.tech}`}
                type="button"
                role="tab"
                aria-selected={activeStep === idx}
                className={`s3-node ${activeStep === idx ? 'is-active' : ''}`}
                onClick={() => setActiveStep(idx)}
              >
                <span className="s3-step-num">0{idx + 1}</span>
                <strong className="s3-tech">{step.tech}</strong>
                <span className="s3-role">{step.role}</span>
              </button>
            ))}
          </div>

          <div className="s3-detail">
            <div className="s3-io-row">
              <div>
                <span className="s3-io-label">输入数据</span>
                <p className="s3-io-val">{current.input}</p>
              </div>
              <div>
                <span className="s3-io-label">产出成果</span>
                <p className="s3-io-val">{current.output}</p>
              </div>
            </div>
            <p className="s3-detail-text">{current.detail}</p>
          </div>
        </div>
      </StageShell>

      <div className="s3-quiz">
        <h3>3S 分工快速判断</h3>
        <div className="s3-quiz-list">
          {MATCH_QUIZ.map((item, idx) => {
            const picked = answers[idx];
            const ok = picked === item.answer;
            return (
              <div key={item.q} className="s3-quiz-item">
                <p className="s3-quiz-q">{idx + 1}. {item.q}</p>
                <div className="s3-quiz-opts">
                  {item.options.map((opt, optIdx) => (
                    <button
                      key={opt}
                      type="button"
                      className="button compact"
                      aria-pressed={picked === optIdx}
                      onClick={() => setAnswers((prev) => ({ ...prev, [idx]: optIdx }))}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                {picked !== undefined && (
                  <p className={`s3-quiz-fb ${ok ? 'is-ok' : 'is-err'}`} role="status">
                    {ok ? '正确：' : '再想一下：'}{item.explain}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default Integrated3SStage;
