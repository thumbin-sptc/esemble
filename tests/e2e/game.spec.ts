import { test, expect } from '@playwright/test';
import { initialData } from '../../src/storage';
import { newGame } from '../../src/engine';
import { defaults } from '../../src/model';
import type { Data } from '../../src/model';
const key = 'esemble.v1';
test('이동 중 재접속은 남은 거리만 적용하고 재실행하지 않음', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-24T00:00:00') });
  await page.clock.pauseAt(new Date('2026-12-24T00:00:00'));
  const d = fixture();
  d.settings.reducedMotion = false;
  d.settings.stepMs = 300;
  d.game = newGame(d.sets[0], d.settings);
  Object.assign(d.game, {
    phase: 'MOVING',
    positions: { owner: 3, cat: 1 },
    pending: 7,
    dice: 6,
    moveKind: 'dice',
    triggerArrival: true,
  });
  await seed(page, d);
  await page.goto('/');
  await expect(page.locator('img[src$="/walk.png"]')).not.toHaveCount(0);
  await page.clock.runFor(300);
  await expect(page.getByLabel('지안 위치 4', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('지안 위치 4', { exact: true })).toBeVisible();
  await page.clock.runFor(1600);
  await expect(page.getByLabel('지안 위치 7', { exact: true })).toBeVisible();
  await expect(page.locator('.turn')).toContainText('고냐니');
  await page.reload();
  await expect(page.getByLabel('지안 위치 7', { exact: true })).toBeVisible();
  await expect(page.locator('.turn')).toContainText('고냐니');
});
test('복귀 포즈와 추가 굴림 복원', async ({ page }) => {
  const d = fixture();
  d.settings.reducedMotion = false;
  d.settings.stepMs = 300;
  d.game = newGame(d.sets[0], d.settings);
  Object.assign(d.game, {
    phase: 'MOVING',
    positions: { owner: 4, cat: 1 },
    pending: 1,
    dice: 2,
    moveKind: 'reset',
    triggerArrival: false,
    extra: 2,
  });
  await seed(page, d);
  await page.goto('/');
  await expect(page.locator('img[src$="/reset.png"]')).not.toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: '주사위 굴리기', exact: true })).toBeEnabled();
  await expect(page.locator('.turn')).toContainText('지안');
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).game.extra, key)).toBe(
    1,
  );
});
test('설정한 보드의 반응형 전환은 논리 위치를 유지', async ({ page, browserName }) => {
  const d = fixture();
  const specials = {
    8: 'reset',
    12: 'forward',
    18: 'choose',
    26: 'reroll',
    32: 'rest',
    39: 'reset',
    45: 'choose',
    53: 'backward',
    61: 'reroll',
    66: 'choose',
  };
  Object.entries(specials).forEach(([n, effect]) =>
    Object.assign(d.sets[0].cells[Number(n) - 1], { effect, effectEnabled: true, value: 2 }),
  );
  d.game = newGame(d.sets[0], d.settings);
  d.game.positions = { owner: 23, cat: 16 };
  d.game.turn = 12;
  d.game.dice = 4;
  await seed(page, d);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(page.getByLabel('지안 위치 23', { exact: true })).toBeVisible();
  await page.screenshot({ path: `docs/${browserName}-showcase-desktop.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 1000 });
  await expect(page.getByLabel('지안 위치 23', { exact: true })).toBeVisible();
  await expect(page.locator('[data-cell="23"] img[src$="/idle.png"]')).toHaveCount(1);
  await expect(page.locator('[data-cell="16"] img[src$="/idle.png"]')).toHaveCount(1);
  await expect(page.locator('[data-cell="18"] .glyph')).toHaveText('★');
  await page.screenshot({ path: `docs/${browserName}-showcase-mobile.png`, fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});
async function seed(page: import('@playwright/test').Page, data: Data) {
  await page.addInitScript(
    ({ key, data }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data));
      Math.random = () => 0;
    },
    { key, data },
  );
}
function fixture() {
  const d = initialData();
  d.settings = { ...defaults, reducedMotion: true };
  return d;
}
async function start(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: '게임 시작하기', exact: true }).click();
  await page.getByRole('button', { name: '함께 시작하기' }).click();
}
test('새 게임 → 미션 → 목적지 선택 → 승리 → 다시 시작', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const d = fixture();
  Object.assign(d.sets[0].cells[1], {
    title: '테스트 제목',
    text: '브라우저 테스트 미션\n두 번째 줄',
    missionEnabled: true,
    effectEnabled: true,
    effect: 'choose',
  });
  Object.assign(d.sets[0].cells[69], {
    title: '도착 테스트',
    text: '마지막 테스트 미션',
    missionEnabled: true,
    effectEnabled: true,
    effect: 'reset',
  });
  await seed(page, d);
  await page.goto('/');
  await start(page);
  await expect(page.locator('.token')).toHaveCount(2);
  await page.getByRole('button', { name: '주사위 굴리기', exact: true }).click();
  await expect(page.getByRole('button', { name: '미션 수행 완료' })).toBeVisible();
  await expect(page.getByText('브라우저 테스트 미션\n두 번째 줄')).toBeVisible();
  await expect(page.locator('img[src$="/mission.png"]')).not.toHaveCount(0);
  await page.screenshot({ path: `docs/${browserName}-mission.png`, fullPage: true });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: '미션 수행 완료' })).toBeVisible();
  await page.getByRole('button', { name: '미션 건너뛰기' }).click();
  await expect(page.getByRole('region', { name: '지안의 목적지 선택' })).toBeVisible();
  await expect(page.locator('img[src$="/select.png"]')).not.toHaveCount(0);
  await page.locator('[data-cell="70"]').click();
  await expect(page.getByLabel('목적지 칸 번호')).toHaveValue('70');
  await page.reload();
  await expect(page.getByRole('region', { name: '지안의 목적지 선택' })).toBeVisible();
  await page.getByLabel('목적지 칸 번호').fill('70');
  await page.getByRole('button', { name: '이동 확정' }).click();
  await expect(page.getByText('마지막 테스트 미션')).toBeVisible();
  await page.getByRole('button', { name: '미션 수행 완료' }).click();
  await expect(page.getByRole('heading', { name: '지안의 승리!' })).toBeVisible();
  await expect(page.locator('img[src$="/win.png"]')).not.toHaveCount(0);
  await expect(page.locator('img[src$="/lose.png"]')).not.toHaveCount(0);
  await page.getByRole('button', { name: '같은 미션 세트로 다시 시작' }).click();
  await page.getByRole('button', { name: '함께 시작하기' }).click();
  await expect(page.getByLabel('지안 위치 1', { exact: true })).toBeVisible();
});
test('미션 편집, 독립 대상, 목록 보기, JSON 내보내기와 가져오기', async ({ page }) => {
  await seed(page, fixture());
  await page.goto('/');
  await page.getByRole('button', { name: '미션 설정', exact: true }).click();
  await page.locator('[data-cell="2"]').click();
  await page.getByRole('switch', { name: '미션 활성화', exact: true }).check();
  await page.getByLabel('미션 제목').fill('임의의 테스트 제목');
  await page.getByLabel('미션 내용').fill('<script>test</script>\n일반 텍스트');
  await page.getByLabel('미션 적용 대상').selectOption('owner');
  await page.getByRole('switch', { name: '특수 기능 활성화', exact: true }).check();
  await page.getByLabel('특수 기능 종류').selectOption('forward');
  await page.getByLabel('특수 기능 적용 대상').selectOption('cat');
  await page.getByLabel('앞으로 이동할 칸 수').fill('4');
  await page.getByRole('button', { name: '저장하기', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('2번 칸을 저장');
  await page.getByRole('button', { name: '목록 보기' }).click();
  await expect(page.getByText('임의의 테스트 제목')).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '↓ JSON 내보내기' }).click();
  const download = await downloadPromise;
  const path = await download.path();
  await page.locator('input[type=file]').setInputFiles(path!);
  await page.getByRole('button', { name: '가져오기', exact: true }).click();
  await expect(page.getByLabel('미션 세트 선택').locator('option')).toHaveCount(2);
  await page.reload();
  await page.getByRole('button', { name: '미션 설정', exact: true }).click();
  await page.getByRole('button', { name: '목록 보기' }).click();
  await expect(page.getByText('임의의 테스트 제목')).toBeVisible();
});
test('애니메이션 중 새로고침, 중복 입력 방지, 전체 상태 되돌리기', async ({ page }) => {
  const d = fixture();
  d.settings.reducedMotion = false;
  d.settings.diceMs = 1200;
  d.game = newGame(d.sets[0], d.settings);
  await seed(page, d);
  await page.goto('/');
  await page.getByRole('button', { name: '주사위 굴리기', exact: true }).click();
  await expect(page.getByRole('button', { name: '주사위 굴리는 중…', exact: true })).toBeDisabled();
  await expect(page.locator('img[src$="/roll.png"]')).not.toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('지안 위치 2', { exact: true })).toBeVisible();
  await expect(page.locator('.turn')).toContainText('고냐니');
  await page.getByRole('button', { name: '← 되돌리기', exact: true }).click();
  await expect(page.getByLabel('지안 위치 1', { exact: true })).toBeVisible();
  await expect(page.locator('.turn')).toContainText('지안');
  await page.getByRole('button', { name: 'Ⅱ 일시정지', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '▶ 이어서 진행', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '▶ 이어서 진행', exact: true }).click();
  await expect(page.getByRole('button', { name: '주사위 굴리기', exact: true })).toBeEnabled();
});
test('세트 스냅샷, 수동 조정, 미션이 안전한 텍스트로 표시', async ({ page }) => {
  const d = fixture();
  Object.assign(d.sets[0].cells[1], { text: '<b>테스트</b>', missionEnabled: true });
  d.game = newGame(d.sets[0], d.settings);
  await seed(page, d);
  await page.goto('/');
  await page.getByRole('button', { name: '미션 설정', exact: true }).click();
  await page.locator('[data-cell="2"]').click();
  await page.getByLabel('미션 내용').fill('수정한 테스트');
  await page.getByRole('button', { name: '저장하기', exact: true }).click();
  await page.getByRole('button', { name: '게임', exact: true }).click();
  await page.getByRole('button', { name: '▶ 이어서 진행', exact: true }).click();
  await page.getByRole('button', { name: '위치 조정', exact: true }).click();
  await page.getByLabel('이동할 칸 번호').fill('2');
  await page.getByLabel('도착 칸의 미션과 기능 실행').check();
  await page.getByRole('button', { name: '위치 조정 확정' }).click();
  await expect(page.getByText('<b>테스트</b>', { exact: true })).toBeVisible();
  await expect(page.locator('.mission-text b')).toHaveCount(0);
});
test('잘못된 JSON과 전체 백업 복원, 초기화 확인', async ({ page }) => {
  await seed(page, fixture());
  await page.goto('/');
  await page.getByRole('button', { name: '환경 설정', exact: true }).click();
  const input = page.getByText('미션 세트 가져오기', { exact: true }).locator('input');
  await input.setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{broken'),
  });
  await expect(page.getByRole('alert')).toBeVisible();
  const promise = page.waitForEvent('download');
  await page.getByRole('button', { name: '전체 데이터 백업', exact: true }).click();
  const download = await promise;
  const path = await download.path();
  await page.getByText('백업 복원', { exact: true }).locator('input').setInputFiles(path!);
  await expect(page.getByRole('dialog', { name: '전체 백업 복원' })).toBeVisible();
  await page.getByRole('button', { name: '복원하기', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('백업을 복원');
  await page.getByRole('button', { name: '전체 데이터 초기화', exact: true }).click();
  await page.getByRole('button', { name: '취소', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
for (const [label, width, height, columns] of [
  ['desktop', 1440, 1000, 10],
  ['tablet', 834, 1112, 10],
  ['mobile', 390, 1000, 7],
  ['small-mobile', 320, 900, 7],
] as const) {
  test(`${label} 레이아웃 · 70칸 · 에셋 · 이전 명칭 없음`, async ({ page, browserName }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width, height });
    await seed(page, fixture());
    await page.goto('/');
    await start(page);
    await expect(page.locator('[data-cell]')).toHaveCount(70);
    const result = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      columns: getComputedStyle(document.querySelector('.board')!).gridTemplateColumns.split(' ')
        .length,
      missing: [...document.images]
        .filter((i) => !i.complete || i.naturalWidth === 0)
        .map((i) => i.src),
      text: document.body.innerText,
    }));
    expect(result.overflow).toBe(false);
    expect(result.columns).toBe(columns);
    expect(result.missing).toEqual([]);
    expect(result.text).not.toMatch(/고양이|오너|OWNER & CAT/);
    expect(errors).toEqual([]);
    await page.screenshot({ path: `docs/${browserName}-${label}.png`, fullPage: true });
    await page.getByRole('button', { name: '환경 설정', exact: true }).click();
    await page.getByRole('switch', { name: '다크 모드', exact: true }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
  });
}
