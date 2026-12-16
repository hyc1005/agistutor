import { useState, type ReactNode } from 'react';
import { assetUrl } from './base-url';
import { SeismicCtPlate, StrataLawsPlate } from './earth-visual-plates';
import { pickText, useLocale } from './i18n';

type VisualCard = {
  title: string;
  enTitle?: string;
  body?: string;
  enBody?: string;
  svg?: ReactNode;
  viewBox?: string;
  image?: string;
  transparent?: boolean;
  overlay?: ReactNode;
  alt?: string;
  enAlt?: string;
  custom?: ReactNode;
};

const D8_CELLS = [
  { val: 32, dir: '西北', c: 0, r: 0, bit: 5 },
  { val: 64, dir: '正北', c: 1, r: 0, bit: 6 },
  { val: 128, dir: '东北', c: 2, r: 0, bit: 7 },
  { val: 16, dir: '正西', c: 0, r: 1, bit: 4 },
  { val: 0, dir: '平地/洼地', c: 1, r: 1, bit: -1 },
  { val: 1, dir: '正东', c: 2, r: 1, bit: 0 },
  { val: 8, dir: '西南', c: 0, r: 2, bit: 3 },
  { val: 4, dir: '正南', c: 1, r: 2, bit: 2 },
  { val: 2, dir: '东南', c: 2, r: 2, bit: 1 },
] as const;

function D8BinaryVisual() {
  const [activeVal, setActiveVal] = useState<number>(8);
  const active = D8_CELLS.find(x => x.val === activeVal) ?? D8_CELLS[6];
  const binStr = active.val.toString(2).padStart(8, '0');

  const uOx = 228, uOy = 24;
  const iso = (c: number, r: number): [number, number] => [uOx + c * 34 - r * 34, uOy + c * 15 + r * 15];
  const lOx = 148, lOy = 176, bitW = 34, bitH = 25, skew = -14;

  const activeCellPos = (() => {
    const p0 = iso(active.c, active.r);
    const p2 = iso(active.c + 1, active.r + 1);
    return [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2 + 8] as const;
  })();
  const activeBitX = active.bit >= 0 ? lOx + (7 - active.bit) * bitW + (bitW - 2) / 2 + skew / 2 : null;

  return (
    <svg className="visual-card-svg d8-binary-svg" viewBox="0 0 460 226" role="img"
      aria-label={`D8 方向编码 ${active.val} 对应 8 位二进制 ${binStr}`}>
      <defs>
        <linearGradient id="d8BeamG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1f7a4c" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#1f7a4c" stopOpacity="0.06" />
        </linearGradient>
      </defs>

      <g fontSize="11" fontWeight="700" fill="#46594f">
        <text x="16" y="62" fill="#1f5c45">上层 · 方向编码表</text>
        <text x="16" y="77" fontSize="10" fontWeight="500" fill="#6b7c73">点击或悬停格子</text>
        <text x="16" y="175" fill="#236b8e">下层 · 1 字节二进制</text>
        <text x="16" y="190" fontSize="10" fontWeight="500" fill="#6b7c73">每方向独占 1 个 bit</text>
      </g>

      {/* Lower tilted 8-bit byte strip */}
      <polygon
        points={`${lOx - 6},${lOy - 4} ${lOx + 8 * bitW + 6},${lOy - 4} ${lOx + 8 * bitW + skew + 6},${lOy + bitH + 6} ${lOx + skew - 6},${lOy + bitH + 6}`}
        fill="#edf3f6" stroke="#bfd2dc" strokeWidth="1.2" />
      {Array.from({ length: 8 }, (_, i) => {
        const bitIdx = 7 - i;
        const pow = 1 << bitIdx;
        const isOn = active.bit === bitIdx;
        const x0 = lOx + i * bitW;
        const pts = `${x0},${lOy} ${x0 + bitW - 2},${lOy} ${x0 + bitW - 2 + skew},${lOy + bitH} ${x0 + skew},${lOy + bitH}`;
        const cx = x0 + (bitW - 2) / 2 + skew / 2;
        const cy = lOy + bitH / 2;
        return (
          <g key={bitIdx}>
            <polygon points={pts} fill={isOn ? '#1f7a4c' : '#fff'} stroke={isOn ? '#155836' : '#c6d6df'} strokeWidth={isOn ? 1.6 : 1} />
            <text x={cx} y={cy + 4} textAnchor="middle" fontFamily="ui-monospace, Consolas, monospace"
              fontSize="12" fontWeight="800" fill={isOn ? '#fff' : '#6f828c'}>{isOn ? '1' : '0'}</text>
            <text x={cx + skew * 0.45} y={lOy + bitH + 15} textAnchor="middle" fontFamily="ui-monospace, Consolas, monospace"
              fontSize="9.5" fontWeight={isOn ? '700' : '500'} fill={isOn ? '#1f5c45' : '#7b8c94'}>{pow}</text>
          </g>
        );
      })}

      {/* Projection light beam */}
      {activeBitX !== null && (
        <polygon
          points={`${activeCellPos[0] - 10},${activeCellPos[1]} ${activeCellPos[0] + 10},${activeCellPos[1]} ${activeBitX + 14},${lOy} ${activeBitX - 14},${lOy}`}
          fill="url(#d8BeamG)" pointerEvents="none" />
      )}

      {/* Upper tilted 3x3 isometric grid */}
      {D8_CELLS.map(cell => {
        const p0 = iso(cell.c, cell.r);
        const p1 = iso(cell.c + 1, cell.r);
        const p2 = iso(cell.c + 1, cell.r + 1);
        const p3 = iso(cell.c, cell.r + 1);
        const cx = (p0[0] + p2[0]) / 2;
        const cy = (p0[1] + p2[1]) / 2;
        const isAct = cell.val === activeVal;
        return (
          <g key={cell.val} className="d8-iso-cell" role="button" tabIndex={0}
            aria-label={`D8 方向 ${cell.dir}，编码 ${cell.val}`}
            onClick={() => setActiveVal(cell.val)}
            onPointerEnter={() => setActiveVal(cell.val)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveVal(cell.val); } }}>
            <polygon points={`${p0.join(',')} ${p1.join(',')} ${p2.join(',')} ${p3.join(',')}`}
              fill={isAct ? '#1f5c45' : cell.val === 0 ? '#eef3ee' : '#fff'}
              stroke={isAct ? '#134230' : '#bfd0c3'} strokeWidth={isAct ? 1.8 : 1.1} />
            <text x={cx} y={cy + 4} textAnchor="middle" fontFamily="ui-monospace, Consolas, monospace"
              fontSize="11" fontWeight="700" fill={isAct ? '#fff' : '#1d3528'}>{cell.val}</text>
          </g>
        );
      })}

      {/* Right readout */}
      <g transform="translate(342 32)">
        <rect width="106" height="58" rx="9" fill="#fff" stroke="#cddcd0" strokeWidth="1.2" />
        <text x="53" y="20" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#1f5c45">{active.dir} · {active.val}</text>
        <text x="53" y="39" textAnchor="middle" fontSize="12" fontWeight="800" fontFamily="ui-monospace, Consolas, monospace" fill="#236b8e">{binStr}</text>
        <text x="53" y="52" textAnchor="middle" fontSize="9.5" fill="#687a70">{active.bit >= 0 ? `仅第 ${active.bit + 1} 位亮起` : '全 0（无流向）'}</text>
      </g>
    </svg>
  );
}

