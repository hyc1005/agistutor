import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CoursePageAdapter } from '../src/agent/adapters/course-page-adapter.ts';

function installMockLocalStorage() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
    clear: () => { store.clear(); },
    key: (i) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; },
  };
  return store;
}

const localPresetLoader = async (presetId) => {
  const map = {
    'uc-davis': 'public/data/uc-davis.geojson',
    'usgs-2025-m5': 'public/data/earth/usgs-2025-m5.json',
    'pb2002-boundaries': 'public/data/earth/pb2002-boundaries.json',
  };
  const filePath = path.resolve(process.cwd(), map[presetId]);
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
};

test('CoursePageAdapter exposes 7 incremental custom-course tools (replacing coarse update_custom_course)', () => {
  const adapter = new CoursePageAdapter({ presetLoader: localPresetLoader });
  const tools = adapter.listTools();
  const names = tools.map((t) => t.name);

  assert.ok(names.includes('list_custom_courses'));
  assert.ok(names.includes('get_custom_course'));
  assert.ok(names.includes('create_custom_course'));
  assert.ok(names.includes('attach_course_layer'));
  assert.ok(names.includes('upsert_course_module'));
  assert.ok(names.includes('patch_course_extras'));
  assert.ok(names.includes('delete_custom_course'));
  assert.ok(!names.includes('update_custom_course'));

  // Verify expanded nested JSON Schema on create_custom_course & upsert_course_module
  const createTool = tools.find((t) => t.name === 'create_custom_course');
  assert.ok(createTool.parameters.properties.modules.items);
  assert.deepEqual(
    createTool.parameters.properties.modules.items.properties.kind.enum,
    ['interactive', 'map-scene', 'gis-lab'],
  );
});

