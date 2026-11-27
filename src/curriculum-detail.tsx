import { useState } from 'react';
import { ConceptGuide, useObservationChoice } from './concept-guide';
import { conceptLessons } from './concept-lessons';
import { ClipReview, CourseTask } from './course-task';
import { STAGE_META, courseAction, courseById, practiceRoutes } from './curriculum';
import { courseUnits } from './course-plan';

const explanations: Record<string, { title: string; body: string }[]> = {
  survey: [
    { title: '位置、坐标与基准', body: '坐标用一组数值描述位置，但坐标值必须配合坐标参考系统与单位使用。不同参考系统下，同一地点的坐标可以不同。' },
    { title: '距离、高程与高差', body: '水平距离沿水平面测量，斜距沿倾斜测线测量。高程是点相对于约定高程基准的高度；高差是两点高程之差，建筑楼高则描述建筑自身的高度。' },
    { title: '水准测量如何传递高程', body: '已知点高程加后视读数可得仪器视线高程；视线高程减前视读数可得下一点高程。换站时，用同一个转点连接前后两站。' },
    { title: '检查闭合差', body: '水准路线测回已知点时，可以比较计算高程与已知高程，差值称为闭合差。超出适用限差时应检查记录和观测，不能直接把结果当成准确值。' },
  ],
  gnss: [
    { title: '距离如何约束位置', body: '在平面上，知道到一个已知点的距离会得到一条圆周；增加到其他已知点的距离，可以进一步缩小可能位置。实际卫星定位还需要处理三维坐标与其他误差。' },
    { title: '卫星、信号与接收机', body: '接收机利用卫星信号估计距离，并结合卫星位置求解自身位置。接收机时钟误差也是未知量，因此常见单点定位通常需要至少四颗可用卫星的观测。' },
    { title: '卫星分布与误差', body: '可见卫星在天空中的分布会影响定位解对观测误差的敏感程度。建筑遮挡、信号反射和大气等因素也会影响结果；卫星数量多不一定代表位置就准确。' },
  ],
  remote: [
    { title: '遥感影像与像元', body: '遥感传感器记录来自地表和大气的电磁辐射。栅格影像由像元组成，空间分辨率描述像元对应的地面尺度；一个像元也可能混合多种地物。' },
    { title: 'Landsat 7 ETM+ 波段', body: 'Landsat 7 搭载 ETM+ 传感器。波段 1、2、3 分别位于蓝、绿、红光范围，波段 4 为近红外；不同波段可以帮助观察不同地表特征。' },
    { title: '真彩色与标准假彩色', body: '显示器使用红、绿、蓝三个通道。将 ETM+ 波段 3、2、1 分别放入红、绿、蓝通道，可形成真彩色；将波段 4、3、2 放入这三个通道，可形成常见标准假彩色，植被通常呈红色。' },
    { title: '观察颜色，也检查数据', body: '影像颜色会受波段组合和显示拉伸影响。云、阴影、时间、分辨率和数据缺失都会影响判读；不能仅凭一种颜色断定地物类型。' },
  ],
  database: [
    { title: '用记录描述空间对象', body: '空间对象既有位置和形状，也有名称、类别等属性。表中的一条记录可以对应一个设施；几何字段保存其位置，坐标参考系统说明坐标如何解释。' },
    { title: '设计设施数据', body: '先明确需要回答的问题，再确定字段和类型。例如设施可以包含唯一编号、名称、类别和位置。编号用于区分对象，字段约束可以减少缺失或不合理的数据。' },
    { title: '属性与空间条件', body: '属性查询根据字段值筛选记录；空间查询根据距离、包含或相交等关系筛选。组合条件时，需要明确同时满足还是满足其中任意一个，并注意距离单位和边界。' },
    { title: '检查查询结果', body: '查看结果数量、对象名称和地图位置，确认没有漏选或误选。数据缺失、坐标参考系统不一致和条件错误都可能让结果看起来合理却不可靠。' },
  ],
  software: [
    { title: '管理工程与数据', body: '工程组织地图、图层和分析结果。开始前确认数据来源与坐标，保存后重新打开检查，避免把图层列表误认为原始数据本身。' },
    { title: '表达与筛选', body: '图层顺序、符号和可见性共同影响地图表达。通过属性表和查询筛选对象时，检查条件、图层和选中记录是否一致。' },
    { title: '分析与成果检查', body: '空间分析需要核对输入图层、参数、单位及输出。完成后检查结果位置和范围，并保存工程，让其他人能够理解和复查。' },
  ],
  web3d: [
    { title: '从二维到三维', body: '三维场景在平面位置之外加入高程或建筑高度。改变视角可以帮助观察空间关系，但遮挡与透视也会影响判断。' },
    { title: '数字高程模型', body: '数字高程模型（DEM）用离散数据表达地表高程。栅格 DEM 的每个像元记录一个高程值；像元大小与数据质量会影响能够辨认的地形细节。' },
    { title: '坡度与坡向', body: '坡度描述地表的倾斜程度；坡向一般表示坡面最陡下降方向。平坦地区的坡向缺乏明确意义，靠近边界和缺失值处的结果也需要谨慎解释。' },
    { title: '山谷与山脊', body: '山谷一般沿相对低洼处延伸，山脊沿相对高处延伸。结合高程、等高线和坡面形态观察，比仅凭某一个坡向值判断更可靠。' },
  ],
  cartography: [
    { title: '地图要回答什么问题？', body: '先想清楚地图的读者和用途，再选择需要表达的地物。同一座校园可以用一张地图展示道路，另一张突出急救设施。' },
    { title: '用符号区分类别', body: '地图通过点、线、面及其形状、颜色等视觉变量表达地物。不同类别的符号应容易区分，并在图例中说明。' },
    { title: '用分级表达数值', body: '把数值分组并用有顺序的颜色表达大小，可以帮助读者比较地区；分级方法和边界不同，地图呈现也可能不同。' },
    { title: '阅读完整的地图', body: '标题说明主题，图例解释符号，比例尺帮助理解距离，数据来源和日期有助于判断内容。地图要素应根据用途选择，不必机械套用同一种版式。' },
  ],
  gis: [
    { title: 'GIS 回答什么问题？', body: '地理信息系统把位置与描述对象的信息组织在一起，用地图和空间计算回答“在哪里”“有什么”和“它们有什么关系”等问题。' },
    { title: '点、线、面与图层', body: '设施可以用点表示，道路可以用线表示，建筑轮廓可以用面表示。表达方式取决于问题和地图尺度；同类对象通常组织在同一图层。' },
    { title: '位置与属性', body: '位置描述对象在哪里，属性描述名称、类别等信息。地图上的一个建筑面与属性表中的一条记录对应；选择记录可以帮助定位对象。' },
    { title: '叠加和测量', body: '将建筑、道路和设施图层叠加，可以分析它们之间的关系。计算面积时要注意坐标、测量方法与单位；占地面积不等于所有楼层面积之和。' },
  ],
  analysis: [
    { title: '从问题到空间分析', body: '先明确要回答的问题、输入数据和结果的用途，再选择空间操作。例如，先确定设施位置和距离阈值，才能讨论一定范围内有哪些道路。' },
    { title: '距离与缓冲区', body: '缓冲区表示距离某个对象不超过指定距离的区域。点的缓冲区可以近似表现为圆形范围；结果依赖距离单位、坐标和计算方法。' },
    { title: '用裁剪限定范围', body: '裁剪把输入要素限制在边界内。例如，道路穿过缓冲区边界时，结果只保留边界内的部分；原道路图层仍然存在。' },
    { title: '覆盖不等于可达', body: '直线距离范围不能说明人们沿道路需要走多远或花多久。要评价步行可达性，还需要路网连接、通行条件等数据。' },
  ],
};