const cardsByCourse: Record<string, VisualCard[]> = {
  earth: [
    {
      title: '地震波如何给地球做“CT”？',
      enTitle: 'How Seismic Waves CT-Scan Earth’s Interior',
      body: '顶部震源同时发出纵波（青蓝实线 P 波）与横波（橙红虚线 S 波）：液态外核折射 P 波形成 103°–142° 影区，并彻底阻断 S 波形成 103°–180° 盲区。',
      enBody: 'An earthquake radiates compressional P-waves (solid blue) and shear S-waves (dashed orange): the liquid outer core refracts P-waves into a 103°–142° shadow zone and blocks S-waves completely across 103°–180°.',
      custom: <SeismicCtPlate />,
    },
    {
      title: '像侦探一样读地层：层序律与切割律',
      enTitle: 'Reading Strata Like a Detective: Superposition & Cross-Cutting',
      body: '未倒转岩层“下老上新”；后侵入的深色岩浆岩脉切穿老岩层；顶部波状不整合面记录了一段地层缺失与侵蚀时间。',
      enBody: 'Undisturbed beds are oldest at the bottom; a younger dark basalt dike cuts across older tilted layers; the wavy unconformity records uplift and missing erosional time.',
      custom: <StrataLawsPlate />,
    },
  ],
  human: [
    {
      title: '人口迁移 · 流入与流出要一起看',
      body: '每条线的长度对应人数。老城迁入最多，但净增仅 50 人。新区迁入 700 人、迁出 300 人，净增 400 人。',
      custom: (
        <svg className="geo-plate" viewBox="0 0 320 180" role="img" aria-label="老城、新区、近郊迁入与迁出人数的对比">
          <text x="24" y="25">迁出</text><text x="251" y="25">迁入</text>
          {([['老城', 850, 900], ['新区', 300, 700], ['近郊', 350, 500]] as const).map(([label, out, into], i) =>
            <g key={label} transform={'translate(160 ' + (53 + i * 49) + ')'}>
              <text textAnchor="middle" y="5">{label}</text>
              <path d={'M-25 0h-' + out / 8} stroke="var(--earth-amber)" strokeWidth="8" />
              <path d={'M25 0h' + into / 8} stroke="var(--earth-moho)" strokeWidth="8" />
              <text x="-25" textAnchor="end" y="22">{out}</text>
              <text x="25" y="22">{into}</text>
            </g>)}
        </svg>
      ),
    },
    {
      title: '步行可达 · 一座桥改变了路径',
      body: '两岸直线相距 800 米。桥位向北偏移 200 米，过桥前后各多走 200 米。按每分钟 80 米计算，全程需要 15 分钟。',
      custom: (
        <svg className="geo-plate" viewBox="0 0 320 180" role="img" aria-label="住宅至诊所的过桥路线比直线多出 400 米">
          <path d="M158 -5C182 50 137 104 165 185" fill="none" stroke="var(--earth-gutenberg)" strokeWidth="32" opacity=".45" />
          <path d="M56 111H264" strokeDasharray="6 5" stroke="currentColor" />
          <path d="M56 111V59H264V111" fill="none" stroke="var(--earth-moho)" strokeWidth="5" />
          <path d="M135 51H187M135 67H187" stroke="currentColor" strokeWidth="2" />
          <g textAnchor="middle">
            <circle cx="56" cy="111" r="6" fill="var(--earth-amber)" />
            <circle cx="264" cy="111" r="6" fill="var(--earth-amber)" />
            <text x="160" y="38">过桥步行 1200 米</text>
            <text x="56" y="137">住宅</text><text x="264" y="137">诊所</text>
            <text x="160" y="101">直线 800 米</text>
          </g>
        </svg>
      ),
    },
  ],
  analysis: [
    {
      title: '点、线、面的缓冲区长什么样？',
      body: '点向外扩成圆，线向外扩成跑道形，面则向外胖出一圈——本质都是“到原图形距离 ≤ R 的区域”。',
      svg: <>
        <circle cx="40" cy="54" r="24" fill="#dcebe0" stroke="#1f5c45" strokeDasharray="4 3" strokeWidth="1.6" />
        <circle cx="40" cy="54" r="4" fill="#b3412e" />
        <text x="40" y="98" textAnchor="middle" fontSize="11" fill="#46594f">点 → 圆</text>
        <rect x="86" y="40" width="52" height="28" rx="14" fill="#dcebe0" stroke="#1f5c45" strokeDasharray="4 3" strokeWidth="1.6" />
        <line x1="98" y1="54" x2="126" y2="54" stroke="#1f5c45" strokeWidth="3.5" strokeLinecap="round" />
        <text x="112" y="98" textAnchor="middle" fontSize="11" fill="#46594f">线 → 跑道</text>
        <rect x="156" y="34" width="46" height="40" rx="10" fill="#dcebe0" stroke="#1f5c45" strokeDasharray="4 3" strokeWidth="1.6" />
        <rect x="167" y="44" width="24" height="20" rx="3" fill="#ba682e" opacity="0.8" />
        <text x="179" y="98" textAnchor="middle" fontSize="11" fill="#46594f">面 → 外扩环</text>
      </>,
    },
    {
      title: '单环缓冲 vs 多环分级',
      body: '急救站常画 150 m / 300 m / 500 m 三圈同心环，一眼分出“1 分钟冲到”“3 分钟跑到”的梯度。',
      svg: <>
        <circle cx="90" cy="58" r="42" fill="#e8f2ea" stroke="#7aa38c" strokeDasharray="3 3" strokeWidth="1.3" />
        <circle cx="90" cy="58" r="28" fill="#cde3d3" stroke="#3f7a5c" strokeDasharray="3 3" strokeWidth="1.4" />
        <circle cx="90" cy="58" r="14" fill="#9bc7ae" stroke="#1f5c45" strokeWidth="1.5" />
        <circle cx="90" cy="58" r="3.5" fill="#b3412e" />
        <text x="142" y="40" fontSize="11" fill="#1f5c45">150 m 核心圈</text>
        <text x="142" y="58" fontSize="11" fill="#3f7a5c">300 m 覆盖圈</text>
        <text x="142" y="76" fontSize="11" fill="#697a70">500 m 外围圈</text>
      </>,
    },
    {
      title: '直线圈 ≠ 实际走得到',
      body: '缓冲圈像鸟飞的直线距离；遇到围墙或河沟，人必须绕桥，真算可达性得靠路网分析。',
      svg: <>
        <circle cx="62" cy="58" r="38" fill="#e7f0e9" stroke="#3f7a5c" strokeDasharray="4 3" strokeWidth="1.5" />
        <rect x="74" y="20" width="8" height="76" rx="2" fill="#89b8d4" />
        <circle cx="52" cy="58" r="4" fill="#b3412e" />
        <circle cx="94" cy="58" r="4" fill="#ba682e" />
        <line x1="56" y1="58" x2="90" y2="58" stroke="#b3412e" strokeWidth="1.6" strokeDasharray="3 3" />
        <text x="116" y="52" fontSize="11.5" fontWeight="700" fill="#8f3020">隔河无桥</text>
        <text x="116" y="70" fontSize="11" fill="#516158">在圈内但走不过</text>
      </>,
    },
  ],
  web3d: [
    {
      title: '为什么 D8 编码是 1、2、4、8…128？',
      body: '全是 2 的幂次：在电脑底层 1 字节（8 位二进制）里，每个方向刚好独占 1 个开关位，既绝不混淆，又极致省空间。',
      custom: <D8BinaryVisual />,
    },
    {
      title: '河网阈值怎么决定支流疏密？',
      body: '阈值调低（如 ≥ 3），连小水沟都被画成河；阈值调高（如 ≥ 10），只留下主干大河。',
      image: assetUrl('/data/illus-stream-threshold.jpg'),
      alt: '淡彩手绘流域对比示意：左侧低阈值呈现细密树枝状支流，右侧高阈值只保留粗壮主干河道',
      overlay: <>
        <rect x="64" y="18" width="186" height="32" rx="16" fill="rgba(255,255,255,0.9)" stroke="#bfd4c6" strokeWidth="1.5" />
        <text x="157" y="39" textAnchor="middle" fontSize="15.5" fontWeight="700" fill="#185275">低阈值 (≥ 3)：支流密</text>
        <rect x="392" y="18" width="186" height="32" rx="16" fill="rgba(255,255,255,0.9)" stroke="#bfd4c6" strokeWidth="1.5" />
        <text x="485" y="39" textAnchor="middle" fontSize="15.5" fontWeight="700" fill="#144463">高阈值 (≥ 10)：留主干</text>
      </>,
    },
    {
      title: '洼地（Sink）为什么会掐断河道？',
      body: '四周都比自己高的低坑没有出水方向，水全积在里面。真实水文分析第一步往往要先“填洼（Fill）”。',
      image: assetUrl('/data/illus-dem-sink.jpg'),
      alt: '淡彩手绘地形纵剖面示意：山坡低坑积水断流，经填洼抬平水面后水流越过垭口继续下泄',
      overlay: <>
        <line x1="202" y1="226" x2="424" y2="216" stroke="#b3412e" strokeWidth="3.2" strokeDasharray="9 6" strokeLinecap="round" />
        <path d="M430 212 Q490 214 542 258" fill="none" stroke="#1f7a4c" strokeWidth="3.2" strokeLinecap="round" />
        <polygon points="546,262 533,260 541,249" fill="#1f7a4c" />
        <rect x="218" y="138" width="176" height="34" rx="17" fill="rgba(255,255,255,0.92)" stroke="#dca396" strokeWidth="1.6" />
        <text x="306" y="160" textAnchor="middle" fontSize="15.5" fontWeight="700" fill="#9e3422">① 先填平洼地 (Fill)</text>
        <line x1="306" y1="172" x2="306" y2="216" stroke="#b3412e" strokeWidth="1.8" strokeDasharray="4 3" />
        <rect x="424" y="156" width="182" height="32" rx="16" fill="rgba(255,255,255,0.92)" stroke="#9ac3aa" strokeWidth="1.6" />
        <text x="515" y="177" textAnchor="middle" fontSize="15" fontWeight="700" fill="#1f5c45">② 水流越过垭口下泄</text>
      </>,
    },
  ],
  remote: [
    {
      title: '为什么健康植物在近红外最亮？',
      body: '在 400–1000 nm 波谱里，健康植被在红光（B3）被叶绿素强烈吸收，跨过 700 nm「红边」后在近红外形成明显高反射平台；而水体在近红外几乎全吸收，裸土则平缓上升。',
      viewBox: '0 0 640 360',
      svg: <>
        {/* Subtle band columns: B1 Blue, B2 Green, B3 Red, B4 NIR */}
        <rect x="92" y="42" width="66" height="238" fill="#3b82f6" opacity="0.11" />
        <rect x="166" y="42" width="68" height="238" fill="#22c55e" opacity="0.11" />
        <rect x="254" y="42" width="58" height="238" fill="#ef4444" opacity="0.12" />
        <rect x="378" y="42" width="136" height="238" fill="#f97316" opacity="0.14" />

        {/* Horizontal reflectance gridlines (0% - 60%) */}
        {[
          [280, '0%'],
          [206, '20%'],
          [132, '40%'],
          [58, '60%'],
        ].map(([y, lbl]) => (
          <g key={String(lbl)}>
            <line x1="72" y1={Number(y)} x2="592" y2={Number(y)} className="remote-svg-grid" strokeWidth="1" strokeDasharray={lbl === '0%' ? undefined : '4 4'} />
            <text x="62" y={Number(y) + 4} textAnchor="end" fontFamily="var(--mono)" fontSize="12" className="remote-svg-muted">{lbl}</text>
          </g>
        ))}

        {/* Axes */}
        <path d="M72 42 V280 H592" fill="none" className="remote-svg-axis" strokeWidth="1.6" />
        <text x="72" y="28" fontSize="13" fontWeight="700" className="remote-svg-ink">反射率 (%)</text>
        <text x="592" y="328" textAnchor="end" fontSize="12.5" className="remote-svg-muted">波长 λ (nm)</text>

        {/* Wavelength ticks */}
        {[
          [72, '400'],
          [158, '500'],
          [244, '600'],
          [330, '700'],
          [416, '800'],
          [502, '900'],
          [588, '1000'],
        ].map(([x, nm]) => (
          <g key={String(nm)}>
            <line x1={Number(x)} y1="280" x2={Number(x)} y2="286" className="remote-svg-axis" strokeWidth="1.4" />
            <text x={Number(x)} y="302" textAnchor="middle" fontFamily="var(--mono)" fontSize="12" className="remote-svg-muted">{nm}</text>
          </g>
        ))}

        {/* Band labels at top of shaded columns */}
        <text x="125" y="58" textAnchor="middle" fontSize="12" fontWeight="700" fill="#2563eb">B1 蓝</text>
        <text x="200" y="58" textAnchor="middle" fontSize="12" fontWeight="700" fill="#16a34a">B2 绿</text>
        <text x="283" y="58" textAnchor="middle" fontSize="12" fontWeight="700" fill="#dc2626">B3 红</text>
        <text x="446" y="58" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#c2410c">B4 近红外 (NIR)</text>

        {/* Red Edge vertical guide at 700 nm */}
        <line x1="330" y1="68" x2="330" y2="280" stroke="#c2410c" strokeWidth="1.3" strokeDasharray="4 4" opacity="0.7" />
        <text x="336" y="182" fontSize="12" fontWeight="700" fill="#c2410c">红边陡升 →</text>

        {/* Curve 1: Clear Water (blue) */}
        <path d="M72 256 C125 248, 175 242, 225 258 C270 268, 320 274, 410 276 L588 278"
          fill="none" stroke="#2563eb" strokeWidth="2.6" strokeLinecap="round" />

        {/* Curve 2: Bare Soil (amber-brown) */}
        <path d="M72 246 C150 232, 240 212, 330 194 C420 176, 510 162, 588 154"
          fill="none" stroke="#b45309" strokeWidth="2.6" strokeDasharray="7 4" strokeLinecap="round" />

        {/* Curve 3: Healthy Vegetation (deep emerald) */}
        <path d="M72 260 C118 258, 162 224, 198 222 C232 220, 260 262, 294 260 C322 258, 344 102, 386 92 C442 82, 514 88, 588 100"
          fill="none" stroke="#0f766e" strokeWidth="3.6" strokeLinecap="round" />

        {/* Key physical callout points on Vegetation curve */}
        <circle cx="288" cy="259" r="4.5" fill="#dc2626" stroke="#fff" strokeWidth="1.5" />
        <text x="288" y="246" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#dc2626">叶绿素吸收谷</text>

        <circle cx="446" cy="86" r="5" fill="#0f766e" stroke="#fff" strokeWidth="1.6" />
        <text x="446" y="76" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0f766e">近红外高反射平台</text>

        {/* Clean legend in bottom-left / right */}
        <g transform="translate(88 320)">
          <line x1="0" y1="6" x2="22" y2="6" stroke="#0f766e" strokeWidth="3.5" strokeLinecap="round" />
          <text x="28" y="10" fontSize="12.5" fontWeight="600" className="remote-svg-ink">健康植被</text>
          <line x1="108" y1="6" x2="130" y2="6" stroke="#b45309" strokeWidth="2.6" strokeDasharray="6 3" strokeLinecap="round" />
          <text x="136" y="10" fontSize="12.5" fontWeight="600" className="remote-svg-ink">裸土</text>
          <line x1="190" y1="6" x2="212" y2="6" stroke="#2563eb" strokeWidth="2.6" strokeLinecap="round" />
          <text x="218" y="10" fontSize="12.5" fontWeight="600" className="remote-svg-ink">水体</text>
        </g>
      </>,
    },
    {
      title: '同坐标对照：30 米粗像元 vs 1 米细像元',
      body: '左侧 60 m × 60 m 地面在 30 m 分辨率下只剩 4 个混合色块；将左上角同一块 30 m × 30 m 像元按 1 m 展开后，树冠、步道与建筑边角立刻清晰可辨。',
      viewBox: '0 0 640 360',
      svg: <>
        {/* Titles */}
        <text x="148" y="34" textAnchor="middle" fontSize="14.5" fontWeight="700" className="remote-svg-ink">30 m 粗像元（同一 60×60 m 地面）</text>
        <text x="478" y="34" textAnchor="middle" fontSize="14.5" fontWeight="700" className="remote-svg-ink">1 m 细像元（展开左上 30×30 m）</text>

        {/* Left 60m x 60m coordinate frame (2x2 coarse pixels, each 100x100 SVG units = 30m) */}
        <g transform="translate(48 62)">
          {/* 4 mixed average pixels */}
          <rect x="0" y="0" width="100" height="100" fill="#7fa38f" />
          <rect x="100" y="0" width="100" height="100" fill="#92ab94" />
          <rect x="0" y="100" width="100" height="100" fill="#a8b49f" />
          <rect x="100" y="100" width="100" height="100" fill="#779b88" />
          {/* Coarse pixel grid lines */}
          <path d="M100 0 V200 M0 100 H200" stroke="#ffffff" strokeWidth="2.5" opacity="0.85" />
          <rect x="0" y="0" width="200" height="200" fill="none" className="remote-svg-axis" strokeWidth="1.6" />
          {/* Highlighted top-left 30m pixel being expanded */}
          <rect x="1.5" y="1.5" width="97" height="97" fill="none" stroke="#ea580c" strokeWidth="3" />
          <text x="50" y="47" textAnchor="middle" fontSize="13" fontWeight="700" fill="#ffffff">1 个像元</text>
          <text x="50" y="65" textAnchor="middle" fontFamily="var(--mono)" fontSize="11.5" fontWeight="600" fill="#fef3c7">30 m × 30 m</text>
          {/* Coordinate scale ticks */}
          <text x="0" y="220" textAnchor="middle" fontFamily="var(--mono)" fontSize="12" className="remote-svg-muted">0 m</text>
          <text x="100" y="220" textAnchor="middle" fontFamily="var(--mono)" fontSize="12" className="remote-svg-muted">30 m</text>
          <text x="200" y="220" textAnchor="middle" fontFamily="var(--mono)" fontSize="12" className="remote-svg-muted">60 m</text>
          <text x="-8" y="5" textAnchor="end" fontFamily="var(--mono)" fontSize="11.5" className="remote-svg-muted">0</text>
          <text x="-8" y="104" textAnchor="end" fontFamily="var(--mono)" fontSize="11.5" className="remote-svg-muted">30</text>
          <text x="-8" y="202" textAnchor="end" fontFamily="var(--mono)" fontSize="11.5" className="remote-svg-muted">60</text>
        </g>

        {/* Dashed projection zoom cone connecting top-left 30m pixel -> Right 1m detail box */}
        <polygon points="148,62 374,62 374,262 148,162" fill="#ea580c" fillOpacity="0.08" />
        <line x1="148" y1="62" x2="374" y2="62" stroke="#ea580c" strokeWidth="1.6" strokeDasharray="5 4" />
        <line x1="148" y1="162" x2="374" y2="262" stroke="#ea580c" strokeWidth="1.6" strokeDasharray="5 4" />
        <rect x="260" y="148" width="96" height="26" rx="13" className="remote-svg-pill" stroke="#ea580c" strokeWidth="1.4" />
        <text x="308" y="165" textAnchor="middle" fontSize="12" fontWeight="700" fill="#ea580c">同坐标展开 ▸</text>

        {/* Right expanded 30m x 30m box at 1m resolution (same 0-30m X/Y coordinates!) */}
        <g transform="translate(374 62)">
          {/* Lawn base */}
          <rect x="0" y="0" width="200" height="200" fill="#d9eadc" />
          {/* Curved footpath across the 30m patch */}
          <path d="M0 144 Q92 132 136 74 T200 28" fill="none" stroke="#e2d9c8" strokeWidth="22" strokeLinecap="round" />
          <path d="M0 144 Q92 132 136 74 T200 28" fill="none" stroke="#b5a892" strokeWidth="1.2" strokeDasharray="4 4" />
          {/* Building roof corner in top-left */}
          <rect x="10" y="10" width="66" height="48" rx="3" fill="#c87b48" stroke="#8f4f24" strokeWidth="1.4" />
          {/* Individual tree canopies */}
          <circle cx="54" cy="100" r="19" fill="#2d7a57" />
          <circle cx="136" cy="148" r="24" fill="#1f6346" />
          <circle cx="164" cy="116" r="15" fill="#3a8c67" />
          <circle cx="102" cy="40" r="14" fill="#2d7a57" />
          {/* Fine 1m pixel mesh (represented as crisp 10x10 visual grid = 3m/1m fine cadence) */}
          {Array.from({ length: 9 }, (_, i) => (i + 1) * 20).map(p => (
            <g key={p} stroke="#0f172a" strokeOpacity="0.14" strokeWidth="0.8">
              <line x1={p} y1="0" x2={p} y2="200" />
              <line x1="0" y1={p} x2="200" y2={p} />
            </g>
          ))}
          <rect x="0" y="0" width="200" height="200" fill="none" stroke="#ea580c" strokeWidth="2.4" />
          {/* Clear feature callouts */}
          <text x="43" y="38" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#ffffff">建筑</text>
          <text x="136" y="152" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#ffffff">树冠</text>
          <text x="104" y="122" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#5c4c34">步道</text>
          {/* Identical 0m - 30m coordinate ticks */}
          <text x="0" y="220" textAnchor="middle" fontFamily="var(--mono)" fontSize="12" className="remote-svg-muted">0 m</text>
          <text x="100" y="220" textAnchor="middle" fontFamily="var(--mono)" fontSize="12" className="remote-svg-muted">15 m</text>
          <text x="200" y="220" textAnchor="middle" fontFamily="var(--mono)" fontSize="12" className="remote-svg-muted">30 m</text>
        </g>

        {/* Bottom concise takeaway */}
        <text x="320" y="328" textAnchor="middle" fontSize="12.5" className="remote-svg-muted">
          像元越粗，同一格内的建筑、树冠与步道越容易混合成一个均值色块（混合像元效应）
        </text>
      </>,
    },
  ],
  gis: [
    {
      title: 'GIS 三层结构与数据层内部顺序',
      body: '左：一幅完整的 GIS 专题图自下而上由「基础底图（无专题要素）→ 业务数据层 → 完整专题视图」叠成；右：把中间的数据层展开，内部要素严格按「点最上、线居中、面最底」叠放，防止大面盖住小点。',
      image: assetUrl('/data/illus-gis-dual-stack.jpg'),
      alt: '淡彩手绘双三层透视叠放示意：左侧自下而上为基础底图、专题数据层、完整专题视图，中间数据层向右放大展开为右侧的面、线、点三层黄金顺序',
      overlay: <>
        {/* Column headers */}
        <text x="164" y="24" textAnchor="middle" fontSize="14.5" fontWeight="700" fill="#193629">GIS 工程三层结构</text>
        <text x="476" y="24" textAnchor="middle" fontSize="14.5" fontWeight="700" fill="#193629">展开数据层：点 / 线 / 面顺序</text>

        {/* Left stack edge pills */}
        <rect x="8" y="42" width="102" height="24" rx="12" fill="rgba(255,255,255,0.94)" stroke="#9ac3aa" strokeWidth="1.3" />
        <text x="59" y="58.5" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#1f5c45">视图层 · 专题图</text>

        <rect x="8" y="166" width="102" height="24" rx="12" fill="rgba(255,255,255,0.95)" stroke="#df9d66" strokeWidth="1.4" />
        <text x="59" y="182.5" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#9a4a12">数据层 · 要素</text>

        <rect x="8" y="294" width="102" height="24" rx="12" fill="rgba(255,255,255,0.94)" stroke="#c5d0c7" strokeWidth="1.3" />
        <text x="59" y="310.5" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#516158">底图 · 素背景</text>

        {/* Zoom-out dashed projection lines from left middle Data Layer -> right 3 layers */}
        <polygon points="280,178 358,104 358,254" fill="#c46624" fillOpacity="0.07" />
        <line x1="280" y1="178" x2="358" y2="104" stroke="#c46624" strokeWidth="1.6" strokeDasharray="5 4" />
        <line x1="280" y1="178" x2="358" y2="254" stroke="#c46624" strokeWidth="1.6" strokeDasharray="5 4" />
        <rect x="278" y="166" width="84" height="24" rx="12" fill="rgba(255,255,255,0.95)" stroke="#df9d66" strokeWidth="1.4" />
        <text x="320" y="182.5" textAnchor="middle" fontSize="12" fontWeight="700" fill="#9a4a12">展开内部 ▸</text>

        {/* Right stack edge pills */}
        <rect x="536" y="42" width="96" height="24" rx="12" fill="rgba(255,255,255,0.94)" stroke="#dca396" strokeWidth="1.3" />
        <text x="584" y="58.5" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#9e3422">① 点 · 最上</text>

        <rect x="536" y="166" width="96" height="24" rx="12" fill="rgba(255,255,255,0.94)" stroke="#a7cadb" strokeWidth="1.3" />
        <text x="584" y="182.5" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#185275">② 线 · 居中</text>

        <rect x="536" y="294" width="96" height="24" rx="12" fill="rgba(255,255,255,0.94)" stroke="#9ac3aa" strokeWidth="1.3" />
        <text x="584" y="310.5" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#1f5c45">③ 面 · 最底</text>
      </>,
    },
    {
      title: '同一栋楼的两面：图形 + 属性行',
      body: 'GIS 里的一栋建筑不是死图片：左侧的多边形记它“长在哪儿”，右侧的一行属性表记它“叫什么、有多大”，两边永远一一绑定。',
      image: assetUrl('/data/illus-gis-attr.jpg'),
      alt: '淡彩手绘示意：左侧地图上的橙色建筑轮廓通过箭头与右侧属性记录卡片一一绑定',
      overlay: <>
        {/* Connector arrow from orange building to index card */}
        <line x1="220" y1="158" x2="342" y2="158" stroke="#ba682e" strokeWidth="2.6" strokeDasharray="6 4" />
        <polygon points="348,158 337,152 337,164" fill="#ba682e" />
        <rect x="242" y="126" width="84" height="24" rx="12" fill="rgba(255,255,255,0.94)" stroke="#df9d66" strokeWidth="1.4" />
        <text x="284" y="142.5" textAnchor="middle" fontSize="13" fontWeight="700" fill="#9a4a12">一一绑定</text>

        {/* Crisp attribute record printed on the archival card */}
        <text x="372" y="127" fontSize="13.5" fontWeight="700" fill="#1f5c45">属性记录 · Feature Record</text>
        <g fontFamily="ui-monospace, Consolas, monospace" fontSize="13" fill="#23372d">
          <text x="372" y="156"><tspan fill="#6a7a71">ID   </tspan><tspan fontWeight="700">BLD-01</tspan></text>
          <text x="372" y="182"><tspan fill="#6a7a71">name </tspan><tspan fontWeight="700" fill="#9a4a12">Walker Hall</tspan></text>
          <text x="372" y="208"><tspan fill="#6a7a71">geom </tspan><tspan fontWeight="700">Polygon (面)</tspan></text>
          <text x="372" y="234"><tspan fill="#6a7a71">area </tspan><tspan fontWeight="700" fill="#1f5c45">2,251 m²</tspan></text>
        </g>
        <text x="176" y="324" textAnchor="middle" fontSize="14.5" fontWeight="700" fill="#46594f">空间几何（位置与形状）</text>
        <text x="464" y="324" textAnchor="middle" fontSize="14.5" fontWeight="700" fill="#46594f">属性表中的一行记录</text>
      </>,
    },
  ],
  database: [
    {
      title: 'AND 是交集，OR 是并集',
      body: 'AND 要求落进两圆重叠的小块里；OR 只要沾上任意一个圆就全部放行。',
      svg: <>
        <circle cx="48" cy="54" r="26" fill="#dcebe0" stroke="#1f5c45" strokeWidth="1.5" />
        <circle cx="74" cy="54" r="26" fill="#dcebe0" fillOpacity="0.6" stroke="#1f5c45" strokeWidth="1.5" />
        <path d="M61 32A26 26 0 0 1 61 76A26 26 0 0 1 61 32Z" fill="#1f5c45" opacity="0.72" />
        <text x="61" y="98" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1f5c45">AND 交集</text>
        <circle cx="148" cy="54" r="26" fill="#1f5c45" opacity="0.45" stroke="#1f5c45" strokeWidth="1.5" />
        <circle cx="174" cy="54" r="26" fill="#1f5c45" opacity="0.45" stroke="#1f5c45" strokeWidth="1.5" />
        <text x="161" y="98" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1f5c45">OR 并集</text>
      </>,
    },
  ],
  gnss: [
    {
      title: '表快 1 微秒，每颗星的距离都多算 300 米',
      body: '卫星用原子钟报时，手机用普通石英钟做减法。光 1 微秒能跑 300 米——只要手机表快了 1 微秒，每颗星算出的距离（伪距）都会同步多出 300 米；表慢了则同步少算 300 米。',
      viewBox: '0 0 360 190',
      svg: <>
        <rect x="20" y="24" width="102" height="50" rx="10" fill="#eaf4ee" stroke="#1f5c45" strokeWidth="1.5" />
        <text x="71" y="45" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#1f5c45">卫星原子钟</text>
        <text x="71" y="63" textAnchor="middle" fontSize="10.5" fontFamily="ui-monospace, Consolas, monospace" fill="#2b5241">发: 0 μs</text>

        <line x1="126" y1="49" x2="224" y2="49" stroke="#236b8e" strokeWidth="1.8" strokeDasharray="5 4" />
        <polygon points="224,44.5 233,49 224,53.5" fill="#236b8e" />
        <text x="178" y="39" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#236b8e">真实飞 70,000 μs</text>

        <rect x="236" y="24" width="104" height="50" rx="10" fill="#fdf2ef" stroke="#b3412e" strokeWidth="1.5" />
        <text x="288" y="45" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#9e3422">手机表 (+1 μs)</text>
        <text x="288" y="63" textAnchor="middle" fontSize="10.5" fontFamily="ui-monospace, Consolas, monospace" fill="#9e3422">收: 70,001 μs</text>

        <rect x="26" y="102" width="224" height="28" rx="6" fill="#d9eadf" stroke="#4f856b" strokeWidth="1.3" />
        <text x="138" y="120" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#1f5c45">真实距离</text>
        <rect x="250" y="102" width="84" height="28" rx="6" fill="#f7d8d1" stroke="#b3412e" strokeWidth="1.3" />
        <text x="292" y="120" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#9e3422">+300 m</text>

        <text x="180" y="160" textAnchor="middle" fontSize="11.5" fill="#46594f">同一块手机表出错 → 所有卫星算出的距离同增同减</text>
      </>,
    },
    {
      title: '3 颗星已经交出一点了，为什么还要第 4 颗？',
      body: '手机表不准时，3 颗星的测距球依然能交出一个点，但这个点往往已经漂到半空、沉进地下或偏离你脚下，手机自己却察觉不到。加入第 4 颗星后，它的测距球碰不到这个假点，逼着手机同步扣回钟差 Δt，一举解出 (X, Y, Z, Δt)，位置才真正落回地面上你的脚下。',
      viewBox: '0 0 360 190',
      svg: <>
        <rect x="18" y="18" width="144" height="132" rx="11" fill="#fff" stroke="#d7e1d7" strokeWidth="1.4" />
        <text x="90" y="38" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#9e3422">只用 3 颗星</text>
        <circle cx="66" cy="72" r="23" fill="none" stroke="#1f5c45" strokeWidth="1.4" opacity="0.78" />
        <circle cx="114" cy="72" r="23" fill="none" stroke="#236b8e" strokeWidth="1.4" opacity="0.78" />
        <circle cx="90" cy="101" r="21" fill="none" stroke="#6d5296" strokeWidth="1.4" opacity="0.78" />
        <circle cx="90" cy="80" r="4.5" fill="#b3412e" stroke="#fff" strokeWidth="1.2" />
        <text x="90" y="126" textAnchor="middle" fontSize="10" fontWeight="700" fill="#9e3422">交出了一点，但真的在地面吗？</text>
        <text x="90" y="141" textAnchor="middle" fontSize="9.5" fill="#687a70">表不准时会漂到半空或偏离脚下</text>

        <path d="M170 84H188M183 78L189 84L183 90" fill="none" stroke="#1f5c45" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

        <rect x="196" y="18" width="146" height="132" rx="11" fill="#f3f9f5" stroke="#8fb89f" strokeWidth="1.5" />
        <text x="269" y="38" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#1f5c45">加入第 4 颗星</text>
        <rect x="212" y="51" width="114" height="30" rx="7" fill="#fff" stroke="#c7dbce" />
        <text x="269" y="70" textAnchor="middle" fontSize="12.5" fontWeight="800" fontFamily="ui-monospace, Consolas, monospace" fill="#1f5c45">X · Y · Z · Δt</text>
        <text x="269" y="103" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1f5c45">戳穿假点 · 解出 4 个未知数</text>
        <text x="269" y="122" textAnchor="middle" fontSize="10" fill="#46594f">同步扣回手机钟差 Δt</text>
        <text x="269" y="138" textAnchor="middle" fontSize="10" fill="#46594f">把定位真正拉回你脚下</text>

        <text x="180" y="173" textAnchor="middle" fontSize="10.8" fill="#516158">3 颗星定三维坐标 · 第 4 颗星“对表”并把假点拉回地面</text>
      </>,
    },
  ],
  cartography: [
    {
      title: '一眼看懂的地图四件套',
      body: '标题交代主题，图例翻译符号，比例尺给距离感，指北针定方向——缺了哪件都容易让人看懵。',
      svg: <>
        <rect x="16" y="10" width="188" height="96" rx="7" fill="#fff" stroke="#7aa38c" strokeWidth="1.5" />
        <rect x="26" y="18" width="112" height="16" rx="4" fill="#e7f0e9" />
        <text x="82" y="29" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1f5c45">① 标题：校园绿地分布</text>
        <text x="180" y="29" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1f5c45">② ↑N</text>
        <rect x="26" y="40" width="106" height="44" rx="4" fill="#edf4ee" stroke="#cde0d1" />
        <text x="79" y="66" textAnchor="middle" fontSize="10" fill="#516158">主图区域</text>
        <rect x="138" y="40" width="56" height="44" rx="4" fill="#f7f8f3" stroke="#d6dfd5" />
        <text x="166" y="54" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1f5c45">③ 图例</text>
        <rect x="145" y="60" width="10" height="7" rx="1.5" fill="#3f7a5c" />
        <text x="159" y="67" fontSize="8.5" fill="#46594f">林地</text>
        <rect x="145" y="71" width="10" height="7" rx="1.5" fill="#2676a6" />
        <text x="159" y="78" fontSize="8.5" fill="#46594f">水体</text>
        <line x1="26" y1="96" x2="74" y2="96" stroke="#1f5c45" strokeWidth="2.2" />
        <line x1="26" y1="92" x2="26" y2="99" stroke="#1f5c45" strokeWidth="1.5" />
        <line x1="74" y1="92" x2="74" y2="99" stroke="#1f5c45" strokeWidth="1.5" />
        <text x="82" y="99" fontSize="9.5" fontWeight="700" fill="#46594f">④ 比例尺 0—500 m</text>
      </>,
    },
    {
      title: '把球面摊平的三种思路',
      enTitle: 'Three Ways to Unwrap a Sphere',
      image: assetUrl('/data/illus-proj-surfaces.jpg'),
      alt: '淡彩手绘示意：三个地球仪分别被半透明圆柱、圆锥和极区平面包裹，展示三种地图投影面',
      enAlt: 'Illustration of three globes wrapped in cylindrical, conic, and azimuthal projection surfaces',
      overlay: <>
        <text x="128" y="304" textAnchor="middle" fontSize="18" fontWeight="700" fill="#1f5c45">圆柱投影</text>
        <text x="128" y="328" textAnchor="middle" fontSize="14" fill="#516158">保赤道附近</text>
        <text x="320" y="304" textAnchor="middle" fontSize="18" fontWeight="700" fill="#9a5220">圆锥投影</text>
        <text x="320" y="328" textAnchor="middle" fontSize="14" fill="#516158">保中纬度带</text>
        <text x="510" y="304" textAnchor="middle" fontSize="18" fontWeight="700" fill="#236b8e">方位投影</text>
        <text x="510" y="328" textAnchor="middle" fontSize="14" fill="#516158">保极区中心</text>
      </>,
    },
    {
      title: '为什么手机导航偏爱墨卡托？',
      enTitle: 'Why Mobile Navigation Uses Mercator',
      image: assetUrl('/data/illus-mercator-angles.jpg'),
      alt: '淡彩手绘城市直角街区俯视图：墨绿色导航路线在十字路口呈精准 90 度右转',
      enAlt: 'Top-down city block diagram showing a crisp 90-degree navigation turn',
      overlay: <>
        <path d="M168 202 H190 V180" fill="none" stroke="#b3412e" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="424" y="114" width="188" height="126" rx="14" fill="rgba(255,255,255,0.92)" stroke="#c8d8cc" strokeWidth="1.6" />
        <text x="518" y="148" textAnchor="middle" fontSize="20" fontWeight="800" fill="#1f5c45">90° 等角保真</text>
        <text x="518" y="180" textAnchor="middle" fontSize="14.5" fill="#3a4d42">十字路口永远垂直</text>
        <text x="518" y="206" textAnchor="middle" fontSize="14.5" fill="#516158">正北朝上 · 导航不迷糊</text>
      </>,
    },
  ],
};