test('Fault-tolerant creation, new primitives (compare-matrix / profile-chart / formula.bands), and incremental edits', async () => {
  installMockLocalStorage();
  const adapter = new CoursePageAdapter({ presetLoader: localPresetLoader });

  // 1. Create with intentionally omitted IDs, numeric metric value, multi-state without control, and uppercase quiz answer
  const created = await adapter.callTool('create_custom_course', {
    title: '地图投影与遥感光谱微课',
    modules: [
      {
        kind: 'interactive',
        chapter: {
          title: '地图投影对比',
          question: '不同地图投影在面积与角度保真上如何取舍？',
          states: [
            {
              title: '常见投影多维对照',
              tag: '对照矩阵',
              conclusion: '墨卡托保角但高纬面积严重失真，阿尔伯斯等面积适合区域专题统计。',
              metrics: [{ label: '核心投影数', value: 3 }], // number -> coerced to "3"
              visual: {
                kind: 'compare-matrix',
                columns: [
                  { id: 'area', label: '面积保真' },
                  { id: 'angle', label: '角度保真' },
                ],
                rows: [
                  { label: 'Web Mercator', values: { area: '高纬失真', angle: '等角' }, badge: '导航常用' },
                  { label: 'Albers 等面积', values: ['等面积', '轻微变形'], highlight: true, badge: '专题推荐' },
                ],
              },
            },
            {
              title: '植被光谱反射剖面',
              tag: '光谱曲线',
              conclusion: '健康植被在红光波段形成吸收谷、在近红外波段形成高反射平台。',
              visual: {
                kind: 'profile-chart',
                xLabel: '波段',
                yLabel: '反射率',
                yUnit: '%',
                bands: [{ label: '植被高反射带', min: 40, max: 60 }],
                series: [
                  {
                    label: '健康植被',
                    color: 'accent',
                    points: [
                      { x: '蓝', y: 8 },
                      { x: '绿', y: 15, note: '叶绿素绿光小反射峰' },
                      { x: '红', y: 6, note: '红光强吸收谷' },
                      { x: '近红外', y: 52, note: '细胞海绵组织强反射' },
                    ],
                  },
                ],
              },
            },
          ],
        },
      },
    ],
    quiz: [
      {
        prompt: '统计各省耕地面积分布时最适合选用哪种投影？',
        choices: [
          { label: '等面积投影（如 Albers）' },
          { label: 'Web Mercator 投影' },
        ],
        answer: 'A', // uppercase -> normalized to 'a'
        explain: '面积统计必须优先保证面积不变形。',
      },
    ],
  });
  assert.equal(created.ok, true, created.content);
  const courseId = created.data.id;

  // 2. Inspect via get_custom_course: verify auto-generated SegmentedButtons & normalized fields
  const fetched = await adapter.callTool('get_custom_course', { courseId });
  assert.equal(fetched.ok, true);
  assert.equal(fetched.data.modules[0].chapter.control.kind, 'buttons');
  assert.equal(fetched.data.modules[0].chapter.states[0].metrics[0].value, '3');
  assert.equal(fetched.data.quiz[0].answer, 'a');

  // 3. Append a formula chapter with threshold bands
  const appendedFormula = await adapter.callTool('upsert_course_module', {
    courseId,
    action: 'append',
    module: {
      kind: 'interactive',
      chapter: {
        title: 'NDVI 公式探索',
        question: '近红外与红光反射率如何决定地表覆盖类型？',
        states: [
          {
            title: 'NDVI 阈值分级',
            conclusion: '拖动滑条实时观察不同地类的 NDVI 区间。',
            visual: {
              kind: 'formula',
              expression: '(nir - red) / (nir + red)',
              resultLabel: 'NDVI',
              minResult: -1,
              maxResult: 1,
              params: [
                { name: 'nir', label: '近红外', min: 0.05, max: 0.95, step: 0.05, defaultValue: 0.65 },
                { name: 'red', label: '红光', min: 0.05, max: 0.95, step: 0.05, defaultValue: 0.12 },
              ],
              bands: [
                { max: 0, label: '水体/冰雪', tone: 'neutral' },
                { max: 0.2, label: '裸土/建筑', tone: 'warn' },
                { max: 1, label: '健康植被', tone: 'good' },
              ],
            },
          },
        ],
      },
    },
  });
  assert.equal(appendedFormula.ok, true, appendedFormula.content);
  assert.equal(appendedFormula.data.moduleCount, 2);

  // 4. Patch extras incrementally without touching modules
  const patched = await adapter.callTool('patch_course_extras', {
    courseId,
    title: '地图投影与遥感光谱微课（修订版）',
    glossary: [{ term: '红边效应', detail: '植被在红光到近红外波段反射率陡升的特征。' }],
    quiz: [
      {
        id: 'q-extra',
        prompt: '健康植被在哪个波段反射率最高？',
        choices: [{ id: 'a', label: '红光' }, { id: 'b', label: '近红外' }],
        answer: 'b',
        explain: '近红外波段在叶片海绵组织发生强散射。',
      },
    ],
  });
  assert.equal(patched.ok, true, patched.content);
  assert.equal(patched.data.quizCount, 2);
  assert.equal(patched.data.glossaryCount, 1);

  // 5. Move & remove module
  const moved = await adapter.callTool('upsert_course_module', {
    courseId,
    action: 'move',
    index: 1,
    targetIndex: 0,
  });
  assert.equal(moved.ok, true);
  assert.equal(moved.data.modules[0].title, 'NDVI 公式探索');

  const removed = await adapter.callTool('upsert_course_module', {
    courseId,
    action: 'remove',
    index: 1,
  });
  assert.equal(removed.ok, true);
  assert.equal(removed.data.moduleCount, 1);

  // 6. Delete course
  const deleted = await adapter.callTool('delete_custom_course', { courseId });
  assert.equal(deleted.ok, true);
});