const relatedPractice: Record<string, [string, string]> = {
  programming: ['development', '到 GIS 设计与开发体验查询流程'],
  structures: ['web3d', '到三维／网络 GIS 比较路线'],
  '3s': ['remote', '到遥感原理与图像处理体验影像判读'],
};

function BuildingComparison({ step }: { step: number }) {
  const [active, setActive] = useObservationChoice(step, step === 2 ? 1 : 0);
  const buildings = [
    { name: 'Walker Hall', area: '2,251', x: '15.7%', y: '60.7%', style: 'walker' },
    { name: 'Olson Hall', area: '1,935', x: '89%', y: '37.7%', style: 'olson' },
  ];
  return <section className="study-state">
    <div className="visual-explainer">
      <figure className="case-map">
        <div className="campus-symbol-map">
          <img className="case-thumbnail" src="/data/building-area-preview.svg" width="360" height="146" alt="校园建筑轮廓，橙色为 Walker Hall，紫色为 Olson Hall" />
          {buildings.map((building, index) => <button key={building.name} type="button" className="map-feature"
            aria-label={`在地图选中 ${building.name}`} aria-pressed={index === active}
            style={{ left: building.x, top: building.y }} onClick={() => setActive(index)}>
            {index === active && <i key={`${building.name}-${step}`} className={`feature-pulse ${building.style}`} aria-hidden="true" />}
          </button>)}
        </div>
        <figcaption>校园地物 © OpenStreetMap 贡献者</figcaption>
      </figure>
      <table className="study-table building-records">
        <caption>对应的建筑属性与轮廓面积</caption>
        <thead><tr><th scope="col">名称（name）</th><th scope="col">面积约（m²）</th></tr></thead>
        <tbody>{buildings.map((building, index) => <tr key={building.name} className={step > 0 && step < 3 && index === active ? 'study-active' : ''}>
          <th scope="row"><button className="text-button" aria-pressed={index === active} onClick={() => setActive(index)}>
            <span className={`building-swatch ${building.style}`} />{building.name}</button></th><td className={step === 3 ? 'study-active' : undefined}>{building.area}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p aria-live="polite">地图当前选中 {buildings[active].name}，轮廓占地约 {buildings[active].area} m²。</p>
    <p>RustGIS 的 <code>area_km2</code> 以平方千米记录面积，乘以 1,000,000 可换算为平方米。</p>
  </section>;
}

function SymbolComparison({ step }: { step: number }) {
  const [emphasis, setEmphasis] = useObservationChoice(step, step > 0);
  const [focusKey, setFocusKey] = useState<'aed' | 'trail' | null>(null);
  return <figure className="case-map symbol-comparison">
    <div className="study-controls" role="group" aria-label="校园地图符号对照">
      <button className="button compact" aria-pressed={!emphasis} onClick={() => setEmphasis(false)}>统一灰度</button>
      <button className="button compact" aria-pressed={emphasis} onClick={() => setEmphasis(true)}>突出 AED 与步道</button>
    </div>
    <div className={step === 3 ? 'cartography-paper cartography-paper-enter' : undefined}>
      {step === 3 && <div className="cartography-paper-title"><strong>校园 AED 与步道</strong><span aria-label="指北针">↑ 北</span></div>}
      <img className={`case-thumbnail${emphasis ? '' : ' grayscale-map'}`} src="/data/aed-preview.svg" width="360" height="146" alt="同一幅校园步道和教学 AED 地图" />
      {step >= 2 && <div className="cartography-key" aria-label="图例">
        <span className={focusKey === 'aed' ? 'is-highlighted' : undefined} tabIndex={0}
          onMouseEnter={() => setFocusKey('aed')} onMouseLeave={() => setFocusKey(null)}
          onFocus={() => setFocusKey('aed')} onBlur={() => setFocusKey(null)}><i className="aed-key" />教学 AED</span>
        <span className={focusKey === 'trail' ? 'is-highlighted' : undefined} tabIndex={0}
          onMouseEnter={() => setFocusKey('trail')} onMouseLeave={() => setFocusKey(null)}
          onFocus={() => setFocusKey('trail')} onBlur={() => setFocusKey(null)}><i className="trail-key" />缓冲范围内步道</span>
      </div>}
      {step === 3 && <small>布局示意 · 比例尺在 RustGIS 中随地图范围设置</small>}
    </div>
    <figcaption aria-live="polite">{emphasis ? '红点是教学 AED，绿色线段是缓冲范围内的校园步道。' : '灰度地图中，AED 点较难与道路交点区分。'} 校园地物 © OpenStreetMap 贡献者</figcaption>
  </figure>;
}

export default function CurriculumDetail({ id }: { id: string }) {
  const course = courseById(id);
  if (!course) {
    return <main className="layout course-detail">
      <a className="back" href="#/">← 课程路线</a>
      <div className="detail-missing">
        <h1>没有找到这门课程</h1>
        <p>课程可能已调整链接。回到课程路线重新选择。</p>
        <a className="button" href="#/">返回课程路线</a>
      </div>
    </main>;
  }
  const prerequisites = course.prerequisites.map((item) => courseById(item)).filter((item): item is NonNullable<typeof item> => !!item);
  const action = courseAction(course);
  const practice = practiceRoutes[id];
  return <main className="layout course-detail">
    <a className="back" href="#/">← 课程路线</a>
    <header className="detail-head">
      <div className="detail-meta">
        <span>{course.stage} · {STAGE_META[course.stage].en}</span>
        <span className={`status-chip status-${course.status}`}>{action.status}</span>
      </div>
      <h1>{course.name}</h1>
      <p className="detail-en">{course.en}</p>
      <p className="detail-summary">{course.summary}</p>
      <p>{action.device}</p>
      <div className="study-controls">
        {id === 'earth' && <a className="button" href="#/projection">打开投影对照</a>}
        {practice ? <a className="button primary" href={practice}>进入 RustGIS 实操（电脑）</a> :
          action.status === '可自练' && <button className="button" onClick={() => document.getElementById('course-task')?.focus()}>查看概念演示</button>}
      </div>
    </header>

    <div className={conceptLessons[id] && id !== 'earth' ? 'lesson-reading guided-reading' : 'lesson-reading'}>
      <section className="detail-main">
        {action.status === "可自练" && <section id="course-task" tabIndex={-1}><CourseTask key={id} id={id} practice={practice} /></section>}
        {['gis', 'analysis', 'cartography'].includes(id) && <section>
          <h2>{conceptLessons[id].question}</h2>
          <ConceptGuide key={id} steps={conceptLessons[id].steps} practice={practice}>{step =>
            id === 'gis' ? <BuildingComparison step={step} /> :
            id === 'analysis' ? <ClipReview step={step} /> : <SymbolComparison step={step} />
          }</ConceptGuide>
          {id === 'analysis' && <p><a href="#/cartography/lab/aed">用分析成果制作校园图 →</a></p>}
        </section>}
        {(explanations[id] || courseUnits[id]) && <details className="course-topics course-unit-details">
          <summary>{conceptLessons[id] ? '拓展阅读' : '各主题学习内容'}</summary>
          {explanations[id]?.map(section => <article key={section.title}><h3>{section.title}</h3><p>{section.body}</p></article>)}
          {!!courseUnits[id]?.length && <details className="course-unit-details course-units">
            <summary>{explanations[id] ? '查看各主题的练习与实践方向' : '查看各主题学习内容'}</summary>
            {courseUnits[id].map(unit => <article key={unit.title}><h3>{unit.title}</h3>
              {!explanations[id] && <p>{unit.goal} {unit.explanation}</p>}
              <p>{unit.practice}</p></article>)}
          </details>}
          {!practice && courseUnits[id]?.some(unit => unit.paper) && <details className="course-unit-details">
            <summary>纸面练习（待审）</summary>
            {courseUnits[id].map(unit => unit.paper && <article key={unit.title}><h3>{unit.title}</h3>
              <p>{unit.paper.task}</p><details><summary>查看参考要点</summary><p>{unit.paper.reference}</p></details></article>)}
          </details>}
        </details>}
        {id === 'cartography' && <section className="map-examples"><h2>地图实例</h2><p>观察地图的目的、符号和图例，再比较不同地图的表达方式。</p><ul>
          <li><a href="https://wellcomecollection.org/works/dx4prdbj" target="_blank" rel="noreferrer">John Snow 霍乱分布图</a>
            找出病例集中在哪些街道，并观察这些街道与水泵的位置关系。来源：Wellcome Collection，Public Domain Mark。</li>
          <li><a href="https://www.nps.gov/yose/planyourvisit/upload/campgroundmap2013.jpg" target="_blank" rel="noreferrer">优胜美地国家公园露营地图</a>
            选一个营地，顺着道路找出如何到达，再用图例核对营地符号。来源：美国国家公园管理局。</li>
          <li><a href="https://mzj.beijing.gov.cn/attach/0/a1750b0e6cd940009ddb67405ea17b94.pdf" target="_blank" rel="noreferrer">北京市行政区域界线基础地理底图</a>
            选一个相邻区，沿行政界线找出穿过界线的道路，再核对图例。来源：北京市规划和自然资源委员会、北京市民政局；审图号：京 S（2023）063 号。</li>
        </ul><h2>成图评阅</h2><p>以第一次到校园的访客为读者。在 RustGIS 完成一张 A4 校园图，再对照下面的要点检查成图。</p>
          <p className="visual-note">从访客角度检查。AED 要容易找到，步道符号要与图例对应，标题、比例尺和指北针要清楚，重要地物要完整露出。</p>
          <p>请同学独立指出 AED，再根据图例辨认一段步道。记下对方停顿的位置，改图后请对方再找一次。</p>
        </section>}
        {id === 'cartography' && <p><a href="#/cartography/lab/aed">用本机 AED 分析成果制图</a> · <a href="#/curriculum/software">进入工程复核</a></p>}
        <h2 id={action.status === "课程介绍" ? "course-task" : undefined} tabIndex={-1}>学习目标</h2>
        <ul className="goal-list">{course.goals.slice(0, 3).map((goal) => <li key={goal}>{goal}</li>)}</ul>

        {relatedPractice[id] && <p>这门课提供课程介绍。<a href={`#/curriculum/${relatedPractice[id][0]}`}>{relatedPractice[id][1]} →</a></p>}
        <h2>建议先修</h2>
        {prerequisites.length
          ? <ul className="prereq-list">{prerequisites.map((item) => <li key={item.id}>
            <a href={`#/curriculum/${item.id}`}>{item.name}</a>
            <span>{courseAction(item).status}</span>
          </li>)}</ul>
          : <p className="detail-plain">无</p>}
      </section>

    </div>
  </main>;
}
