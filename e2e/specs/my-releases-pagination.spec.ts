import { expect, test } from '../fixtures/base';
import { APP_BASE_PATH } from '../helpers/constants';

test('我的发布可以翻页和调整每页条数，概览保持全量统计', async ({ page }) => {
  test.skip(process.env.VITE_SKILL_MARKET_TRANSPORT === 'http', '使用内置的发布记录验证分页');
  await page.goto(`${APP_BASE_PATH}/skill-square?tab=releases`);

  const pager = page.getByRole('navigation', { name: '我的发布分页' });
  const rows = page.locator('.my-release-data-row');
  const overview = page.locator('.mine-status-overview .metric-value');
  await expect(rows).toHaveCount(16);
  await expect.poll(async () => Number(await overview.first().textContent())).toBeGreaterThan(16);
  const counts = await overview.allTextContents();
  const firstSkill = await rows.first().locator('.skill-name').innerText();

  await pager.getByRole('button', { name: '下一页' }).click();
  await expect(pager.getByRole('button', { name: '第 2 页', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(rows).toHaveCount(16);
  await expect(rows.first().locator('.skill-name')).not.toHaveText(firstSkill);

  const jump = pager.getByRole('spinbutton', { name: '跳转页码' });
  await jump.fill('1');
  await jump.press('Enter');
  await expect(rows.first().locator('.skill-name')).toHaveText(firstSkill);

  await pager.getByRole('combobox', { name: '每页条数' }).click();
  await page.getByRole('option', { name: '20条/页', exact: true }).click();
  await expect(rows).toHaveCount(20);
  await pager.getByRole('button', { name: '下一页' }).click();
  await expect(jump).toHaveValue('2');

  await page.getByRole('tablist', { name: '我的发布筛选' })
    .getByRole('button', { name: '个人级', exact: true })
    .click();
  await expect(pager.getByRole('button', { name: '第 1 页', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(overview).toHaveText(counts);
});