test('attach_course_layer validates WGS84 bounds, loads preset datasets, and unlocks map-scene + gis-lab with zero-token bypass', async () => {
  installMockLocalStorage();
  const adapter = new CoursePageAdapter({ presetLoader: localPresetLoader });

  const created = await adapter.callTool('create_custom_course', {
    title: '空间查询实操课',
    modules: [
      {
        kind: 'interactive',
        chapter: {
          title: '课程导引',
          question: '什么是空间属性查询？',
          states: [
            {
              title: '先看图再筛选',
              conclusion: '结合真实矢量图层与 SQL 条件筛选目标要素。',
              visual: { kind: 'bars', unit: '个', items: [{ label: '示例观测点', value: 3 }] },
            },
          ],
        },
      },
    ],
  });
  assert.equal(created.ok, true);
  const courseId = created.data.id;

  // Reject out-of-range WGS84 coordinates
  const badLayer = await adapter.callTool('attach_course_layer', {
    courseId,
    source: 'inline',
    layerName: '错误坐标测试',
    data: {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { name: 'Bad' }, geometry: { type: 'Point', coordinates: [210, 40] } },
      ],
    },
  });
  assert.equal(badLayer.ok, false);
  assert.match(badLayer.content, /WGS84|经度/);
  assert.ok(badLayer.data?.fieldPath);

  // Accept valid inline WGS84 GeoJSON
  const inlineLayer = await adapter.callTool('attach_course_layer', {
    courseId,
    source: 'inline',
    layerId: 'sites',
    layerName: '候选观测点',
    data: {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { name: '站点A', score: 92 }, geometry: { type: 'Point', coordinates: [116.31, 39.99] } },
        { type: 'Feature', properties: { name: '站点B', score: 85 }, geometry: { type: 'Point', coordinates: [116.32, 39.98] } },
        { type: 'Feature', properties: { name: '站点C', score: 54 }, geometry: { type: 'Point', coordinates: [116.33, 39.97] } },
      ],
    },
  });
  assert.equal(inlineLayer.ok, true, inlineLayer.content);
  assert.equal(inlineLayer.data.layer.featureCount, 3);
  assert.ok(inlineLayer.data.layer.fields.includes('score'));

  // Attach preset USGS earthquake dataset with SQL filter
  const presetLayer = await adapter.callTool('attach_course_layer', {
    courseId,
    source: 'preset',
    presetId: 'usgs-2025-m5',
    where: 'mag >= 6',
    maxFeatures: 6,
  });
  assert.equal(presetLayer.ok, true, presetLayer.content);
  assert.ok(presetLayer.data.layer.featureCount >= 1 && presetLayer.data.layer.featureCount <= 6);
  assert.ok(presetLayer.data.layer.fields.includes('depth_km'));

  // Verify get_custom_course strips raw coordinates (Zero-Token Geometry Bypass)
  const inspected = await adapter.callTool('get_custom_course', { courseId });
  assert.equal(inspected.ok, true);
  assert.equal(inspected.data.layers.length, 2);
  assert.equal(inspected.content.includes('"coordinates"'), false);

  // Append map-scene & gis-lab (auto-deriving expectedFeatureIds from where)
  const mapAdded = await adapter.callTool('upsert_course_module', {
    courseId,
    action: 'append',
    module: {
      kind: 'map-scene',
      scene: {
        title: '候选观测点分布',
        body: '观察 3 个候选观测点的空间位置与评分。',
        table: { layerId: 'sites', fields: ['name', 'score'] },
      },
    },
  });
  assert.equal(mapAdded.ok, true, mapAdded.content);

  const labAdded = await adapter.callTool('upsert_course_module', {
    courseId,
    action: 'append',
    module: {
      kind: 'gis-lab',
      stage: {
        title: '筛选高分站点',
        body: '使用属性查询选出 score >= 80 的站点。',
        attributeQuery: {
          layerId: 'sites',
          where: 'score >= 80',
        },
      },
    },
  });
  assert.equal(labAdded.ok, true, labAdded.content);

  const afterLab = await adapter.callTool('get_custom_course', { courseId });
  const labMod = afterLab.data.modules.find((m) => m.kind === 'gis-lab');
  assert.equal(labMod.stage.attributeQuery.expectedFeatureIds.length, 2);

  // 0-match SQL where returns actionable hint with available fields
  const badLab = await adapter.callTool('upsert_course_module', {
    courseId,
    action: 'append',
    module: {
      kind: 'gis-lab',
      stage: {
        title: '错误条件测试',
        body: '测试零命中提示',
        attributeQuery: {
          layerId: 'sites',
          where: 'score >= 999',
        },
      },
    },
  });
  assert.equal(badLab.ok, false);
  assert.match(badLab.content, /命中 0 个要素/);
  assert.match(badLab.content, /score/);
});

