import test from 'node:test';
import assert from 'node:assert/strict';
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

test('CoursePageAdapter exposes custom course CRUD tools and executes full lifecycle', async () => {
  installMockLocalStorage();
  const adapter = new CoursePageAdapter();
  const toolNames = adapter.listTools().map((t) => t.name);
  assert.ok(toolNames.includes('list_custom_courses'));
  assert.ok(toolNames.includes('create_custom_course'));
  assert.ok(toolNames.includes('update_custom_course'));
  assert.ok(toolNames.includes('delete_custom_course'));

  // 1. Create
  const created = await adapter.callTool('create_custom_course', {
    title: '城市热岛效应微课',
    subtitle: '由右侧 AI 助教通过工具直接生成',
    modules: [
      {
        kind: 'interactive',
        id: 'mod-1',
        chapter: {
          id: 'mod-1',
          title: '地表温度对比',
          exhibitTitle: '城郊地表温度柱状对比',
          exhibitMeta: '定量对比',
          question: '城市中心区与郊区林地的地表温度相差多少？',
          states: [
            {
              id: 's1',
              title: '不透水面显著抬升地表温度',
              conclusion: '硬质铺装吸热快、蒸散发弱，导致核心区地表温度高于郊区林地 5°C 以上。',
              metrics: [{ label: '温差', value: '+5.4 °C' }],
              visual: {
                kind: 'bars',
                unit: '°C',
                items: [
                  { label: '商业核心区', value: 38.2, accent: true },
                  { label: '郊区林地', value: 32.8 },
                ],
              },
            },
          ],
        },
      },
    ],
    quiz: [
      {
        id: 'q1',
        prompt: '以下哪种地表覆被最有助于缓解城市热岛效应？',
        choices: [
          { id: 'a', label: '城市公园绿地与水体' },
          { id: 'b', label: '大面积深色沥青广场' },
        ],
        answer: 'a',
        explain: '绿地蒸腾与水体高比热容能显著降低地表温度。',
        chapterId: 'mod-1',
      },
    ],
  });
  assert.equal(created.ok, true);
  const courseId = created.data.id;
  assert.ok(courseId);
  assert.equal(created.data.url, `#/lesson/${courseId}`);

  // 2. List
  const listed = await adapter.callTool('list_custom_courses', {});
  assert.equal(listed.ok, true);
  assert.equal(listed.data.length, 1);
  assert.equal(listed.data[0].title, '城市热岛效应微课');

  // 3. Update
  const updated = await adapter.callTool('update_custom_course', {
    courseId,
    title: '城市热岛效应微课（进阶版）',
    glossary: [{ term: '城市热岛效应', detail: '城区气温明显高于周边郊区的局地气候现象。' }],
  });
  assert.equal(updated.ok, true);
  assert.equal(updated.data.title, '城市热岛效应微课（进阶版）');

  // 4. Delete
  const deleted = await adapter.callTool('delete_custom_course', { courseId });
  assert.equal(deleted.ok, true);
  const afterDelete = await adapter.callTool('list_custom_courses', {});
  assert.equal(afterDelete.data.length, 0);
});
