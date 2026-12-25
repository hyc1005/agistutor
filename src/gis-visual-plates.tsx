import { useState } from 'react';
import { EditorialPlate } from './ui/EditorialPlate';

/** 延伸图解 1：矢量点线面与属性绑定 */
export function VectorAttrPlate() {
  const [focus, setFocus] = useState<'point' | 'line' | 'polygon'>('polygon');

  return (
    <EditorialPlate
      title="矢量不是图片：几何与属性表一行绑定"
      summary="点、线、面各管一类地物；地图上点一下，属性表立刻定位同一对象。"
      className="gis-vector-attr-plate"
      bar={
        <div className="gis-ext-bar" role="group" aria-label="切换几何类型">
          {(
            [
              ['point', '点 · AED'],
              ['line', '线 · 步道'],
              ['polygon', '面 · 建筑'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="button compact"
              aria-pressed={focus === id}
              onClick={() => setFocus(id)}
            >
              {label}
            </button>
          ))}
        </div>
      }
      media={
        <svg
          className="gis-ext-svg"
          viewBox="0 0 640 360"
          role="img"
          aria-label="左侧校园矢量几何，右侧属性表与选中要素高亮绑定"
        >
          <defs>
            <pattern id="gisExtGrid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="var(--line)" strokeWidth="0.6" opacity="0.5" />
            </pattern>
          </defs>
          <rect width="640" height="360" fill="var(--panel)" />
          <rect x="24" y="28" width="300" height="304" rx="12" fill="url(#gisExtGrid)" stroke="var(--line)" />
          <text x="40" y="52" fontSize="14" fontWeight="700" fill="var(--gis-muted, #5b6b66)">
            地图视图
          </text>

          <rect
            x="70"
            y="110"
            width="110"
            height="72"
            rx="6"
            fill="var(--gis-fill, rgba(15,118,110,.12))"
            stroke="var(--gis-teal, #0f766e)"
            strokeWidth={focus === 'polygon' ? 3 : 1.4}
            opacity={focus === 'polygon' ? 1 : 0.35}
          />
          <path
            d="M 55 200 L 160 200 L 220 250 L 300 250"
            fill="none"
            stroke="var(--gis-amber, #b45309)"
            strokeWidth={focus === 'line' ? 4 : 2}
            strokeLinecap="round"
            opacity={focus === 'line' ? 1 : 0.35}
          />
          <circle
            cx="250"
            cy="120"
            r={focus === 'point' ? 9 : 6}
            fill="var(--gis-rose, #be123c)"
            opacity={focus === 'point' ? 1 : 0.4}
          />

          <rect x="352" y="28" width="264" height="304" rx="12" fill="var(--panel)" stroke="var(--line)" />
          <text x="368" y="52" fontSize="14" fontWeight="700" fill="var(--gis-muted, #5b6b66)">
            属性表
          </text>
          <text x="368" y="84" fontSize="13" fill="var(--ink)">
            ID
          </text>
          <text x="420" y="84" fontSize="13" fill="var(--ink)">
            名称
          </text>
          <text x="520" y="84" fontSize="13" fill="var(--ink)">
            类型
          </text>
          <line x1="368" y1="94" x2="592" y2="94" stroke="var(--line)" />

          {(
            [
              ['P2', '食堂 AED', '点', 'point'],
              ['L1', '主干步道', '线', 'line'],
              ['B1', '图书馆', '面', 'polygon'],
            ] as const
          ).map(([id, name, kind, key], i) => {
            const active = focus === key;
            const y = 120 + i * 48;
            return (
              <g key={id}>
                <rect
                  x="360"
                  y={y - 22}
                  width="248"
                  height="40"
                  rx="8"
                  fill={active ? 'var(--gis-fill, rgba(15,118,110,.12))' : 'transparent'}
                  stroke={active ? 'var(--gis-teal, #0f766e)' : 'transparent'}
                  strokeWidth="1.6"
                />
                <text x="368" y={y} fontSize="13" fontWeight={active ? 700 : 500} fill="var(--ink)">
                  {id}
                </text>
                <text x="420" y={y} fontSize="13" fontWeight={active ? 700 : 500} fill="var(--ink)">
                  {name}
                </text>
                <text x="520" y={y} fontSize="13" fill="var(--gis-muted, #5b6b66)">
                  {kind}
                </text>
              </g>
            );
          })}
        </svg>
      }
    />
  );
}

/** 延伸图解 2：查询与叠加流程 */
export function QueryOverlayPlate() {
  const [step, setStep] = useState(0);
  const steps = ['属性筛选', '空间谓词', '图层叠加求交', '得到结果集'] as const;

  return (
    <EditorialPlate
      title="从条件到结果：查询与叠加怎么串起来"
      summary="先属性、再空间关系，需要“同时满足”时再叠加求交，结果集才可解释、可复现。"
      className="gis-query-overlay-plate"
      bar={
        <div className="gis-ext-bar" role="group" aria-label="流程步骤">
          {steps.map((label, i) => (
            <button
              key={label}
              type="button"
              className="button compact"
              aria-pressed={step === i}
              onClick={() => setStep(i)}
            >
              {i + 1}. {label}
            </button>
          ))}
        </div>
      }
      media={
        <svg
          className="gis-ext-svg"
          viewBox="0 0 640 360"
          role="img"
          aria-label="属性筛选、空间谓词、叠加求交到结果集的四步流程图"
        >
          <rect width="640" height="360" fill="var(--panel)" />
          {[
            { x: 36, title: '属性', body: '面积 ≥ 2000' },
            { x: 186, title: '空间', body: 'Within 南区' },
            { x: 336, title: '叠加', body: '用地 ∩ 积水' },
            { x: 486, title: '结果', body: '可制图对象' },
          ].map((card, i) => {
            const active = step === i;
            const done = step > i;
            return (
              <g key={card.title} opacity={active || done ? 1 : 0.4}>
                <rect
                  x={card.x}
                  y="110"
                  width="120"
                  height="120"
                  rx="14"
                  fill={active ? 'var(--gis-fill, rgba(15,118,110,.12))' : 'var(--panel)'}
                  stroke={active ? 'var(--gis-teal, #0f766e)' : 'var(--line)'}
                  strokeWidth={active ? 2.4 : 1.2}
                />
                <text x={card.x + 60} y="158" textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--ink)">
                  {card.title}
                </text>
                <text x={card.x + 60} y="186" textAnchor="middle" fontSize="13" fill="var(--gis-muted, #5b6b66)">
                  {card.body}
                </text>
                {i < 3 && (
                  <path
                    d={`M ${card.x + 128} 170 L ${card.x + 142} 170`}
                    stroke="var(--gis-teal, #0f766e)"
                    strokeWidth="2"
                    markerEnd="url(#gisArrow)"
                  />
                )}
              </g>
            );
          })}
          <defs>
            <marker id="gisArrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="var(--gis-teal, #0f766e)" />
            </marker>
          </defs>
          <text x="320" y="300" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--ink)">
            {steps[step]}
          </text>
          <text x="320" y="324" textAnchor="middle" fontSize="13" fill="var(--gis-muted, #5b6b66)">
            {step === 0
              ? '用字段条件缩小候选集'
              : step === 1
                ? '用 Within / Intersects / 邻近限定空间范围'
                : step === 2
                  ? '多图层求交，保留同时满足的区域'
                  : '结果带几何与属性，可制图、可入库、可复现'}
          </text>
        </svg>
      }
    />
  );
}
