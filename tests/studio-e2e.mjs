import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';

const { browser, page, errors } = await launch();

try {
  // 1. Agent-First #/studio loads instantaneously with ZERO RustGIS iframe mounted
  await page.goto(`${base}/#/studio`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.studio-title')).toHaveText('AGISTutor Agent 工作台', { timeout: 15000 });
  await expect(page.locator('iframe.studio-iframe')).toHaveCount(0);

  // 2. Verify zero native <select> in Agent header & open custom searchable Model Picker Popover
  await expect(page.locator('.agent-model-bar select')).toHaveCount(0);
  await page.getByRole('button', { name: '选择当前模型' }).click();
  await expect(page.getByRole('dialog', { name: '模型选择列表' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: '搜索模型' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: '模型选择列表' })).toHaveCount(0);

  // 3. Open Model Manager modal and verify custom selects (no native <select>) + controls
  await page.getByRole('button', { name: '设置', exact: true }).click();
  const modal = page.getByRole('dialog', { name: '工作台设置' });
  await expect(modal).toBeVisible();
  await expect(modal.locator('select')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '测试连接' })).toBeVisible();
  await expect(page.getByRole('button', { name: '刷新模型列表' })).toBeVisible();

  // Add DeepSeek preset, fill API Key, and activate deepseek-chat so we can send a streaming turn
  await page.getByRole('button', { name: '添加服务' }).click();
  await page.locator('.agent-preset-chip').filter({ hasText: 'DeepSeek' }).click();
  await page.locator('#pm-apikey').fill('sk-test-key');
  await page.locator('.agent-model-chip').filter({ hasText: 'deepseek-chat' }).first().click();
  await page.getByRole('button', { name: '关闭', exact: true }).click();

  // 4. Verify SSE streaming + Markdown code block + reasoning disclosure
  await page.route('https://api.deepseek.com/v1/chat/completions', async (route) => {
    const sse = [
      'data: {"choices":[{"delta":{"reasoning_content":"先分析投影选择"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"### 投影建议\\n\\n推荐使用 `Equal Earth` 投影：\\n\\n```sql\\nSELECT ST_Transform(geom, 8857) FROM china;\\n```"}}]}\n\n',
      'data: [DONE]\n\n',
    ].join('');
    await route.fulfill({
      status: 200,
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'access-control-allow-origin': '*',
      },
      body: sse,
    });
  });

  const textarea = page.locator('.studio-composer textarea');
  await textarea.fill('中国人口密度专题图用什么投影？');
  await page.getByRole('button', { name: '发送' }).click();

  await expect(page.locator('.agent-md-h3')).toContainText('投影建议', { timeout: 10000 });
  await expect(page.locator('.agent-md-codeblock')).toContainText('ST_Transform(geom, 8857)');
  const chain = page.locator('.agent-chain-toggle').last();
  await expect(chain).toHaveAttribute('aria-expanded','false');
  await chain.click();
  await page.locator('.agent-reasoning-toggle').last().click();
  await expect(page.locator('.agent-reasoning-body').last()).toContainText('先分析投影选择');

  await page.screenshot({ path: '.verification/studio-v2-light.png' });

  // 5. Open RustGIS → verify center-top floating bar (关闭 & 释放)
  await page.getByRole('button', { name: '打开 RustGIS 画布', exact: true }).click();
  await expect(page.locator('iframe.studio-iframe')).toHaveCount(1);
  const floatBar = page.locator('.studio-canvas-float-bar');
  await expect(floatBar).toBeVisible();
  await expect(floatBar.getByRole('button', { name: '导出工程' })).toBeEnabled({ timeout: 45000 });
  await expect(floatBar.locator('.studio-status-bar')).toHaveCount(0);

  await page.screenshot({ path: '.verification/studio-v2-light-split.png' });

  // 6. Click 关闭 (hide while preserving iframe) → iframe stays mounted (count=1), button becomes 恢复 RustGIS
  await floatBar.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(page.locator('.studio-canvas-pane')).toHaveClass(/is-hidden/);
  await expect(page.locator('iframe.studio-iframe')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '恢复 RustGIS' })).toBeVisible();

  // 7. Click 恢复 RustGIS → instant restore in Dark Mode
  await page.getByRole('button',{name:'设置',exact:true}).click();
  await page.getByRole('button',{name:'偏好',exact:true}).click();
  await page.getByRole('switch',{name:'深色主题'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '恢复 RustGIS' }).click();
  await expect(page.locator('.studio-canvas-pane')).not.toHaveClass(/is-hidden/);
  await expect(floatBar.getByRole('button', { name: '导出工程' })).toBeEnabled();

  await page.waitForTimeout(600);
  await page.screenshot({ path: '.verification/studio-v2-dark-split.png' });

  // 8. Click 释放 → unmounts iframe completely (count=0)
  await floatBar.getByRole('button', { name: '释放', exact: true }).click();
  await expect(page.locator('iframe.studio-iframe')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '打开 RustGIS 画布', exact: true })).toBeVisible();

  report(errors, 'Studio v2.1 hide/release & native UI E2E passed');
} finally {
  await browser.close();
}