test('Thiessen Polygon hardening: auto-closes open polygon rings, splits mixed Point+Polygon layers, and prunes invalid focus refs', async () => {
  installMockLocalStorage();
  const adapter = new CoursePageAdapter({ presetLoader: localPresetLoader });

  const created = await adapter.callTool('create_custom_course', {
    title: '泰森多边形空间剖分微课',
    modules: [
      {
        kind: 'interactive',
        chapter: {
          title: '概念导入',
          question: '泰森多边形如何划分最近邻服务区？',
          states: [
            {
              title: '垂直平分线构筑最近邻区域',
              conclusion: '每个多边形内部任意位置到其对应控制点的距离都小于到其他控制点的距离。',
              visual: { kind: 'bars', unit: 'km²', items: [{ label: '站点A服务区', value: 4.2, accent: true }, { label: '站点B服务区', value: 3.1 }] },
            },
          ],
        },
      },
    ],
  });
  assert.equal(created.ok, true);
  const courseId = created.data.id;

  // Mixed Point + unclosed Polygon ring (only 4 corners, missing closing vertex)
  const attached = await adapter.callTool('attach_course_layer', {
    courseId,
    source: 'inline',
    layerId: 'thiessen',
    layerName: '泰森多边形示例',
    data: {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', id: 'seed-1', properties: { name: '控制点A', area_km2: 4.2 }, geometry: { type: 'Point', coordinates: [116.31, 39.99] } },
        {
          type: 'Feature',
          id: 'poly-1',
          properties: { name: '服务区A', area_km2: 4.2 },
          geometry: {
            type: 'Polygon',
            coordinates: [[[116.30, 39.98], [116.32, 39.98], [116.32, 40.00], [116.30, 40.00]]], // intentionally unclosed!
          },
        },
      ],
    },
  });
  assert.equal(attached.ok, true, attached.content);
  assert.equal(attached.data.layers.length, 2); // auto-split into Polygon + Point layers!

  const polyLayerId = attached.data.layers.find((l) => l.geometryTypes.includes('Polygon')).id;

  // Append map-scene with an intentionally invalid focus featureId & long label -> pruned/truncated safely
  const mapAdded = await adapter.callTool('upsert_course_module', {
    courseId,
    action: 'append',
    module: {
      kind: 'map-scene',
      scene: {
        label: '泰森多边形最近邻服务区空间分布与控制点叠加展示演示场景超长标题截断测试超过六十个字符也能正常通过不会直接抛错崩溃',
        title: '泰森多边形服务区空间格局',
        body: '观察多边形服务区与控制点的空间对应关系。',
        map: {
          focus: [{ layerId: polyLayerId, featureId: 'non-existent-id' }],
        },
      },
    },
  });
  assert.equal(mapAdded.ok, true, mapAdded.content);

  // Flattened module payload (model omits nested chapter wrapper) -> auto-wrapped without error
  const flattened = await adapter.callTool('upsert_course_module', {
    courseId,
    action: 'append',
    module: {
      id: 'vz-flat',
      kind: 'interactive',
      title: '第一步：离谁最近就归谁',
      question: '考查点沿剖面线移动时最近台站何时切换？',
      states: [
        {
          title: '中垂线是归属分界',
          conclusion: '越过两台站连线的垂直平分线，最近邻归属立即切换。',
          visual: { kind: 'bars', unit: 'km', items: [{ label: '距站点A', value: 1.2 }, { label: '距站点B', value: 2.8 }] },
        },
      ],
    },
  });
  assert.equal(flattened.ok, true, flattened.content);
});

test('create_custom_course supports 1-step presetLayers + geo-sketch + map-scene + gis-lab', async () => {
  installMockLocalStorage();
  const adapter = new CoursePageAdapter({ presetLoader: localPresetLoader });

  const created = await adapter.callTool('create_custom_course', {
    title: '全球地震带空间机理与实操（一步建课）',
    presetLayers: [
      { presetId: 'usgs-2025-m5', where: 'mag >= 6', maxFeatures: 6, layerId: 'quakes', layerName: 'M≥6 地震' },
    ],
    modules: [
      {
        kind: 'interactive',
        chapter: {
          title: '最近邻几何示意',
          question: '控制点与分区边界如何对应？',
          states: [
            {
              title: '受控 SVG 几何示意',
              conclusion: '支持多边形、虚实线与可点击控制点。',
              visual: {
                kind: 'geo-sketch',
                polygons: [{ points: [[5, 5], [50, 5], [50, 95], [5, 95]], label: 'A区', tone: 'accent' }],
                lines: [{ points: [[50, 5], [50, 95]], dashed: true, label: '中垂线' }],
                points: [{ x: 25, y: 50, label: '点A', detail: '控制点说明' }],
              },
            },
          ],
        },
      },
      {
        kind: 'map-scene',
        scene: {
          title: '强震空间分布',
          body: '直接引用 create_custom_course 中一步绑定的 quakes 图层。',
        },
      },
      {
        kind: 'gis-lab',
        stage: {
          title: '筛选 M≥6 地震',
          body: '筛选全部 M>=6 的地震点。',
          attributeQuery: { layerId: 'quakes', where: 'mag >= 6' },
        },
      },
    ],
  });
  assert.equal(created.ok, true, created.content);
  assert.equal(created.data.layerCount, 1);
  assert.equal(created.data.moduleCount, 3);
});
