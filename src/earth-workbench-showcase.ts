import type { WorkbenchCourse } from './workbench-course.ts';

export const EARTH_WORKBENCH_SHOWCASE_ID = 'showcase-earth-workbench';

/**
 * 以《地球科学概论》建设的标准工作台自定义课程官方样板。
 * 完整示范了 AGISTutor 内置课程的 4 大核心交互原语：
 * - 01 节：分段按钮组（SegmentedButtons）→ 板块边界四类剖面切换
 * - 02 节：精密游标滑条（TactileSlider）→ 震源深度 10–650 km 连续调节与贝尼奥夫带联动
 * - 03 节：项目同款下拉框（CustomSelect）→ 地球内部四圈层与 P/S 波传播切换
 * - 04 节：定量柱状对比舞台 + 分段按钮 → 造山高度与板块速率对照
 * - 05 节：单题专注自测（ExercismQuiz）+ 底部概念速查手风琴（UiDisclosure）
 */
export const earthWorkbenchShowcase: WorkbenchCourse = {
  schemaVersion: 2,
  kind: 'workbench',
  id: EARTH_WORKBENCH_SHOWCASE_ID,
  title: '地球科学概论 · 板块、深震与地球内部（工作台示范）',
  subtitle: '以内置《地球科学概论》同款锁高双栏工作台构建的自定义课程示范：一次看全分段按钮、下拉框、精密滑条、定量对比与单题自测。',
  attribution: '基于 Bird (2003) PB2002 板块边界、USGS 2025 地震目录与 PREM 地球内部模型整理，供自定义建课示范与复制改写。',
  chapters: [
    {
      id: 'wb-plate-regimes',
      code: '01',
      title: '板块边界',
      exhibitTitle: '四类板块边界构造剖面',
      exhibitMeta: '分段按钮 · 实时剖面联动',
      question: '同样是板块交界处，为什么有的地方隆起珠峰，有的地方陷落万米海沟？',
      missionPrompt: '点击下方按钮切换不同边界类型，对比地貌形态与最大震源深度。',
      missionDoneLabel: '已完成板块边界类型对比',
      control: {
        kind: 'buttons',
        label: '切换板块边界类型（分段按钮示范）',
        options: [
          { id: 'subduction', label: '洋陆俯冲' },
          { id: 'collision', label: '陆陆碰撞' },
          { id: 'ridge', label: '大洋中脊' },
          { id: 'transform', label: '转换断层' },
        ],
      },
      states: [
        {
          id: 'subduction',
          title: '洋壳俯冲：海沟、火山弧与深源地震',
          tag: '汇聚边界 · 俯冲',
          conclusion: '致密而冷的洋壳斜插进入软流圈，拉出深达 10 km 的海沟；脱水引发地幔部分熔融形成岛弧火山，并沿俯冲板片产生深达 660 km 的深源地震。',
          metrics: [
            { label: '典型收敛速率', value: '7–9 cm/yr' },
            { label: '最大震源深度', value: '~660 km' },
            { label: '代表地貌', value: '马里亚纳海沟' },
          ],
          visual: { kind: 'diagram', preset: 'subduction' },
          meter: { label: '震源上限', value: '660 km' },
          footerNote: '控件示范：SegmentedButtons（默认分段按钮组）驱动左侧 SVG 剖面与右侧三项指标同步更新',
        },
        {
          id: 'collision',
          title: '陆陆碰撞：地壳加倍与高原隆升',
          tag: '汇聚边界 · 造山',
          conclusion: '两块轻质大陆岩石圈迎头相撞（印度板块 vs 欧亚板块），谁都难以沉入地幔，只能逆冲叠覆使地壳加厚至 70 km，托起青藏高原与喜马拉雅山脉。',
          metrics: [
            { label: '汇聚速率', value: '4.5 cm/yr' },
            { label: '地壳厚度', value: '~70 km' },
            { label: '代表地貌', value: '喜马拉雅造山带' },
          ],
          visual: { kind: 'diagram', preset: 'collision' },
          meter: { label: '高原均高', value: '4,500 m' },
          footerNote: '陆陆碰撞带以浅—中源强震为主，几乎没有 > 300 km 的超深源地震',
        },
        {
          id: 'ridge',
          title: '大洋中脊：地幔上涌与新洋壳诞生',
          tag: '离散边界 · 拉张',
          conclusion: '板块相背分离，减压熔融的玄武质岩浆沿裂谷涌出冷却，像传送带一样向两侧推开新洋壳。因岩石圈极薄且炙热，地震几乎全浅于 15 km。',
          metrics: [
            { label: '扩张半速率', value: '1.2–7 cm/yr' },
            { label: '典型震源深度', value: '10–15 km' },
            { label: '代表地貌', value: '大西洋中脊' },
          ],
          visual: { kind: 'diagram', preset: 'ridge' },
          meter: { label: '震源深度', value: '10 km' },
          footerNote: '地球 70% 以上的洋壳都在大洋中脊新生，洋底岩石年龄极少超过 2 亿年',
        },
        {
          id: 'transform',
          title: '转换断层：水平错动而不增减地壳',
          tag: '剪切边界 · 走滑',
          conclusion: '两侧板块沿近垂直断层面水平擦肩而过（如圣安德烈亚斯断层、北安纳托利亚断层），既不产生新洋壳也不消亡旧洋壳，但锁固段破裂可诱发浅源破坏性强震。',
          metrics: [
            { label: '走滑速率', value: '2–5 cm/yr' },
            { label: '典型震源深度', value: '5–20 km' },
            { label: '代表断层', value: '圣安德烈亚斯' },
          ],
          visual: { kind: 'diagram', preset: 'transform' },
          meter: { label: '断层性质', value: '纯走滑' },
          footerNote: '走滑断裂常位于人口密集陆缘，浅源地震地表加速度极高',
        },
      ],
    },
    {
      id: 'wb-quake-depth',
      code: '02',
      title: '深源地震',
      exhibitTitle: '俯冲板片与贝尼奥夫带深度剖面',
      exhibitMeta: '精密滑条 · 连续深度响应',
      question: '地幔深处高温高压，岩石本该像太妃糖一样塑性流动，为什么 600 km 深处还能发生脆性地震？',
      missionPrompt: '拖动下方精密滑条（10–650 km），观察震源深度指示线在俯冲板片中的位置变化。',
      missionDoneLabel: '已探索浅源、中源与深源地震区间',
      control: {
        kind: 'slider',
        label: '调节震源深度（TactileSlider 精密滑条示范）',
        min: 10,
        max: 650,
        step: 10,
        unit: 'km',
        defaultValue: 35,
        stops: [
          { max: 70, stateId: 'shallow', badge: '浅源 < 70 km' },
          { max: 300, stateId: 'intermediate', badge: '中源 70–300 km' },
          { max: 650, stateId: 'deep', badge: '深源 > 300 km' },
        ],
      },
      states: [
        {
          id: 'shallow',
          title: '浅源地震（< 70 km）：占全球 85% 以上',
          tag: '脆性岩石圈破裂',
          conclusion: '在 0–70 km 深度，地壳与岩石圈顶部温度较低、呈刚性脆性，所有三类板块边界都会发生浅源地震；海沟巨型逆冲带可孕育 M8–9 级海啸地震。',
          metrics: [
            { label: 'USGS 2025 占比', value: '85.6%' },
            { label: '2025 最大震级', value: 'M8.8 堪察加' },
            { label: '边界分布', value: '全边界皆有' },
          ],
          visual: { kind: 'diagram', preset: 'depth-profile', depthKm: 35 },
          meter: { label: '深度带', value: '浅源' },
          footerNote: '控件示范：TactileSlider 自动把连续数值分段映射到对应教学结论与剖面高度',
        },
        {
          id: 'intermediate',
          title: '中源地震（70–300 km）：脱水致脆机制',
          tag: '俯冲板片内部',
          conclusion: '超过 70 km 后大洋中脊与转换断层已不再发震，唯有冷俯冲板片内部因含水矿物（蛇纹石等）高压脱水降低有效正应力，继续诱发中源地震。',
          metrics: [
            { label: 'USGS 2025 占比', value: '11.8%' },
            { label: '发震环境', value: '冷俯冲板片' },
            { label: '主导机理', value: '脱水脆化' },
          ],
          visual: { kind: 'diagram', preset: 'depth-profile', depthKm: 180 },
          meter: { label: '深度带', value: '中源' },
          footerNote: '沿着倾斜排列的震源点，科学家画出了俯冲板片的几何轨迹——贝尼奥夫带',
        },
        {
          id: 'deep',
          title: '深源地震（300–660 km）：橄榄石相变失稳',
          tag: '地幔过渡带',
          conclusion: '在 410–660 km 过渡带，冷板片核心的橄榄石向尖晶石高压相变时引发剪切失稳；一旦越过 660 km 下地幔边界，全球几乎不再记录到地震。',
          metrics: [
            { label: 'USGS 2025 占比', value: '2.6%' },
            { label: '最大观测深度', value: '648.3 km' },
            { label: '关键边界', value: '660 km 间断面' },
          ],
          visual: { kind: 'diagram', preset: 'depth-profile', depthKm: 520 },
          meter: { label: '深度带', value: '深源' },
          footerNote: '深源地震是“板块真的俯冲进了深部地幔”最直接的地球物理铁证',
        },
      ],
    },
    {
      id: 'wb-earth-interior',
      code: '03',
      title: '内部圈层',
      exhibitTitle: '地球内部圈层与 P/S 地震波透视',
      exhibitMeta: '定制下拉框 · 圈层透视',
      question: '人类钻井最深只有 12.2 km，我们怎么知道 2,900 km 深处的外核是液态铁镍？',
      missionPrompt: '打开下方下拉框依次查看四个圈层，注意液态外核对横波（S 波）的完全阻断。',
      missionDoneLabel: '已完成地球内部四圈层透视',
      control: {
        kind: 'select',
        label: '选择地球内部圈层（CustomSelect 下拉框示范）',
        options: [
          { id: 'crust', label: '地壳（Crust）', meta: '0–35 km · 固态硅酸盐' },
          { id: 'mantle', label: '地幔（Mantle）', meta: '35–2,891 km · 固态对流' },
          { id: 'outer-core', label: '液态外核（Outer Core）', meta: '2,891–5,150 km · 液态铁镍' },
          { id: 'inner-core', label: '固态内核（Inner Core）', meta: '5,150–6,371 km · 固态铁镍' },
        ],
      },
      states: [
        {
          id: 'crust',
          title: '地壳：薄如蛋壳，分洋壳与陆壳',
          tag: '莫霍面之上',
          conclusion: '地壳体积不到地球 1%。大洋地壳薄而重（玄武岩为主，厚 6–8 km），大陆地壳厚而轻（花岗岩为主，厚 30–70 km），底界以莫霍面波速突增为标志。',
          metrics: [
            { label: '深度范围', value: '0–35 km' },
            { label: 'P 波速度', value: '6.0–6.8 km/s' },
            { label: 'S 波传播', value: '可通过' },
          ],
          visual: { kind: 'diagram', preset: 'earth-layers', focus: 'crust' },
          meter: { label: '状态', value: '固态' },
          footerNote: '控件示范：CustomSelect 项目同款下拉框，自带键盘导航与右侧附属标签',
        },
        {
          id: 'mantle',
          title: '地幔：占地球 84% 体积的固态热引擎',
          tag: '莫霍面 → 古登堡面',
          conclusion: '地幔并非“一锅液态岩浆”，而是高温高压下的固态橄榄岩，P 波和 S 波都能顺畅穿过；但在百万年尺度上可缓慢蠕变对流，驱动地表板块运动。',
          metrics: [
            { label: '深度范围', value: '35–2,891 km' },
            { label: 'P 波速度', value: '8.0–13.7 km/s' },
            { label: 'S 波传播', value: '可通过' },
          ],
          visual: { kind: 'diagram', preset: 'earth-layers', focus: 'mantle' },
          meter: { label: '体积占比', value: '84%' },
          footerNote: '410 km 与 660 km 间断面是地幔矿物相变的关键深度',
        },
        {
          id: 'outer-core',
          title: '液态外核：S 波戛然而止的铁证',
          tag: '古登堡面 2,891 km',
          conclusion: '横波（S 波）无法在流体中传播。当地震波抵达 2,891 km 古登堡面时，S 波完全消失、P 波骤降，直接证明外核是液态铁镍合金；其对流产生了保护生命的地球磁场。',
          metrics: [
            { label: '深度范围', value: '2,891–5,150 km' },
            { label: 'P 波速度', value: '骤降至 8.1 km/s' },
            { label: 'S 波传播', value: '完全阻断 (0)' },
          ],
          visual: { kind: 'diagram', preset: 'earth-layers', focus: 'outer-core' },
          meter: { label: 'S 波', value: '已阻断' },
          footerNote: '地球背侧 103°–180° 出现 S 波影区，是发现液态外核的经典观测证据',
        },
        {
          id: 'inner-core',
          title: '固态内核：360 GPa 超高压锁住的铁球',
          tag: '莱曼面 5,150 km',
          conclusion: '尽管内核温度高达 ~5,500 °C（接近太阳表面），但超过 360 万个大气压的极端静岩压力迫使铁镍原子结晶为固态，使纵波在 5,150 km 莱曼面再次加速。',
          metrics: [
            { label: '深度范围', value: '5,150–6,371 km' },
            { label: '中心温度', value: '~5,500 °C' },
            { label: '中心压强', value: '~360 GPa' },
          ],
          visual: { kind: 'diagram', preset: 'earth-layers', focus: 'inner-core' },
          meter: { label: '状态', value: '固态铁镍' },
          footerNote: '1936 年丹麦地震学家莱曼通过微弱折射 P 波首次证实固态内核存在',
        },
      ],
    },
    {
      id: 'wb-metrics-compare',
      code: '04',
      title: '量化对比',
      exhibitTitle: '全球典型构造带定量对照',
      exhibitMeta: '柱状图舞台 · 指标切换',
      question: '把板块运动速率与海沟/山峰落差放在同一把标尺上，数量级有多悬殊？',
      missionPrompt: '切换下方对比维度，查看内置定量柱状图舞台的自动渲染效果。',
      missionDoneLabel: '已完成构造带定量对比',
      control: {
        kind: 'buttons',
        label: '切换定量对比维度',
        options: [
          { id: 'speed', label: '板块相对速率 (cm/yr)' },
          { id: 'relief', label: '极端地形落差 (km)' },
        ],
      },
      states: [
        {
          id: 'speed',
          title: '俯冲驱动的太平洋板块速度远超扩张中脊',
          tag: '板片拖曳主导',
          conclusion: '受俯冲板片重力负浮力（Slab Pull）拖曳，西太平洋与安第斯汇聚速率高达 7–9 cm/yr，几乎是北大西洋中脊扩张速率的 3–4 倍。',
          metrics: [
            { label: '最快汇聚', value: '8.5 cm/yr' },
            { label: '最慢扩张', value: '2.5 cm/yr' },
            { label: '主要动力', value: '板片负浮力' },
          ],
          visual: {
            kind: 'bars',
            unit: 'cm/yr',
            items: [
              { label: '西太平洋俯冲带', value: 8.5, note: '俯冲汇聚', accent: true },
              { label: '安第斯俯冲带', value: 7.2, note: '洋陆俯冲', accent: true },
              { label: '喜马拉雅碰撞带', value: 4.5, note: '陆陆碰撞' },
              { label: '圣安德烈亚斯断层', value: 3.5, note: '水平走滑' },
              { label: '北大西洋中脊', value: 2.5, note: '离散扩张' },
            ],
          },
          meter: { label: '峰值', value: '8.5 cm/yr' },
          footerNote: '舞台示范：只需填标签和数字，系统自动生成双主题定量柱状对比图',
        },
        {
          id: 'relief',
          title: '海沟最深处比珠穆朗玛峰还要多出 2 km',
          tag: '全球极值落差 19.8 km',
          conclusion: '马里亚纳海沟挑战者深渊深达 10.9 km，而珠穆朗玛峰海拔 8.85 km；一深一高恰好分别对应大洋俯冲与大陆碰撞两种极端汇聚作用。',
          metrics: [
            { label: '最深海沟', value: '10.9 km' },
            { label: '最高山峰', value: '8.85 km' },
            { label: '总垂直落差', value: '19.75 km' },
          ],
          visual: {
            kind: 'bars',
            unit: 'km',
            items: [
              { label: '马里亚纳海沟（水深）', value: 10.9, note: '俯冲深渊', accent: true },
              { label: '珠穆朗玛峰（海拔）', value: 8.85, note: '碰撞巅峰', accent: true },
              { label: '秘鲁—智利海沟（水深）', value: 8.06, note: '洋陆海沟' },
              { label: '青藏高原（平均海拔）', value: 4.5, note: '加厚陆壳' },
              { label: '大西洋中脊（距海面）', value: 2.5, note: '洋底隆起' },
            ],
          },
          meter: { label: '最大落差', value: '19.8 km' },
          footerNote: '内置工作台支持图解剖面、定量柱状图与图片展品三种零代码舞台',
        },
      ],
    },
  ],
  quiz: [
    {
      id: 'wb-q1',
      prompt: '震源深度超过 300 km 的深源地震，主要出现在哪一种板块边界？',
      choices: [
        { id: 'a', label: '洋壳俯冲汇聚边界（如西太平洋、安第斯俯冲带）' },
        { id: 'b', label: '大洋中脊离散边界（如大西洋中脊）' },
        { id: 'c', label: '陆缘转换断层（如圣安德烈亚斯断层）' },
      ],
      answer: 'a',
      explain: '只有较冷致密的俯冲大洋岩石圈能斜插至 300–660 km 深处并发生相变失稳；大洋中脊与转换断层震源通常浅于 20 km。',
      chapterId: 'wb-quake-depth',
    },
    {
      id: 'wb-q2',
      prompt: '科学家证实地球外核（2,891–5,150 km）呈液态的最直接地震学证据是什么？',
      choices: [
        { id: 'a', label: '横波（S 波）无法穿过古登堡面，在地球背侧形成 S 波影区' },
        { id: 'b', label: '人类超深钻井直接钻穿了地幔并采到了液态铁样本' },
        { id: 'c', label: '大洋中脊喷出的岩浆全部来自地核' },
      ],
      answer: 'a',
      explain: '横波（S 波）依赖剪切模量传播，不能穿过液体。古登堡面处 S 波完全消失直接证明外核为液态。',
      chapterId: 'wb-earth-interior',
    },
    {
      id: 'wb-q3',
      prompt: '喜马拉雅—青藏高原地壳厚达 ~70 km，其主导板块作用机制是？',
      choices: [
        { id: 'a', label: '大洋中脊拉张减薄' },
        { id: 'b', label: '两个轻质大陆板块迎头碰撞逆冲叠覆' },
        { id: 'c', label: '板块纯水平走滑错动' },
      ],
      answer: 'b',
      explain: '印度板块与欧亚板块均为轻质大陆岩石圈，难以俯冲消亡，只能逆冲叠覆加厚地壳并剧烈隆升。',
      chapterId: 'wb-plate-regimes',
    },
  ],
  glossary: [
    { term: '贝尼奥夫带（Wadati–Benioff Zone）', detail: '沿俯冲大洋岩石圈板片倾斜分布的地震带，震源深度可从海沟处的 10 km 一直延伸至 660 km。' },
    { term: '古登堡面（Gutenberg Discontinuity）', detail: '位于地下约 2,891 km 处的核幔边界，横波（S 波）在此完全消失，标志液态外核的开始。' },
    { term: '莫霍面（Moho）', detail: '地壳与地幔的分界面（洋下约 7 km，陆下约 35–70 km），地震纵波速度在此从 ~6.5 km/s 跃升至 ~8.0 km/s。' },
    { term: '板片负浮力（Slab Pull）', detail: '俯冲进入地幔的冷洋壳因密度高于周围热地幔而产生向下拖曳力，是驱动板块高速运动的最主要动力。' },
  ],
};

export function findBuiltinWorkbenchShowcase(id: string): WorkbenchCourse | null {
  return id === EARTH_WORKBENCH_SHOWCASE_ID ? earthWorkbenchShowcase : null;
}

export function cloneWorkbenchCourse(course: WorkbenchCourse, asCopy = false): WorkbenchCourse {
  const cloned = JSON.parse(JSON.stringify(course)) as WorkbenchCourse;
  if (asCopy) {
    cloned.id = crypto.randomUUID();
    if (!cloned.title.includes('副本') && !cloned.title.includes('我的')) {
      cloned.title = `${cloned.title.replace(/（工作台示范）|（官方示范）/g, '').trim()}（我的改写）`;
    }
  }
  return cloned;
}
