import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures/base';
import { APP_BASE_PATH } from '../helpers/constants';

async function openAssets(page: Page): Promise<void> {
  await page.goto(`${APP_BASE_PATH}/harness-management`);
  await page.locator('#harness-tab-assets').click();
  await expect(page.locator('.asset-card').first()).toBeVisible();
}

test.describe('批量发布 Mock 完整流程', () => {
  test.skip(process.env.VITE_SKILL_MARKET_TRANSPORT === 'http', '需要 Mock 模式');

  test('三类资产支持搜索、组织单选、提交和重新打开后的清单更新', async ({ page }) => {
    await openAssets(page);
    for (const type of ['Agent', 'Skill', 'Command']) {
      await page.getByRole('button', { name: type, exact: true }).click();
      const trigger = page.getByRole('button', { name: '批量发布', exact: true });
      await trigger.click();
      const dialog = page.getByRole('dialog', { name: `批量发布 · ${type}` });
      const rows = dialog.locator('.batch-publish__row');
      await expect(rows).toHaveCount(12);
      await expect(dialog.getByRole('radio', { checked: true })).toHaveCount(1);
      await expect(dialog.getByRole('button', { name: '发布 0 项', exact: true })).toBeDisabled();
      const name = (await rows.first().locator('.batch-publish__name').innerText()).trim();
      await rows.first().getByRole('button').click();
      await dialog.getByRole('searchbox').fill(` ${name.toUpperCase()} `);
      await expect(rows).toHaveCount(1);
      await dialog.getByRole('searchbox').fill('没有这项资产');
      await expect(dialog).toContainText('未找到匹配的资产');
      await expect(dialog.getByRole('region', { name: '发布池' })).toContainText(name);
      await dialog.getByRole('searchbox').fill('');
      await rows.nth(1).getByRole('button').click();
      await dialog.getByRole('radio', { name: /^云山组织/ }).click();
      await expect(dialog.getByRole('alert')).toContainText('将清空当前发布池（2 项）');
      await dialog.getByRole('button', { name: '取消切换' }).click();
      await expect(dialog.getByRole('radio', { name: /^扶摇组织/ })).toBeChecked();
      await dialog.getByRole('radio', { name: /^云山组织/ }).click();
      await dialog.getByRole('button', { name: '确认切换' }).click();
      await expect(dialog.getByRole('region', { name: '发布池' })).toContainText('0/10');
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText(`运维巡检 ${type}`);
      await expect(rows.first()).not.toContainText(name);
      await rows.first().getByRole('button').click();
      await dialog.getByRole('button', { name: `移除 运维巡检 ${type}`, exact: true }).click();
      await expect(dialog.getByRole('button', { name: '发布 0 项', exact: true })).toBeDisabled();
      await rows.first().getByRole('button').click();
      await dialog.getByRole('button', { name: '发布 1 项', exact: true }).click();
      await expect(dialog.getByRole('region', { name: '批量发布结果' })).toContainText(
        '已受理 1 项，未受理 0 项',
      );
      await expect(dialog).toContainText('将在后台发布');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await trigger.click();
      await expect(dialog.getByRole('radio', { name: /^云山组织/ })).toHaveCount(0);
      await dialog.getByRole('radio', { name: /^扶摇组织/ }).press('ArrowRight');
      await expect(dialog.getByRole('radio', { checked: true })).toHaveCount(1);
      await expect(dialog.getByRole('radio', { name: /^海川组织/ })).toBeChecked();
      await dialog.getByRole('button', { name: '关闭批量发布' }).click();
    }
    await page.getByRole('button', { name: 'Extension', exact: true }).click();
    await expect(page.getByRole('button', { name: '批量发布', exact: true })).toBeDisabled();
  });

  test('最多十项，查询后台结果并重试失败任务', async ({ page }, testInfo) => {
    await openAssets(page);
    await page.getByRole('button', { name: '批量发布', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const rows = dialog.locator('.batch-publish__row');
    await expect(rows).toHaveCount(12);
    for (let index = 0; index < 10; index += 1) await rows.nth(index).getByRole('button').click();
    await expect(dialog.getByRole('region', { name: '发布池' })).toContainText('10/10');
    await expect(rows.nth(10).getByRole('button')).toBeDisabled();
    await dialog.getByRole('searchbox').fill('需求澄清');
    await expect(rows).toHaveCount(1);
    await expect(rows.first().getByRole('button')).toBeDisabled();
    await dialog.getByRole('button', { name: '移除 交付协同 Agent', exact: true }).click();
    await rows.first().getByRole('button').click();
    await dialog.getByRole('button', { name: '发布 10 项', exact: true }).click();
    const result = dialog.getByRole('region', { name: '批量发布结果' });
    await expect(result).toContainText('已受理 10 项，未受理 0 项');
    const retry = result.getByRole('button', { name: '重试 失败根因分析 Agent', exact: true });
    await expect(async () => {
      await result.getByRole('button', { name: '刷新进度' }).click();
      await expect(retry).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 8000, intervals: [500] });
    await dialog.screenshot({ path: testInfo.outputPath('batch-publish-results.png') });
    await retry.click();
    await expect(retry).toHaveCount(0);
    const failedRow = result
      .locator('.batch-publish__result-row')
      .filter({ hasText: '失败根因分析 Agent' });
    await expect(async () => {
      await result.getByRole('button', { name: '刷新进度' }).click();
      await expect(failedRow).toContainText('发布成功', { timeout: 500 });
    }).toPass({ timeout: 8000, intervals: [500] });
    await dialog.getByRole('button', { name: '继续选择' }).click();
    await expect(rows).toHaveCount(2);
    await expect(dialog.getByRole('region', { name: '发布池' })).toContainText('0/10');
  });

  test('窄屏窗口和结果页底部操作可见', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openAssets(page);
    await page.getByRole('button', { name: '批量发布', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('.batch-publish__row')).toHaveCount(12);
    const box = (await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    await expect(dialog.getByRole('button', { name: '取消', exact: true })).toBeInViewport();
    await dialog.locator('.batch-publish__row').first().getByRole('button').click();
    await dialog.getByRole('button', { name: '发布 1 项' }).click();
    await expect(dialog.getByRole('region', { name: '批量发布结果' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '关闭', exact: true })).toBeInViewport();
    await dialog.screenshot({ path: testInfo.outputPath('batch-publish-mobile.png') });
  });
});

test.describe('HTTP 模式资产列表', () => {
  test.skip(process.env.VITE_SKILL_MARKET_TRANSPORT !== 'http', '需要 HTTP 模式');

  test('资产列表正常加载，且没有批量发布入口', async ({ page }) => {
    await page.addInitScript(() =>
      sessionStorage.setItem(
        '__skill_market_parent_context_v1__',
        JSON.stringify({
          type: 'Skill_Square_Init',
          userId: 'batch-user',
          userName: '资产列表用户',
          departmentList: [
            { deptId: 'dept-1', deptCode: '031562', deptName: '云核软件部', deptLevel: 1 },
          ],
        }),
      ),
    );

    await page.route('**/api/**', async (route) => {
      const { pathname } = new URL(route.request().url());
      if (!pathname.startsWith('/api/')) return route.fallback();
      let data: unknown = [];
      if (pathname.endsWith('/permission/user-depts')) {
        data = {
          ownedOrgs: [
            { deptName: '云核软件部', deptCode: '031562', path: ['云核软件部'], levelNo: 1 },
          ],
          adminOrgs: [],
        };
      } else if (pathname.endsWith('/components/query')) {
        data = {
          records: [
            {
              name: '仅列表中的 Agent',
              type: 'AGENT',
              latestVersion: 'v1.0.0',
              status: '待发布',
              category: '部门级/云核软件部',
              dimType: '部门级',
              dimCode: '031562',
              dimName: '云核软件部',
              canPublish: true,
            },
          ],
          total: 1,
          pageNo: 1,
          pageSize: 30,
        };
      }
      await route.fulfill({ json: { meta: { success: true, message: 'OK' }, data } });
    });

    await openAssets(page);
    await expect(page.locator('.asset-card').first()).toContainText('仅列表中的 Agent');
    await expect(page.getByRole('button', { name: '批量发布', exact: true })).toHaveCount(0);
  });
});
