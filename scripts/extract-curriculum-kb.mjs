/**
 * Extract structured knowledge base corpus across all 14 AGISTutor courses.
 * Produces:
 *   - rag_chunks.jsonl   (semantic chunks for BM25 / hybrid RAG retrieval)
 *   - sft_seed.jsonl     (starter ShareGPT/ChatML samples for Decision & TA fine-tuning)
 *   - kb_manifest.json   (coverage & chunk statistics)
 *
 * Usage:
 *   node scripts/extract-curriculum-kb.mjs [outputDir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { COURSES, CAPABILITY_DOMAINS, CASES } from '../src/curriculum.ts';
import { conceptLessons } from '../src/concept-lessons.ts';

const ROOT = process.cwd();
const OUT_DIR = path.resolve(process.argv[2] || path.join(ROOT, 'data', 'kb'));
fs.mkdirSync(OUT_DIR, { recursive: true });

const COURSE_BY_ID = new Map(COURSES.map((c) => [c.id, c]));

const COURSE_EXTRA_FILES = {
  earth: ['src/earth-content.ts', 'src/earth-quiz.ts', 'src/earth-geologic-time.ts', 'src/earth-specimens.ts'],
  survey: ['src/survey-modules.tsx', 'src/survey-workbench.tsx', 'src/stage-survey.tsx'],
  programming: ['src/programming-modules.tsx'],
  gnss: ['src/gnss-modules.tsx'],
  structures: ['src/structures-modules.tsx', 'src/stage-network.tsx'],
  cartography: ['src/cartography-modules.tsx', 'src/cartography-lab.tsx'],
  gis: ['src/lesson-scenes.ts', 'src/lab-copy.ts'],
  remote: ['src/remote-lab.tsx', 'src/course-plan.ts'],
  database: ['src/stage-postgis.tsx', 'src/course-plan.ts'],
  analysis: ['src/stage-clip.tsx', 'src/stage-geostat.tsx'],
  development: ['src/stage-webgis-layers.tsx', 'src/stage-webgis-requests.tsx'],
  web3d: ['src/stage-d8.tsx', 'src/terrain-scene.tsx'],
  software: ['src/software-lab.tsx'],
  '3s': ['src/stage-3s.tsx'],
};

const HANDBOOK_TO_COURSE = {
  '01-earth.md': 'earth',
  '02-survey.md': 'survey',
};

const chunks = [];
const seenTexts = new Set();

function extractKeywords(text, extra = []) {
  const set = new Set(extra.filter(Boolean));
  const cjkTerms = text.match(/[\u4e00-\u9fa5]{2,6}/g) ?? [];
  const latinTerms = text.match(/[A-Za-z][A-Za-z0-9_.:-]{2,20}/g) ?? [];
  for (const t of [...latinTerms.slice(0, 8), ...cjkTerms.slice(0, 10)]) {
    if (t.length >= 2) set.add(t);
  }
  return Array.from(set).slice(0, 14);
}

function pushChunk({ courseId, courseName, stage, chapter, sourceType, sourceFile, text, keywords = [] }) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length < 24) return;
  const dedupKey = `${courseId}::${clean.slice(0, 120)}`;
  if (seenTexts.has(dedupKey)) return;
  seenTexts.add(dedupKey);

  const idx = chunks.filter((c) => c.course_id === courseId).length + 1;
  chunks.push({
    chunk_id: `${courseId}:${sourceType}:${String(idx).padStart(3, '0')}`,
    course_id: courseId,
    course_name: courseName,
    stage,
    chapter,
    source_type: sourceType,
    source_file: sourceFile,
    citation: `${courseName} · ${chapter}`,
    keywords: extractKeywords(clean, keywords),
    text: clean,
  });
}

function splitLongText(text, maxChars = 420) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out = [];
  let buf = '';
  for (const p of paragraphs) {
    if (buf && buf.length + p.length + 1 > maxChars) {
      out.push(buf);
      buf = p;
    } else {
      buf = buf ? `${buf}\n${p}` : p;
    }
  }
  if (buf) out.push(buf);
  return out;
}

// 1. Curriculum metadata (all 14 courses + capability domains + cases)
for (const course of COURSES) {
  const domain = CAPABILITY_DOMAINS.find((d) => d.id === course.domain);
  const prereqNames = course.prerequisites
    .map((id) => COURSE_BY_ID.get(id)?.name ?? id)
    .join('、');
  const lines = [
    `课程名称：${course.name}（${course.en}）`,
    `所属阶段：${course.stage}；能力域：${domain?.label ?? course.domain}`,
    `先修课程：${prereqNames || '无（入门起始课）'}`,
    `课程简介：${course.summary}`,
    `核心学习目标：${course.goals.map((g, i) => `${i + 1}. ${g}`).join('；')}`,
  ];
  if (course.note) lines.push(`补充说明：${course.note}`);
  pushChunk({
    courseId: course.id,
    courseName: course.name,
    stage: course.stage,
    chapter: '课程定位与学习目标',
    sourceType: 'curriculum',
    sourceFile: 'src/curriculum.ts',
    text: lines.join('\n'),
    keywords: [course.name, course.en, course.stage, domain?.label ?? ''],
  });
}

for (const c of CASES) {
  const course = COURSE_BY_ID.get(c.courseId);
  if (!course) continue;
  pushChunk({
    courseId: course.id,
    courseName: course.name,
    stage: course.stage,
    chapter: `实操案例：${c.title}`,
    sourceType: 'case',
    sourceFile: 'src/curriculum.ts',
    text: `实操案例「${c.title}」属于《${course.name}》：${c.summary}（包含 ${c.scenes} 个概念引导场景与 ${c.labSteps} 步 RustGIS 实操关卡）。`,
    keywords: [c.title, course.name, 'RustGIS', '实操案例'],
  });
}

// 2. Concept lessons (interactive step-by-step explanations)
for (const [courseId, lesson] of Object.entries(conceptLessons)) {
  const course = COURSE_BY_ID.get(courseId);
  if (!course) continue;
  const bodyLines = [`引导问题：${lesson.question}`];
  for (let i = 0; i < lesson.steps.length; i++) {
    const step = lesson.steps[i];
    const [title, body, metrics] = step;
    const metricText = Array.isArray(metrics)
      ? `（关键指标：${metrics.map(([k, v]) => `${k}=${v}`).join('，')}）`
      : '';
    bodyLines.push(`步骤 ${i + 1} · ${title}：${body}${metricText}`);
  }
  for (const part of splitLongText(bodyLines.join('\n\n'), 440)) {
    pushChunk({
      courseId: course.id,
      courseName: course.name,
      stage: course.stage,
      chapter: `概念引导：${lesson.question}`,
      sourceType: 'concept',
      sourceFile: 'src/concept-lessons.ts',
      text: part,
      keywords: [course.name, lesson.question],
    });
  }
}

// 3. Handbooks & Glossary (docs/handbook/*.md)
const handbookDir = path.join(ROOT, 'docs', 'handbook');
if (fs.existsSync(handbookDir)) {
  for (const file of fs.readdirSync(handbookDir).filter((f) => f.endsWith('.md'))) {
    if (file === 'README.md' || file === 'SCHEMA.md' || file === 'earth-illustrations.md') continue;
    const raw = fs.readFileSync(path.join(handbookDir, file), 'utf8');
    const courseId = HANDBOOK_TO_COURSE[file] ?? 'glossary';
    const course = COURSE_BY_ID.get(courseId);
    const courseName = course ? course.name : '全站 GIS 术语表';
    const stage = course ? course.stage : '通用';

    const sections = raw.split(/^##\s+/m);
    for (const sec of sections) {
      const lines = sec.trim().split(/\r?\n/);
      const heading = lines[0]?.replace(/^#+\s*/, '').trim() || '概述';
      const body = lines.slice(1).join('\n').trim();
      if (!body || body.length < 30) continue;
      for (const part of splitLongText(body, 460)) {
        pushChunk({
          courseId,
          courseName,
          stage,
          chapter: heading,
          sourceType: file === 'GLOSSARY.md' ? 'glossary' : 'handbook',
          sourceFile: `docs/handbook/${file}`,
          text: part,
          keywords: [courseName, heading],
        });
      }
    }
  }
}

