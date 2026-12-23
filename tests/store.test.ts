import { beforeEach, expect, it, vi } from 'vitest';
import { initialData, STORAGE_KEY, validateData } from '../src/storage';
import { clone } from '../src/model';
let values: Map<string, string>;
it('중도 종료 취소는 종료 전 상태를 그대로 복구', async () => {
  const { store } = await import('../src/store');
  store.start();
  store.action({ type: 'roll', result: 5 });
  store.action({ type: 'tick' });
  const before = clone(store.get().game);
  store.action({ type: 'end' });
  expect(store.get().game?.phase).toBe('FINISHED');
  store.undo();
  expect(store.get().game).toEqual(before);
});
beforeEach(() => {
  vi.resetModules();
  values = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
  });
});
it('실행 취소로 위치·차례·휴식·미션·기록 전체 복구', async () => {
  const d = initialData();
  Object.assign(d.sets[0].cells[1], {
    effect: 'rest',
    effectEnabled: true,
    value: 3,
    missionEnabled: true,
    text: '테스트',
  });
  values.set(STORAGE_KEY, JSON.stringify(d));
  const { store } = await import('../src/store');
  store.start();
  const before = clone(store.get().game);
  store.action({ type: 'roll', result: 1 });
  for (let i = 0; i < 3; i++) store.action({ type: 'tick' });
  expect(store.get().game?.phase).toBe('WAITING_MISSION');
  store.action({ type: 'mission', skipped: false });
  store.action({ type: 'tick' });
  store.action({ type: 'tick' });
  expect(store.get().game?.rest.owner).toBe(3);
  store.undo();
  expect(store.get().game).toEqual(before);
  expect(store.get().undo).toHaveLength(0);
  expect(validateData(JSON.parse(values.get(STORAGE_KEY)!)).game).toEqual(before);
});
it('목적지 선택 중 실행 취소로 확정 주사위도 복구', async () => {
  const d = initialData();
  Object.assign(d.sets[0].cells[1], { effect: 'choose', effectEnabled: true });
  values.set(STORAGE_KEY, JSON.stringify(d));
  const { store } = await import('../src/store');
  store.start();
  const before = clone(store.get().game);
  store.action({ type: 'roll', result: 1 });
  for (let i = 0; i < 4; i++) store.action({ type: 'tick' });
  expect(store.get().game?.phase).toBe('WAITING_OWNER_SELECTION');
  store.undo();
  expect(store.get().game).toEqual(before);
});
it('추가 굴림·승리 이후 실행 취소 가능', async () => {
  const d = initialData();
  Object.assign(d.sets[0].cells[1], { effect: 'reroll', effectEnabled: true, value: 3 });
  values.set(STORAGE_KEY, JSON.stringify(d));
  const { store } = await import('../src/store');
  store.start();
  store.action({ type: 'roll', result: 1 });
  for (let i = 0; i < 5; i++) store.action({ type: 'tick' });
  expect(store.get().game?.extra).toBe(2);
  const before = clone(store.get().game);
  store.action({ type: 'manual', player: 'owner', destination: 70, trigger: false });
  for (let i = 0; i < 70; i++) store.action({ type: 'tick' });
  expect(store.get().game?.phase).toBe('FINISHED');
  store.undo();
  expect(store.get().game).toEqual(before);
});
it('세트 편집은 활성 게임 스냅샷을 변경하지 않음', async () => {
  const { store } = await import('../src/store');
  store.start();
  const set = clone(store.get().sets[0]);
  set.cells[0].text = '테스트 변경';
  store.saveSet(set);
  expect(store.get().game?.snapshot.cells[0].text).toBe('');
  expect(store.get().sets[0].cells[0].text).toBe('테스트 변경');
});
it('복제 세트는 원본과 분리되고 마지막 세트는 삭제되지 않음', async () => {
  const { store } = await import('../src/store');
  const first = clone(store.get().sets[0]);
  store.deleteSet(first.id);
  expect(store.get().sets).toHaveLength(1);
  store.addSet('복제', first);
  const copied = clone(store.get().sets[1]);
  copied.cells[0].text = '테스트';
  store.saveSet(copied);
  expect(store.get().sets[0].cells[0].text).toBe('');
  store.deleteSet(copied.id);
  expect(store.get().activeSet).toBe(first.id);
});
it('저장 실패를 사용자 경고로 표시', async () => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => {
      throw new Error('quota');
    },
  });
  const { store } = await import('../src/store');
  store.start();
  expect(store.warning()).toContain('자동 저장에 실패');
  expect(store.get().game).not.toBeNull();
});