export function VisualCards({ id }: { id: string }) {
  const [locale] = useLocale();
  const cards = cardsByCourse[id];
  if (!cards?.length) return null;
  return <section className="visual-cards-section" aria-label={pickText(locale, '延伸图解', 'Visual Guides')}>
    <h2>{pickText(locale, '延伸图解', 'Visual Guides')}</h2>
    <div className="visual-cards-grid">
      {cards.map(card => (
        <article key={card.title} className="visual-card">
          {card.custom ? (
            card.custom
          ) : card.image ? (
            <div className={`visual-card-media${card.transparent ? ' visual-card-media--transparent' : ''}`}>
              <img className="visual-card-img" src={card.image} width="640" height="360" loading="lazy"
                alt={pickText(locale, card.alt ?? card.title, card.enAlt ?? card.enTitle ?? card.alt ?? card.title)} />
              {card.overlay && (
                <svg className="visual-card-overlay" viewBox="0 0 640 360" aria-hidden="true">
                  {card.overlay}
                </svg>
              )}
            </div>
          ) : (
            <svg className="visual-card-svg" viewBox={card.viewBox ?? '0 0 220 116'} aria-hidden="true">{card.svg}</svg>
          )}
          <div className="visual-card-body">
            <h3>{pickText(locale, card.title, card.enTitle ?? card.title)}</h3>
            {card.body && <p>{pickText(locale, card.body, card.enBody ?? card.body)}</p>}
          </div>
        </article>
      ))}
    </div>
  </section>;
}
