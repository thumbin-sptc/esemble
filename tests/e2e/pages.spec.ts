import { test, expect } from '@playwright/test';
test('GitHub Pages 하위 경로에서 CSS·JS·모든 포즈와 새로고침', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://127.0.0.1:4174/esemble/');
  await expect(page.getByRole('heading', { name: '에세머블', exact: true })).toBeVisible();
  for (const player of ['owner', 'cat'])
    for (const pose of ['idle', 'roll', 'walk', 'mission', 'select', 'reset', 'win', 'lose']) {
      const response = await request.get(
        `http://127.0.0.1:4174/esemble/characters/${player}/${pose}.png`,
      );
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toBe('image/png');
    }
  const styles = await page.locator('.nav').evaluate((el) => getComputedStyle(el).display);
  expect(styles).toBe('flex');
  await page.getByRole('button', { name: '게임 시작하기', exact: true }).click();
  await page.getByRole('button', { name: '함께 시작하기' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '주사위 굴리기', exact: true })).toBeEnabled();
  expect(errors).toEqual([]);
});
