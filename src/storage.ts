import { defaults, effects, makeSet } from './model';
import type { Cell, Data, Game, MissionSet, Settings } from './model';
export const STORAGE_KEY = 'esemble.v1';
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const integer = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && Number(v) >= min && Number(v) <= max;
const string = (v: unknown, max = 50000): v is string => typeof v === 'string' && v.length <= max;
const target = (v: unknown) => v === 'owner' || v === 'cat' || v === 'both';
const player = (v: unknown) => v === 'owner' || v === 'cat';
const date = (v: unknown) => string(v, 100) && !Number.isNaN(Date.parse(v));
function fail(message: string): never {
  throw new Error(message);
}
export function validateSet(raw: unknown): MissionSet {
  if (!object(raw) || raw.schemaVersion !== 1)
    fail('지원하지 않는 미션 세트 버전입니다. 스키마 버전 1이 필요합니다.');
  if (
    !string(raw.id, 200) ||
    !raw.id ||
    !string(raw.name, 100) ||
    !raw.name.trim() ||
    !date(raw.createdAt) ||
    !date(raw.updatedAt)
  )
    fail('미션 세트의 이름, ID 또는 날짜가 올바르지 않습니다.');
  if (!Array.isArray(raw.cells) || raw.cells.length !== 70)
    fail('미션 세트에는 정확히 70개 칸이 있어야 합니다.');
  const cells = raw.cells.map((c: unknown, index: number): Cell => {
    if (!object(c) || c.number !== index + 1)
      fail(`${index + 1}번 칸 번호 또는 순서가 올바르지 않습니다.`);
    if (
      !string(c.title, 200) ||
      !string(c.text) ||
      typeof c.missionEnabled !== 'boolean' ||
      typeof c.effectEnabled !== 'boolean' ||
      !target(c.missionTarget) ||
      !target(c.effectTarget)
    )
      fail(`${index + 1}번 칸의 미션 또는 적용 대상이 올바르지 않습니다.`);
    if (!string(c.effect) || !Object.hasOwn(effects, c.effect))
      fail(`${index + 1}번 칸에 알 수 없는 특수 기능이 있습니다.`);
    if (!integer(c.value, 1, 70)) fail(`${index + 1}번 칸의 추가 값은 1~70의 정수여야 합니다.`);
    if (!string(c.color, 7) || (c.color !== '' && !/^#[\da-f]{6}$/i.test(c.color)))
      fail(`${index + 1}번 칸의 색상 형식이 올바르지 않습니다.`);
    return {
      number: c.number as number,
      title: c.title as string,
      text: c.text as string,
      missionEnabled: c.missionEnabled as boolean,
      missionTarget: c.missionTarget as Cell['missionTarget'],
      effect: c.effect as Cell['effect'],
      effectEnabled: c.effectEnabled as boolean,
      effectTarget: c.effectTarget as Cell['effectTarget'],
      value: c.value,
      color: c.color,
    };
  });
  return {
    id: raw.id as string,
    name: raw.name as string,
    createdAt: raw.createdAt as string,
    updatedAt: raw.updatedAt as string,
    schemaVersion: 1,
    cells,
  };
}
const phases = [
  'READY',
  'WAITING_ROLL',
  'ROLLING',
  'MOVING',
  'WAITING_MISSION',
  'PROCESSING_EFFECT',
  'WAITING_OWNER_SELECTION',
  'TURN_TRANSITION',
  'PAUSED',
  'FINISHED',
];
export function validateGame(raw: unknown): Game {
  if (
    !object(raw) ||
    !phases.includes(String(raw.phase)) ||
    !player(raw.current) ||
    !object(raw.positions) ||
    !object(raw.rest)
  )
    fail('게임 상태가 올바르지 않습니다.');
  const actual = raw.phase === 'PAUSED' ? raw.resumePhase : raw.phase;
  if (!phases.includes(String(actual)) || actual === 'PAUSED')
    fail('일시정지 복원 상태가 올바르지 않습니다.');
  if (
    !integer(raw.positions.owner, 1, 70) ||
    !integer(raw.positions.cat, 1, 70) ||
    !integer(raw.rest.owner, 0, 100000) ||
    !integer(raw.rest.cat, 0, 100000) ||
    !integer(raw.turn, 1, 10000000) ||
    !integer(raw.dice, 0, 6) ||
    !integer(raw.extra, 0, 100000)
  )
    fail('게임 위치, 차례 또는 주사위 값이 잘못되었습니다.');
  if (raw.pending !== null && !integer(raw.pending, 1, 70))
    fail('이동 목적지가 올바르지 않습니다.');
  if ((actual === 'MOVING' || actual === 'ROLLING') && raw.pending === null)
    fail('이동 목적지가 누락되었습니다.');
  if (raw.mission !== null && !integer(raw.mission, 1, 70))
    fail('대기 중인 미션이 올바르지 않습니다.');
  if (
    actual === 'WAITING_MISSION' &&
    (raw.mission === null || raw.mission !== raw.positions[raw.current as string])
  )
    fail('미션 대기 위치가 올바르지 않습니다.');
  if (
    !['dice', 'effect', 'reset', 'manual'].includes(String(raw.moveKind)) ||
    typeof raw.triggerArrival !== 'boolean' ||
    typeof raw.chain !== 'boolean' ||
    !date(raw.savedAt)
  )
    fail('게임 처리 정보가 잘못되었습니다.');
  if (
    !Array.isArray(raw.visited) ||
    raw.visited.length > 16 ||
    raw.visited.some((n) => !integer(n, 1, 70))
  )
    fail('연쇄 이동 정보가 잘못되었습니다.');
  if (raw.winner !== null && !player(raw.winner)) fail('승리 정보가 잘못되었습니다.');
  if (raw.resumePhase !== null && !phases.includes(String(raw.resumePhase)))
    fail('복원할 상태가 잘못되었습니다.');
  if (
    !Array.isArray(raw.logs) ||
    raw.logs.some(
      (l) =>
        !object(l) ||
        !integer(l.turn, 1, 10000000) ||
        !player(l.player) ||
        !string(l.message, 1000),
    )
  )
    fail('게임 기록이 손상되었습니다.');
  const snapshot = validateSet(raw.snapshot);
  return { ...raw, snapshot } as unknown as Game;
}
function validateSettings(raw: unknown): Settings {
  if (!object(raw) || !['owner', 'cat', 'random'].includes(String(raw.first)))
    fail('선공 설정이 올바르지 않습니다.');
  for (const key of ['chain', 'showSpecial', 'preview', 'dark', 'sound', 'reducedMotion'])
    if (typeof raw[key] !== 'boolean') fail('환경 설정이 손상되었습니다.');
  if (!integer(raw.diceMs, 100, 2000) || !integer(raw.stepMs, 30, 1000))
    fail('애니메이션 속도가 올바르지 않습니다.');
  return { ...raw } as unknown as Settings;
}
export function validateData(raw: unknown): Data {
  if (!object(raw) || raw.schemaVersion !== 1) fail('지원하지 않는 백업 버전입니다.');
  if (!Array.isArray(raw.sets) || !raw.sets.length || raw.sets.length > 200)
    fail('미션 세트는 1~200개여야 합니다.');
  const sets = raw.sets.map(validateSet);
  if (
    new Set(sets.map((s) => s.id)).size !== sets.length ||
    !sets.some((s) => s.id === raw.activeSet)
  )
    fail('미션 세트 ID 또는 선택 정보가 올바르지 않습니다.');
  if (!Array.isArray(raw.undo) || raw.undo.length > 40)
    fail('실행 취소 데이터가 올바르지 않습니다.');
  return {
    schemaVersion: 1,
    sets,
    activeSet: raw.activeSet as string,
    settings: validateSettings(raw.settings),
    game: raw.game === null ? null : validateGame(raw.game),
    undo: raw.undo.map(validateGame),
  };
}
export const initialData = (): Data => {
  const s = makeSet();
  return {
    schemaVersion: 1,
    sets: [s],
    activeSet: s.id,
    settings: { ...defaults },
    game: null,
    undo: [],
  };
};
export function loadData(storage: Pick<Storage, 'getItem'>): { data: Data; error: string } {
  try {
    const text = storage.getItem(STORAGE_KEY);
    return { data: text ? validateData(JSON.parse(text)) : initialData(), error: '' };
  } catch {
    return {
      data: initialData(),
      error:
        '저장 데이터를 읽지 못해 빈 상태로 시작했습니다. 기존 저장값은 다음 변경 전까지 유지됩니다. 보관한 JSON 백업이 있다면 복원하세요.',
    };
  }
}
export function download(name: string, value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
