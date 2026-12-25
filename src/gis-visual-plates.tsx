import { useState } from 'react';
import { EditorialPlate } from './ui/EditorialPlate';
import {
  CampusBuildingShape,
  CampusDiorama,
  CampusDot,
  CampusPath,
} from './gis-campus-scene';

const BUILDINGS = [
  { id: 'B1', name: '图书馆', x: 72, y: 58, w: 78, h: 52 },
  { id: 'B2', name: '教学楼 A', x: 188, y: 96, w: 64, h: 44 },
  { id: 'B3', name: '食堂', x: 292, y: 148, w: 70, h: 40 },
  { id: 'B4', name: '宿舍楼', x: 98, y: 168, w: 56, h: 48 },
  { id: 'B5', name: '实验楼', x: 250, y: 48, w: 60, h: 36 },
] as const;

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
        <div className="gis-ext-scene">
          <CampusDiorama
            meterValue={focus === 'point' ? '点' : focus === 'line' ? '线' : '面'}
            meterLabel={focus === 'point' ? 'AED · 离散位置' : focus === 'line' ? '步道 · 走向连通' : '建筑 · 占地范围'}
            caption="几何与属性表同一行绑定"
            overlay={
              <div className="gis-sheet gis-sheet--plate">
                <table>
                  <caption>属性表</caption>
                  <thead>
                    <tr><th>ID</th><th>名称</th><th>类型</th></tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        ['P2', '食堂 AED', '点', 'point'],
                        ['L1', '主干步道', '线', 'line'],
                        ['B1', '图书馆', '面', 'polygon'],
                      ] as const
                    ).map(([id, name, kind, key]) => (
                      <tr key={id} className={focus === key ? 'is-hit' : undefined}>
                        <td>{id}</td>
                        <td>{name}</td>
                        <td>{kind}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            }
          >
            <CampusPath d="M 34 124 L 171 124 L 188 146 L 366 146" stroke="var(--gis-amber)" width={focus === 'line' ? 8 : 3} opacity={focus === 'line' ? 1 : 0.35} />
            {BUILDINGS.map((b) => (
              <CampusBuildingShape
                key={b.id}
                b={b}
                label={undefined}
                stroke={focus === 'polygon' && b.id === 'B1' ? 'var(--gis-teal)' : undefined}
                strokeWidth={focus === 'polygon' && b.id === 'B1' ? 2.8 : 1}
                opacity={focus === 'polygon' ? 1 : 0.72}
              />
            ))}
            <CampusDot x={310} y={168} r={focus === 'point' ? 7 : 4} fill="var(--gis-rose)" ring={focus === 'point'} />
          </CampusDiorama>
        </div>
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
        <div className="gis-ext-scene">
          <CampusDiorama
            meterValue={String(step + 1)}
            meterUnit=" / 4"
            meterLabel={steps[step]}
            caption={
              step === 0
                ? '用字段条件缩小候选集'
                : step === 1
                  ? '用 Within / Intersects / 邻近限定空间范围'
                  : step === 2
                    ? '多图层求交，保留同时满足的区域'
                    : '结果带几何与属性，可制图、可入库、可复现'
            }
          >
            {BUILDINGS.map((b) => {
              const attr = b.id !== 'B5';
              const spatial = b.id === 'B3' || b.id === 'B4';
              const overlay = b.id === 'B2';
              const on =
                step === 0 ? attr : step === 1 ? spatial : step >= 2 ? overlay : false;
              return (
                <CampusBuildingShape
                  key={b.id}
                  b={b}
                  label={undefined}
                  sub={undefined}
                  stroke={on ? 'var(--gis-teal)' : undefined}
                  strokeWidth={on ? 2.6 : 1}
                  opacity={on ? 1 : 0.55}
                />
              );
            })}
          </CampusDiorama>
        </div>
      }
    />
  );
}