// 4. Extract Chinese instructional prose from course module/workbench TypeScript files
function extractChineseStringsFromSource(code) {
  const results = [];
  const regex = /(['"`])((?:\\.|(?!\1)[^\\]){14,400})\1/g;
  let m;
  while ((m = regex.exec(code)) !== null) {
    const str = m[2]
      .replace(/\\n/g, ' ')
      .replace(/\\t/g, ' ')
      .replace(/\\'/g, "'")
      .replace(/\\"/g, '"')
      .trim();
    // Keep meaningful Chinese instructional sentences, skip CSS/SVG/code tokens
    const cjkCount = (str.match(/[\u4e00-\u9fa5]/g) ?? []).length;
    if (cjkCount < 8) continue;
    if (/^[a-z0-9_.:/-]+$/i.test(str)) continue;
    if (/[{};]|rgba\(|translate|px\b|var\(--|M\d+\s+\d+/.test(str)) continue;
    results.push(str);
  }
  return results;
}

for (const [courseId, files] of Object.entries(COURSE_EXTRA_FILES)) {
  const course = COURSE_BY_ID.get(courseId);
  if (!course) continue;
  for (const rel of files) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const raw = fs.readFileSync(abs, 'utf8');
    const strings = extractChineseStringsFromSource(raw);
    if (strings.length === 0) continue;
    const grouped = splitLongText(strings.join('\n\n'), 420);
    for (let i = 0; i < grouped.length; i++) {
      pushChunk({
        courseId: course.id,
        courseName: course.name,
        stage: course.stage,
        chapter: `交互教学要点（${path.basename(rel)} #${i + 1}）`,
        sourceType: 'module',
        sourceFile: rel,
        text: grouped[i],
        keywords: [course.name, course.en],
      });
    }
  }
}

// 5. Generate starter SFT seed samples (local_kb + escalate_main_agent + out_of_scope)
const sftSamples = [];
const systemDecisionPrompt =
  '你是 AGISTutor 课程助教与路由模型。请判断问题是否可用给定课程证据直接回答；若需制图画布操作或证据不足，请输出 escalate_main_agent。';

// 5a. local_kb samples from concept/handbook chunks
for (const chunk of chunks.filter((c) => c.source_type === 'concept' || c.source_type === 'handbook').slice(0, 60)) {
  sftSamples.push({
    id: `sft_kb_${sftSamples.length + 1}`,
    category: 'local_kb',
    course_id: chunk.course_id,
    messages: [
      { role: 'system', content: systemDecisionPrompt },
      {
        role: 'user',
        content: `【证据】${chunk.citation}\n${chunk.text}\n\n【问题】请简要说明「${chunk.chapter}」的核心要点？`,
      },
      {
        role: 'assistant',
        content: `${chunk.text}\n\n来源：${chunk.citation}`,
      },
    ],
  });
}

// 5b. escalate_main_agent samples (canvas/tooling tasks)
const escalatePrompts = [
  '打开 RustGIS 画布，加载示例国家数据并切换为 Equal Earth 投影。',
  '帮我在 RustGIS 中新建 A4 横版制图布局，添加地图框、图例、比例尺和指北针。',
  '把当前建筑图层按面积字段做 5 级自然断点分级设色，并用 YlGnBu 色带。',
  '给我写一段 PostGIS SQL，找出距离 AED 点 300 米以内的教学楼。',
  '请帮我把上传的 landuse.geojson 导出为 300 DPI 的 PNG 地图。',
];
for (let i = 0; i < escalatePrompts.length; i++) {
  sftSamples.push({
    id: `sft_esc_${i + 1}`,
    category: 'escalate_main_agent',
    course_id: 'studio',
    messages: [
      { role: 'system', content: systemDecisionPrompt },
      { role: 'user', content: `【问题】${escalatePrompts[i]}` },
      {
        role: 'assistant',
        content: JSON.stringify({
          decision: 'escalate_main_agent',
          reason: 'requires_canvas_or_code_agent',
          suggestedPanel: 'rustgis',
        }),
      },
    ],
  });
}

// 5c. out_of_scope refusal samples
const outOfScopePrompts = [
  '明天北京股票市场哪只股票会涨？',
  '帮我写一封英语求职信申请金融分析师岗位。',
  '红烧肉怎么做才不腻？',
];
for (let i = 0; i < outOfScopePrompts.length; i++) {
  sftSamples.push({
    id: `sft_oos_${i + 1}`,
    category: 'refuse_out_of_scope',
    course_id: 'none',
    messages: [
      { role: 'system', content: systemDecisionPrompt },
      { role: 'user', content: `【证据】无相关课程证据\n\n【问题】${outOfScopePrompts[i]}` },
      {
        role: 'assistant',
        content: '该问题超出 AGISTutor 地理信息科学（GIS / 测绘 / 遥感 / 制图）课程知识库范围，暂不作答。你可以围绕 14 门课程概念或制图实操向我提问。',
      },
    ],
  });
}

// Write outputs
fs.writeFileSync(
  path.join(OUT_DIR, 'rag_chunks.jsonl'),
  chunks.map((c) => JSON.stringify(c)).join('\n') + '\n',
  'utf8',
);
fs.writeFileSync(
  path.join(OUT_DIR, 'sft_seed.jsonl'),
  sftSamples.map((s) => JSON.stringify(s)).join('\n') + '\n',
  'utf8',
);

const perCourse = {};
for (const c of COURSES) {
  perCourse[c.id] = {
    name: c.name,
    stage: c.stage,
    chunkCount: chunks.filter((ch) => ch.course_id === c.id).length,
  };
}
const manifest = {
  generatedAt: new Date().toISOString(),
  courseCount: COURSES.length,
  totalChunks: chunks.length,
  totalSftSeeds: sftSamples.length,
  perCourse,
};
fs.writeFileSync(path.join(OUT_DIR, 'kb_manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

console.log(
  `[kb:extract] Extracted ${chunks.length} RAG chunks across ${COURSES.length} courses + ${sftSamples.length} SFT seeds → ${OUT_DIR}`,
);
