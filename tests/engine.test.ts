import { describe, it, expect } from 'vitest';
import { boardOrder, defaults, makeSet } from '../src/model';
import type { Cell, Game, Player } from '../src/model';
import { newGame, reduceGame, rollDie } from '../src/engine';
import {
  initialData,
  loadData,
  STORAGE_KEY,
  validateData,
  validateGame,
  validateSet,
} from '../src/storage';
const setWith = (cells: Record<number, Partial<Cell>> = {}) => {
  const s = makeSet();
  Object.entries(cells).forEach(([n, v]) => Object.assign(s.cells[Number(n) - 1], v));
  return s;
};
const gameWith = (cells: Record<number, Partial<Cell>> = {}, chain = false) =>
  newGame(setWith(cells), { ...defaults, chain });
function settle(game: Game, limit = 1200): Game {
  let g = game;
  for (
    let i = 0;
    i < limit &&
    !['WAITING_ROLL', 'WAITING_MISSION', 'WAITING_OWNER_SELECTION', 'PAUSED', 'FINISHED'].includes(
      g.phase,
    );
    i++
  )
    g = reduceGame(g, { type: 'tick' });
  return g;
}
const roll = (g: Game, n = 1) => settle(reduceGame(g, { type: 'roll', result: n }));
const special = (effect: Cell['effect'], value = 1, extra: Partial<Cell> = {}): Partial<Cell> => ({
  effect,
  effectEnabled: true,
  value,
  ...extra,
});
describe('보드와 기본 게임', () => {
  it.each([7, 10])('%i열의 70칸과 연속 경로', (columns) => {
    const b = boardOrder(columns);
    expect(b).toHaveLength(70);
    expect([...b].sort((a, b) => a - b)).toEqual(Array.from({ length: 70 }, (_, i) => i + 1));
    for (let n = 1; n < 70; n++) {
      const i = b.indexOf(n),
        j = b.indexOf(n + 1);
      expect(
        Math.abs(Math.floor(i / columns) - Math.floor(j / columns)) +
          Math.abs((i % columns) - (j % columns)),
      ).toBe(1);
    }
  });
  it('두 플레이어가 1에서 시작하고 시작 미션은 발동하지 않음', () => {
    const g = gameWith({ 1: { text: '테스트', missionEnabled: true } });
    expect(g.positions).toEqual({ owner: 1, cat: 1 });
    expect(g.phase).toBe('WAITING_ROLL');
  });
  it('지안·고냐니·무작위 선공', () => {
    expect(newGame(makeSet(), { ...defaults, first: 'cat' }).current).toBe('cat');
    expect(['owner', 'cat']).toContain(
      newGame(makeSet(), { ...defaults, first: 'random' }).current,
    );
  });
  it('주사위 1~6의 정수', () => {
    const values = Array.from({ length: 1000 }, rollDie);
    expect(values.every((n) => Number.isInteger(n) && n >= 1 && n <= 6)).toBe(true);
    expect(new Set(values).size).toBe(6);
  });
  it('이동과 턴 전환, 동일 칸 허용', () => {
    let g = roll(gameWith(), 4);
    expect(g.positions.owner).toBe(5);
    expect(g.current).toBe('cat');
    g = roll(g, 4);
    expect(g.positions).toEqual({ owner: 5, cat: 5 });
    expect(g.current).toBe('owner');
    expect(g.turn).toBe(3);
  });
  it('주사위 중복 입력과 잘못된 주사위 거부', () => {
    const g = reduceGame(gameWith(), { type: 'roll', result: 4 });
    expect(reduceGame(g, { type: 'roll', result: 5 })).toBe(g);
    const ready = gameWith();
    expect(reduceGame(ready, { type: 'roll', result: 7 })).toBe(ready);
  });
  it('일시정지 및 재개는 처리 상태 보존', () => {
    const g = reduceGame(gameWith(), { type: 'roll', result: 4 });
    const paused = reduceGame(g, { type: 'pause' });
    expect(paused.phase).toBe('PAUSED');
    expect(reduceGame(paused, { type: 'tick' })).toBe(paused);
    expect(reduceGame(paused, { type: 'resume' }).phase).toBe('ROLLING');
  });
});
describe('미션과 대상별 독립 적용', () => {
  it('미션 확인 전 턴 유지, 완료 후 턴 전환', () => {
    let g = roll(gameWith({ 2: { text: '단위 테스트 미션\n둘째 줄', missionEnabled: true } }));
    expect(g.phase).toBe('WAITING_MISSION');
    expect(g.current).toBe('owner');
    expect(reduceGame(g, { type: 'tick' }).phase).toBe('WAITING_MISSION');
    g = settle(reduceGame(g, { type: 'mission', skipped: false }));
    expect(g.current).toBe('cat');
    expect(g.logs.some((l) => l.message.includes('수행 완료'))).toBe(true);
  });
  it('건너뛰기에도 특수 기능 적용', () => {
    let g = roll(gameWith({ 2: { ...special('reset'), text: '테스트', missionEnabled: true } }));
    g = settle(reduceGame(g, { type: 'mission', skipped: true }));
    expect(g.positions.owner).toBe(1);
    expect(g.logs.some((l) => l.message.includes('건너뛰기'))).toBe(true);
  });
  it('빈 미션은 팝업 없이 효과만 적용', () => {
    const g = roll(gameWith({ 2: { ...special('forward', 3), missionEnabled: true, text: ' ' } }));
    expect(g.positions.owner).toBe(5);
    expect(g.phase).toBe('WAITING_ROLL');
  });
  it.each(['owner', 'cat'] as Player[])('미션 대상 %s', (p) => {
    let g = gameWith({ 2: { missionEnabled: true, text: '테스트', missionTarget: p } });
    g.current = p;
    expect(roll(g).phase).toBe('WAITING_MISSION');
    g = gameWith({ 2: { missionEnabled: true, text: '테스트', missionTarget: p } });
    g.current = p === 'owner' ? 'cat' : 'owner';
    expect(roll(g).phase).toBe('WAITING_ROLL');
  });
  it('미션 대상과 효과 대상을 각각 처리', () => {
    let g = roll(
      gameWith({
        2: {
          ...special('forward', 3, { effectTarget: 'owner' }),
          missionEnabled: true,
          text: '테스트',
          missionTarget: 'cat',
        },
      }),
    );
    expect(g.positions.owner).toBe(5);
    g = gameWith({
      2: {
        ...special('forward', 3, { effectTarget: 'cat' }),
        missionEnabled: true,
        text: '테스트',
        missionTarget: 'owner',
      },
    });
    g = roll(g);
    expect(g.phase).toBe('WAITING_MISSION');
    g = settle(reduceGame(g, { type: 'mission', skipped: false }));
    expect(g.positions.owner).toBe(2);
  });
});
describe('특수 기능', () => {
  it.each([
    ['reset', 1, 1],
    ['teleport', 34, 34],
    ['forward', 7, 9],
    ['backward', 8, 1],
  ] as const)('%s', (effect, value, dest) => {
    expect(roll(gameWith({ 2: special(effect, value) })).positions.owner).toBe(dest);
  });
  it('지안의 실시간 선택은 발동된 고냐니를 이동', () => {
    let g = gameWith({ 2: special('choose') });
    g.current = 'cat';
    g = roll(g);
    expect(g.phase).toBe('WAITING_OWNER_SELECTION');
    expect(reduceGame(g, { type: 'select', destination: 71 })).toBe(g);
    g = settle(reduceGame(g, { type: 'select', destination: 42 }));
    expect(g.positions).toEqual({ owner: 1, cat: 42 });
    expect(g.logs.some((l) => l.message.includes('지안 지정'))).toBe(true);
  });
  it('선택 시 같은 칸은 재발동하지 않음', () => {
    let g = roll(gameWith({ 2: special('choose') }, true));
    g = settle(reduceGame(g, { type: 'select', destination: 2 }));
    expect(g.current).toBe('cat');
    expect(g.phase).toBe('WAITING_ROLL');
  });
  it('휴식 횟수와 차례 건너뛰기', () => {
    let g = roll(gameWith({ 2: special('rest', 2) }));
    expect(g.rest.owner).toBe(2);
    g = roll(g, 2);
    expect(g.current).toBe('cat');
    expect(g.rest.owner).toBe(1);
    g = roll(g, 1);
    expect(g.rest.owner).toBe(0);
    expect(g.current).toBe('cat');
  });
  it('추가 굴림 횟수 소진 후 교대', () => {
    let g = roll(gameWith({ 2: special('reroll', 2) }));
    expect(g.current).toBe('owner');
    expect(g.extra).toBe(1);
    g = roll(g);
    expect(g.current).toBe('owner');
    expect(g.extra).toBe(0);
    g = roll(g);
    expect(g.current).toBe('cat');
  });
  it('추가 굴림은 휴식을 소비하거나 상대에게 이전되지 않음', () => {
    let g = roll(gameWith({ 2: special('reroll', 3), 3: special('rest', 1) }));
    g = roll(g);
    expect(g.current).toBe('owner');
    expect(g.rest.owner).toBe(1);
    expect(g.extra).toBe(1);
    g = roll(g);
    g = roll(g);
    expect(g.current).toBe('cat');
    g = roll(g, 3);
    expect(g.current).toBe('cat');
    expect(g.extra).toBe(0);
  });
  it('기본 연쇄 비활성, 목적지 미션 미발동', () => {
    const g = roll(
      gameWith({ 2: special('teleport', 5), 5: { text: '테스트', missionEnabled: true } }),
    );
    expect(g.phase).toBe('WAITING_ROLL');
    expect(g.positions.owner).toBe(5);
  });
  it('연쇄 활성 시 목적지 미션 발동', () => {
    expect(
      roll(
        gameWith({ 2: special('teleport', 5), 5: { text: '테스트', missionEnabled: true } }, true),
      ).phase,
    ).toBe('WAITING_MISSION');
  });
  it('순환 이동 감지', () => {
    const g = roll(gameWith({ 2: special('teleport', 3), 3: special('teleport', 2) }, true));
    expect(g.phase).toBe('WAITING_ROLL');
    expect(g.logs.some((l) => l.message.includes('반복 이동'))).toBe(true);
  });
  it('최대 16회 연쇄 제한', () => {
    const patches: Record<number, Partial<Cell>> = {};
    for (let n = 2; n < 30; n++) patches[n] = special('forward', 1);
    const g = roll(gameWith(patches, true));
    expect(g.phase).toBe('WAITING_ROLL');
    expect(g.positions.owner).toBe(18);
  });
  it('수동 조정: 턴 유지, 기능 선택 실행 및 기록', () => {
    let g = gameWith({ 6: special('reset') });
    g = reduceGame(g, { type: 'manual', player: 'cat', destination: 6, trigger: false });
    expect(g.current).toBe('owner');
    expect(g.positions.cat).toBe(6);
    expect(g.logs[0].message).toContain('수동 위치 조정');
    g = settle(reduceGame(g, { type: 'manual', player: 'cat', destination: 6, trigger: true }));
    expect(g.positions.cat).toBe(1);
  });
});
describe('승리와 종료', () => {
  it.each([1, 6])('초과 포함 70에서 정지 (%i)', (n) => {
    let g = gameWith();
    g.positions.owner = 69;
    g = roll(g, n);
    expect(g.positions.owner).toBe(70);
    expect(g.phase).toBe('FINISHED');
    expect(g.winner).toBe('owner');
    expect(reduceGame(g, { type: 'roll', result: 1 })).toBe(g);
  });
  it('70 미션 처리 후 승리, 특수 이동 무시', () => {
    let g = gameWith({ 70: { ...special('reset'), missionEnabled: true, text: '도착 테스트' } });
    g.positions.owner = 69;
    g = roll(g);
    expect(g.phase).toBe('WAITING_MISSION');
    g = reduceGame(g, { type: 'mission', skipped: true });
    expect(g.phase).toBe('FINISHED');
    expect(g.positions.owner).toBe(70);
  });
  it('연쇄 비활성이어도 70 미션 처리 후 승리', () => {
    let g = roll(
      gameWith({ 2: special('teleport', 70), 70: { text: '도착 테스트', missionEnabled: true } }),
    );
    expect(g.phase).toBe('WAITING_MISSION');
    g = reduceGame(g, { type: 'mission', skipped: false });
    expect(g.winner).toBe('owner');
  });
  it('중도 종료와 승리 구별', () => {
    const g = reduceGame(gameWith(), { type: 'end' });
    expect(g.phase).toBe('FINISHED');
    expect(g.winner).toBeNull();
  });
});
describe('저장·복원과 스키마 검증', () => {
  it('세트 JSON 왕복과 게임 스냅샷 불변', () => {
    const set = setWith({ 2: { text: '테스트', missionEnabled: true } }),
      g = newGame(set, defaults);
    set.cells[1].text = '변경';
    expect(g.snapshot.cells[1].text).toBe('테스트');
    expect(validateSet(JSON.parse(JSON.stringify(set)))).toEqual(set);
  });
  it.each([
    'ROLLING',
    'MOVING',
    'WAITING_MISSION',
    'WAITING_OWNER_SELECTION',
    'WAITING_ROLL',
  ] as const)('%s 새로고침 중복 없이 복원', (phase) => {
    let g = gameWith({
      2:
        phase === 'WAITING_OWNER_SELECTION'
          ? special('choose')
          : phase === 'WAITING_MISSION'
            ? { text: '테스트', missionEnabled: true }
            : phase === 'WAITING_ROLL'
              ? special('reroll', 2)
              : {},
    });
    g = reduceGame(g, { type: 'roll', result: 1 });
    if (phase === 'MOVING') g = reduceGame(g, { type: 'tick' });
    if (['WAITING_MISSION', 'WAITING_OWNER_SELECTION', 'WAITING_ROLL'].includes(phase))
      g = settle(g);
    expect(g.phase).toBe(phase);
    const restored = validateGame(JSON.parse(JSON.stringify(g)));
    expect(restored).toEqual(g);
    if (['ROLLING', 'MOVING'].includes(phase)) {
      const final = settle(restored);
      expect(final.positions.owner).toBe(2);
      expect(final.turn).toBe(2);
    }
  });
  it('미션 완료 직후 복원 시 중복 없음', () => {
    let g = roll(gameWith({ 2: { text: '테스트', missionEnabled: true } }));
    g = reduceGame(g, { type: 'mission', skipped: false });
    const restored = settle(validateGame(JSON.parse(JSON.stringify(g))));
    expect(restored.logs.filter((l) => l.message.includes('수행 완료'))).toHaveLength(1);
  });
  it('전체 백업 왕복', () => {
    const data = initialData();
    data.game = gameWith();
    data.undo = [gameWith()];
    expect(validateData(JSON.parse(JSON.stringify(data)))).toEqual(data);
  });
  it('손상된 저장 데이터에 빈 기본 상태와 오류 안내', () => {
    const r = loadData({ getItem: () => '{broken' });
    expect(r.error).not.toBe('');
    expect(r.data.sets).toHaveLength(1);
    expect(r.data.sets[0].cells.every((c) => !c.text && !c.effectEnabled)).toBe(true);
    expect(loadData({ getItem: (k) => (k === STORAGE_KEY ? null : null) }).error).toBe('');
  });
  it.each(['version', 'count', 'number', 'effect', 'value', 'color', 'target'])(
    '손상된 세트 %s 거부',
    (kind) => {
      const set: any = makeSet();
      if (kind === 'version') set.schemaVersion = 2;
      if (kind === 'count') set.cells.pop();
      if (kind === 'number') set.cells[2].number = 99;
      if (kind === 'effect') set.cells[0].effect = 'unknown';
      if (kind === 'value') set.cells[0].value = 71;
      if (kind === 'color') set.cells[0].color = 'red';
      if (kind === 'target') set.cells[0].missionTarget = 'unknown';
      expect(() => validateSet(set)).toThrow();
    },
  );
  it('누락 이동 목적지와 잘못된 위치 거부', () => {
    const g = gameWith();
    g.phase = 'MOVING';
    expect(() => validateGame(g)).toThrow();
    g.pending = 7;
    g.positions.owner = 71;
    expect(() => validateGame(g)).toThrow();
  });
});
