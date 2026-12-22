import test from 'node:test';
import assert from 'node:assert/strict';
import { CoursePageAdapter } from '../src/agent/adapters/course-page-adapter.ts';
import { updateAgentContext } from '../src/agent-context.ts';

test('one click pins the same evidence through routing and tool calls', async () => {
  const adapter = new CoursePageAdapter();
  const media = { id: 'a', title: 'A', caption: 'caption', src: 'private-path', kind: 'plate' };
  adapter.begin({route:'#/earth', activeMedia:media});
  const first = await adapter.getContext();
  media.title = 'B';
  updateAgentContext({activeMedia:media});
  assert.equal((await adapter.callTool('inspect_current_page')).content, first.summary);
  assert.equal(first.state.activeMedia.title, 'A');
  assert.ok(!first.summary.includes('private-path'));
  adapter.end();
  assert.equal((await adapter.getContext()).state.activeMedia.title, 'B');
});

test('manual excerpt precedes visible text, overflow and private fields are dropped', async () => {
  const adapter = new CoursePageAdapter();
  adapter.begin({route:'#/lesson?token=private', activityState:{ sphereName:'water', password:'private' },
    reading:{quote:'手动', visible:['正文'.repeat(4000)], neighbors:['private']}});
  const {summary,state} = await adapter.getContext();
  assert.ok([...summary].length <= 3000);
  assert.equal(state.quote,'手动');
  assert.match(state.visible[0], /^正文/);
  assert.doesNotMatch(summary,/private/);
  assert.equal(state.activityState.sphereName,'water');
});

test('only published lab fields reach the model and a newer check replaces the previous check', async () => {
  const adapter = new CoursePageAdapter();
  const lab = { title:'实验', step:1, total:2, status:'ready', feedback:'未检测到结果',
    initialProject:'private', expectedFeatureIds:['private'], answer:'private' };
  const page = {route:'#/lab', lab};
  adapter.begin(page);
  const first = await adapter.getContext();
  assert.doesNotMatch(first.summary,/private/);
  adapter.end();
  adapter.begin({...page,updatedAt:200});
  assert.equal((await adapter.getContext()).fingerprint,first.fingerprint);
  adapter.end();
  adapter.begin({...page,lab:{...lab, feedback:'已通过',step:2}});
  const next = await adapter.getContext();
  assert.notEqual(first.fingerprint,next.fingerprint);
  assert.doesNotMatch(next.summary,/未检测到/);
  assert.match(next.summary,/已通过/);
});
