import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { COURSES, practiceRoutes } from '../src/curriculum.ts';

const HANDBOOK_DIR = path.resolve(process.cwd(), 'docs/handbook');

const REQUIRED_FRONTMATTER = [
  'id',
  'order',
  'title',
  'en_title',
  'stage',
  'route',
  'lab_route',
  'prerequisites',
  'leads_to',
  'keywords',
  'lang',
  'reviewed',
  'updated',
];

const REQUIRED_SECTIONS = [
  '## 1. 课程定位与学习目标',
  '## 2. 核心概念与原理',
  '## 3. 关键公式、参数与速查表',
  '## 4. 站内交互实验与实操指引',
  '## 5. 高频误区与排错清单',
  '## 6. 典型问答种子（Q&A）',
  '## 7. 边界与延伸（本课不讲什么）',
  '## 8. 数据源与标准参考',
];

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const map = {};
  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf(':');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    map[key] = value;
  }
  return map;
}

test('课程手册目录与基础规范文档齐全', () => {
  assert.ok(fs.existsSync(path.join(HANDBOOK_DIR, 'README.md')), '缺少 docs/handbook/README.md');
  assert.ok(fs.existsSync(path.join(HANDBOOK_DIR, 'SCHEMA.md')), '缺少 docs/handbook/SCHEMA.md');
  assert.ok(fs.existsSync(path.join(HANDBOOK_DIR, 'GLOSSARY.md')), '缺少 docs/handbook/GLOSSARY.md');
});

test('已编写的课程手册章节严格符合 8 段 Schema、路由与锚点契约', () => {
  const files = fs.readdirSync(HANDBOOK_DIR).filter((name) => /^\d{2}-[a-z0-9]+\.md$/.test(name)).sort();
  assert.ok(files.length >= 1, '至少应有一篇课程手册章节（01-earth.md）');

  const courseById = new Map(COURSES.map((c) => [c.id, c]));

  for (const file of files) {
    const full = path.join(HANDBOOK_DIR, file);
    const content = fs.readFileSync(full, 'utf8');
    const fm = parseFrontmatter(content);
    assert.ok(fm, `${file} 缺少 YAML Frontmatter`);

    for (const key of REQUIRED_FRONTMATTER) {
      assert.ok(key in fm && fm[key].length > 0, `${file} Frontmatter 缺少字段 ${key}`);
    }

    const course = courseById.get(fm.id);
    assert.ok(course, `${file} 的 id=${fm.id} 不存在于 src/curriculum.ts`);
    assert.equal(fm.route.replace(/^["']|["']$/g, ''), `#/curriculum/${course.id}`, `${file} route 与课程 ID 不匹配`);

    const expectedLab = practiceRoutes[course.id] ?? 'null';
    const actualLab = fm.lab_route.replace(/^["']|["']$/g, '');
    assert.equal(actualLab, expectedLab, `${file} lab_route 应为 ${expectedLab}`);

    // 校验 8 个必需二级标题按顺序出现
    let lastPos = -1;
    for (const heading of REQUIRED_SECTIONS) {
      const pos = content.indexOf(heading);
      assert.ok(pos > lastPos, `${file} 缺少或错序必需栏目：${heading}`);
      lastPos = pos;
    }

    // 校验概念块锚点 ### [<id>-NN] 存在且不重复
    const anchorRe = new RegExp(`^### \\[(${course.id}-\\d{2})\\] `, 'gm');
    const anchors = [...content.matchAll(anchorRe)].map((m) => m[1]);
    assert.ok(anchors.length >= 3, `${file} 至少应包含 3 个 [${course.id}-NN] 概念锚点`);
    assert.equal(new Set(anchors).size, anchors.length, `${file} 存在重复的概念锚点`);

    // 校验 Q&A 种子数量至少 6 组
    const qaMatches = [...content.matchAll(/^### Q\d+：/gm)];
    assert.ok(qaMatches.length >= 6, `${file} 典型问答种子不足 6 组（当前 ${qaMatches.length} 组）`);
  }
});
