import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { createServer } from 'vite';
import { launch, report } from './helpers.mjs';

const server = await createServer({ server: { host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const { browser, page, errors } = await launch({ width: 1280, height: 860 });

const ALL_PRIMITIVES = [
  {
    id: 'concept_flow_card',
    props: {
      mode: 'compare',
      topic: '生物碎屑石灰岩 vs 大理岩',
      items: [
        {
          name: '生物碎屑石灰岩',
          badge: '沉积岩',
          rows: [
            { label: '成因环境', value: '浅海碳酸盐沉积固结' },
            { label: '结构构造', value: '可见生物碎屑与层理' },
            { label: '判别要点', value: '稀盐酸剧烈起泡' },
          ],
        },
        {
          name: '大理岩',
          badge: '变质岩',
          rows: [
            { label: '成因环境', value: '石灰岩受热/区域变质重结晶' },
            { label: '结构构造', value: '等粒变晶结构、块状构造' },
            { label: '判别要点', value: '糖粒状断口、稀盐酸起泡' },
          ],
        },
      ],
    },
    reply: '概念对照已展示。',
  },
  { id: 'raster_grid_inspector', props: { mode: 'd8_hydrology', preset: 'confluence' }, reply: 'D8 栅格已展示。' },
  { id: 'spatial_geometry_lab', props: { mode: 'spatial_sql_filter' }, reply: 'PostGIS 两阶段过滤已展示。' },
  { id: 'spectral_band_lab', props: { redChannel: 'nir', greenChannel: 'red', blueChannel: 'green' }, reply: '遥感光谱已展示。' },
  { id: 'survey_gnss_geometry', props: { mode: 'gnss_trilateration_dop' }, reply: 'GNSS DOP 已展示。' },
  { id: 'choropleth_classifier', props: { method: 'jenks', classes: 5 }, reply: '专题分级已展示。' },
  { id: 'spatial_structure_stepper', props: { mode: 'dijkstra', step: 2 }, reply: 'Dijkstra 步进已展示。' },
  { id: 'profile_cross_section', props: { mode: 'terrain_profile', observerHeightM: 10 }, reply: '地形剖面已展示。' },
];

try {
  const base = server.resolvedUrls.local[0];
  let mockQueue = [];

  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (url.includes('/mock/chat/completions')) {
      const next = mockQueue.shift();
      return route.fulfill({
        json: next ?? { choices: [{ message: { content: '默认回复。' } }] },
      });
    }
    if (url.startsWith(base)) return route.continue();
    return route.abort();
  });

  function queuePrimitiveTurn(callId, primitiveId, props, reply) {
    mockQueue.push({
      choices: [
        {
          message: {
            content: '',
            tool_calls: [
              {
                id: callId,
                type: 'function',
                function: {
                  name: 'render_gis_primitive',
                  arguments: JSON.stringify({ primitiveId, props }),
                },
              },
            ],
          },
        },
      ],
    });
    mockQueue.push({ choices: [{ message: { content: reply } }] });
  }

  async function configureMockProvider() {
    await page.evaluate(async () => {
      const { updateProviderState, createProviderFromPreset } = await import('/src/agent/providers/registry.ts');
      const profile = createProviderFromPreset('openai', 'mock');
      updateProviderState(() => ({
        providers: [
          {
            ...profile,
            baseUrl: location.origin + '/mock',
            requiresApiKey: false,
            enabled: true,
            models: [{ id: 'gpt-4o', tools: true }],
          },
        ],
        activeProviderId: 'mock',
        activeModelId: 'gpt-4o',
      }));
    });
  }

  // ---------------------------------------------------------------------------
  // 1. Narrow teaching drawer (~366px) on #/curriculum/earth: all 8 primitives + Light & Dark + KB fail-closed
  // ---------------------------------------------------------------------------
  await page.goto(base + '#/curriculum/earth', { waitUntil: 'domcontentloaded' });
  await page.locator('.teaching-launch').waitFor({ timeout: 15000 });
  await configureMockProvider();
  // The course route publishes chapter context after its lazy modules load.
  // Opening before that remounts TeachingSession and discards the first interaction.
  await page.waitForLoadState('networkidle');
  await page.evaluate(()=>document.fonts.ready);
  await page.locator('.teaching-launch').click();
  await expect(page.locator('.compact-agent-drawer')).toBeVisible();

  for (let i = 0; i < ALL_PRIMITIVES.length; i += 1) {
    const spec = ALL_PRIMITIVES[i];
    // Test DeepSeek call_0 reuse on every turn!
    queuePrimitiveTurn('call_0', spec.id, spec.props, spec.reply);
    await page.locator('.compact-agent-composer textarea').fill(`请展示原语 ${spec.id}`);
    await page.locator('.compact-agent-composer button[type="submit"]').click();

    const card = page.locator(`.gis-primitive-card[data-primitive-id="${spec.id}"]`).last();
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.compact-agent-messages')).toContainText(spec.reply, { timeout: 15000 });
    await expect(page.locator('.compact-agent-composer button[type="submit"]')).toBeVisible({ timeout: 15000 });

    if (spec.id !== 'concept_flow_card') {
      for (const dark of [true, false]) {
        await page.evaluate((isDark) => {
          if (isDark) document.documentElement.setAttribute('data-theme', 'dark');
          else document.documentElement.removeAttribute('data-theme');
        }, dark);
        const layout = await card.evaluate((el) => {
          const svg = el.querySelector('.gis-prim-svg');
          const labelSizes = [...el.querySelectorAll('.gis-prim-svg text')].map((t) =>
            parseFloat(getComputedStyle(t).fontSize) * t.getScreenCTM().a,
          );
          return {
            figureTop: svg.getBoundingClientRect().top - el.getBoundingClientRect().top,
            minSize: Math.min(...labelSizes),
            overflow: el.scrollWidth - el.clientWidth,
          };
        });
        assert.ok(layout.figureTop <= 110, `${spec.id} starts at ${layout.figureTop}px`);
        assert.ok(layout.minSize >= 13, `${spec.id} SVG label too small: ${layout.minSize}`);
        assert.ok(layout.overflow <= 2, `${spec.id} overflow (dark=${dark})`);
      }
    }
    if (spec.id === 'spectral_band_lab') {
      await card.locator('.gis-spectral-targets summary').click();
      await card.getByRole('button', { name: '湿润土壤' }).click();
      await expect(card.locator('tbody tr')).toHaveCount(4);
      await card.locator('.gis-spectral-targets summary').click();
      await card.getByLabel('光谱指数').selectOption('NDWI');
      await expect(card.locator('th').last()).toHaveText('NDWI');
      await card.locator('.gis-prim-more summary').click();
      await expect(card.locator('.tactile-slider').first()).toBeVisible();
      await card.getByRole('button', { name: '复位' }).click();
      await expect(card.locator('tbody tr')).toHaveCount(3);
      await expect(card.getByLabel('光谱指数')).toHaveValue('NDVI');
    }
    if (spec.id === 'spatial_structure_stepper') {
      await card.getByRole('button', { name: '下一步' }).click();
      await expect(card).toContainText('步 4 / 7');
      await card.getByRole('button', { name: '上一步' }).click();
    }
    // Check layout invariants: no horizontal overflow, zero native <input type="range">, readable >= 13px body text
    const metrics = await card.evaluate((el) => {
      const nativeRanges = el.querySelectorAll('input[type="range"]').length;
      const body = el.querySelector('.gis-prim-body');
      const bodyFontSize = body ? parseFloat(getComputedStyle(body).fontSize) : 13;
      const kbBars = el.querySelectorAll('.gis-kb-bar').length;
      return {
        overflowX: el.scrollWidth - el.clientWidth,
        nativeRanges,
        bodyFontSize,
        kbBars,
      };
    });
    assert.ok(metrics.overflowX <= 2, `[narrow/light] ${spec.id} horizontal overflow=${metrics.overflowX}`);
    assert.equal(metrics.nativeRanges, 0, `${spec.id} must use TactileSlider instead of native range`);
    assert.ok(metrics.bodyFontSize >= 13, `${spec.id} fontSize must be >= 13px, got ${metrics.bodyFontSize}`);
    // Fail-closed: no AGIS_LOCAL_KB_DIR configured -> zero KB bar noise
    assert.equal(metrics.kbBars, 0, `${spec.id} must fail-closed without local KB`);

    if (spec.id === 'concept_flow_card') {
      await expect(card.locator('[role="tablist"]')).toHaveCount(0);
      await expect(card).toContainText('成因环境');
      await expect(card).not.toContainText('典型适用');
      await expect(card).not.toContainText('深入追问此概念');
    }
  }

  // Verify pipeline-only natural earth evolution card: no 'GIS / 遥感处理流水线' & no '算子' jargon
  queuePrimitiveTurn(
    'call_pipe_1',
    'concept_flow_card',
    {
      mode: 'pipeline',
      steps: [
        {
          title: '1. 湿热沼泽繁盛',
          summary: '石松类高速固碳',
          rows: [
            { label: '环境条件', value: '低纬度湿热沼泽' },
            { label: '关键过程', value: '植物快速生长与大量落叶' },
            { label: '阶段结果', value: '丰富有机质来源' },
          ],
        },
        {
          title: '2. 缺氧堆积泥炭',
          summary: '水体缺氧抑制分解',
          rows: [
            { label: '环境条件', value: '滞水缺氧沼泽底床' },
            { label: '关键过程', value: '细菌分解受抑、遗体埋藏' },
            { label: '阶段结果', value: '形成巨厚泥炭层' },
          ],
        },
      ],
    },
    '石炭纪成煤阶段已展示。',
  );
  await page.locator('.compact-agent-composer textarea').fill('讲讲石炭纪高氧成煤期');
  await page.locator('.compact-agent-composer button[type="submit"]').click();
  const pipeCard = page.locator('.gis-primitive-card[data-primitive-id="concept_flow_card"]').last();
  await expect(pipeCard).toBeVisible({ timeout: 15000 });
  await expect(pipeCard.locator('[role="tablist"]')).toHaveCount(0);
  await expect(pipeCard).toContainText('环境条件');
  await expect(pipeCard).not.toContainText('GIS / 遥感处理流水线');
  await expect(pipeCard).not.toContainText('算子');
  await expect(pipeCard.getByRole('button', { name: '复位' })).toHaveCount(0);
  const proseFont = await pipeCard.locator('.gis-prim-prose-value').first().evaluate((el) => getComputedStyle(el).fontFamily);
  assert.equal(/mono|consolas|courier/i.test(proseFont), false, `Chinese prose must not use monospace: ${proseFont}`);
  await expect(page.locator('.compact-agent-messages')).toContainText('石炭纪成煤阶段已展示。', { timeout: 15000 });

  // Test interactive slider + follow-up fill (does not auto-send) + Zoom Modal + Escape on profile_cross_section
  const profCard = page.locator('.gis-primitive-card[data-primitive-id="profile_cross_section"]').last();
  const notes = profCard.locator('.gis-card-meta details');
  await notes.locator('summary').click();
  await expect(notes.locator('p')).toContainText('地形纵断面');
  await notes.locator('summary').click();
  const composer=page.locator('.compact-agent-composer textarea');
  const suggestion=page.locator('.gis-suggest');
  const tower=profCard.getByRole('slider').first();
  await tower.press('ArrowRight');
  await expect(suggestion).toBeVisible();
  await composer.press('Escape');
  await expect(suggestion).toHaveCount(0);
  await composer.fill('保留这份草稿');
  await tower.press('ArrowRight');
  await expect(composer).toHaveValue('保留这份草稿');
  await expect(suggestion).toHaveCount(0);
  await composer.fill('');
  await tower.press('ArrowLeft');
  await expect(suggestion).toBeVisible();
  await composer.press('Tab');
  const draftVal = await page.locator('.compact-agent-composer textarea').inputValue();
  assert.ok(draftVal.includes('地形纵断面'), `Expected live summary filled into composer, got: ${draftVal}`);

  await profCard.getByRole('button', { name: '放大原图' }).click();
  await expect(page.locator('.gis-widget-modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.gis-widget-modal')).toHaveCount(0);
  await expect(page.locator('.compact-agent-drawer')).toBeVisible();

  // Toggle dark theme in place & verify dark obsidian adaptation without overflow
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  const darkCheck = await profCard.evaluate((el) => {
    const body = el.querySelector('.gis-prim-body');
    return {
      overflowX: el.scrollWidth - el.clientWidth,
      bg: body ? getComputedStyle(body).backgroundColor : '',
    };
  });
  assert.ok(darkCheck.overflowX <= 2, `[narrow/dark] profile_cross_section overflow=${darkCheck.overflowX}`);
  assert.notEqual(darkCheck.bg, 'rgb(255, 255, 255)', 'Dark mode primitive body must not stay hardcoded white');

  // Verify dev-only KB grounding renders cleanly when a verified snapshot is injected
  await page.evaluate(async () => {
    const { parseLocalKb, setLocalKbSnapshotForTests } = await import('/src/agent/gis-blocks/local-kb.ts');
    const snap = parseLocalKb(
      {
        schema_version: '1.0',
        generated_at: '2026-12-25T00:00:00Z',
        entries: [
          {
            id: 'term-dem',
            term: '数字高程模型',
            en: 'Digital Elevation Model',
            aliases: ['DEM'],
            domain: 'terrain-hydrology',
            shortDef: '用规则格网记录地表高程的栅格数据。',
            pitfall: '需区分裸露地表 DEM 与含建筑植被的 DSM。',
            contextGuard: null,
            source: { citationId: 'cite-dem' },
            verified: true,
          },
          {
            id: 'term-slope',
            term: '坡度',
            en: 'Slope',
            aliases: [],
            domain: 'terrain-hydrology',
            shortDef: '地表某处倾斜程度。',
            pitfall: null,
            contextGuard: null,
            source: { citationId: 'cite-dem' },
            verified: true,
          },
        ],
      },
      {
        schema_version: '1.0',
        generated_at: '2026-12-25T00:00:00Z',
        sources: [
          {
            source_id: 'src-1',
            title: '测试地形教材',
            author: 'AGISTutor',
            edition: '1',
            year: 2026,
            url: null,
            isbn: null,
            license: 'agistutor-own',
            license_url: null,
            visibility: 'open-public',
            attribution: null,
            source_tier: 'courseware',
          },
        ],
        citations: [
          {
            citation_id: 'cite-dem',
            source_id: 'src-1',
            chapter: '地形分析',
            section: '剖面',
            locator: { kind: 'course', courseId: 'web3d' },
            excerpt: null,
            excerpt_mode: 'reference-only',
            status: 'verified',
          },
        ],
      },
      {
        schema_version: '1.0',
        generated_at: '2026-12-25T00:00:00Z',
        relations: [
          {
            id: 'rel-dem-slope',
            from: 'term-dem',
            to: 'term-slope',
            type: 'prerequisite',
            citationId: 'cite-dem',
            note: 'DEM 是坡度计算输入。',
          },
        ],
      },
    );
    setLocalKbSnapshotForTests(snap);
  });

  // Trigger a fresh primitive turn so KbGroundingBar mounts with the verified snapshot
  queuePrimitiveTurn('call_kb_1', 'profile_cross_section', { mode: 'terrain_profile' }, '已核验地形剖面。');
  await page.locator('.compact-agent-composer textarea').fill('再看地形剖面');
  await page.locator('.compact-agent-composer button[type="submit"]').click();
  const groundedCard = page.locator('.gis-primitive-card[data-primitive-id="profile_cross_section"]').last();
  await expect(groundedCard.locator('.gis-kb-bar')).toBeVisible({ timeout: 15000 });
  await expect(groundedCard.locator('.gis-kb-pitfall')).toContainText('DSM');
  await expect(page.locator('.compact-agent-messages')).toContainText('已核验地形剖面。', { timeout: 15000 });

  // Verify gisBlocks=false graceful text degradation
  await page.evaluate(async () => {
    const { setDevReplyOverride } = await import('/src/agent/ui/reply-prefs.ts');
    setDevReplyOverride({ gisBlocks: false });
  });
  await expect(page.locator('.gis-widget-degraded').last()).toBeVisible({ timeout: 5000 });
  await page.evaluate(async () => {
    const { setLocalKbSnapshotForTests } = await import('/src/agent/gis-blocks/local-kb.ts');
    const { setDevReplyOverride } = await import('/src/agent/ui/reply-prefs.ts');
    setLocalKbSnapshotForTests(null);
    setDevReplyOverride(null);
  });

  // ---------------------------------------------------------------------------
  // 2. Desktop Studio (#/studio, 1280px wide) check for wide-layout primitives
  // ---------------------------------------------------------------------------
  await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  await page.goto(base + '#/studio', { waitUntil: 'domcontentloaded' });
  await page.locator('.studio-composer textarea').waitFor({ timeout: 15000 });
  await configureMockProvider();

  queuePrimitiveTurn('call_st_1', 'spatial_geometry_lab', { mode: 'spatial_sql_filter' }, 'PostGIS 过滤完成。');
  await page.locator('.studio-composer textarea').fill('演示 PostGIS 两阶段空间查询');
  await page.locator('.studio-composer button[type="submit"]').click();

  const studioCard = page.locator('.gis-primitive-card[data-primitive-id="spatial_geometry_lab"]').last();
  await expect(studioCard).toBeVisible({ timeout: 15000 });
  await expect(studioCard).toContainText('剔除假阳性');
  const studioOverflow = await studioCard.evaluate((el) => el.scrollWidth - el.clientWidth);
  assert.ok(studioOverflow <= 2, `[studio/1280] spatial_geometry_lab overflow=${studioOverflow}`);

  report(errors);
  assert.equal(errors.length, 0, `Unexpected browser errors:\n${errors.join('\n')}`);
  console.log('PASS: gis-primitives-browser (8 primitives × narrow/desktop × light/dark + KB fail-closed)');
} finally {
  await browser.close();
  await server.close();
}
