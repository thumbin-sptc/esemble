import { applies, clamp, clone, names } from './model';
import type { Game, MissionSet, Player, Settings } from './model';
export type Action =
  | { type: 'roll'; result: number }
  | { type: 'tick' }
  | { type: 'mission'; skipped: boolean }
  | { type: 'select'; destination: number }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'end' }
  | { type: 'manual'; player: Player; destination: number; trigger: boolean };
export const rollDie = () => Math.floor(Math.random() * 6) + 1;
export function newGame(set: MissionSet, settings: Settings, first?: Player): Game {
  return {
    phase: 'WAITING_ROLL',
    resumePhase: null,
    positions: { owner: 1, cat: 1 },
    current:
      first ??
      (settings.first === 'random' ? (Math.random() < 0.5 ? 'owner' : 'cat') : settings.first),
    turn: 1,
    dice: 0,
    rest: { owner: 0, cat: 0 },
    extra: 0,
    pending: null,
    moveKind: 'dice',
    triggerArrival: true,
    mission: null,
    visited: [],
    snapshot: clone(set),
    chain: settings.chain,
    logs: [],
    winner: null,
    savedAt: new Date().toISOString(),
  };
}
function log(g: Game, message: string, player = g.current) {
  g.logs.push({ turn: g.turn, player, message });
}
function win(g: Game) {
  g.phase = 'FINISHED';
  g.winner = g.current;
  g.mission = null;
  g.pending = null;
  log(g, `${names[g.current]} 승리! 70번 칸 도착`);
}
function transition(g: Game) {
  g.mission = null;
  g.pending = null;
  g.phase = 'TURN_TRANSITION';
}
function arrive(g: Game, trigger: boolean) {
  const n = g.positions[g.current];
  if (!trigger && n !== 70) {
    transition(g);
    return;
  }
  if (g.visited.includes(n) || g.visited.length >= 16) {
    log(g, '반복 이동 감지 · 연쇄 처리를 종료했습니다');
    if (n === 70) win(g);
    else transition(g);
    return;
  }
  g.visited.push(n);
  const c = g.snapshot.cells[n - 1];
  if (c.missionEnabled && c.text.trim() && applies(c.missionTarget, g.current)) {
    g.mission = n;
    g.phase = 'WAITING_MISSION';
  } else if (n === 70) win(g);
  else g.phase = 'PROCESSING_EFFECT';
}
function move(g: Game, destination: number, kind: Game['moveKind'], trigger: boolean) {
  const to = clamp(destination),
    from = g.positions[g.current];
  if (from === to) {
    log(g, '현재 위치와 같은 칸 · 이동 없이 처리 종료');
    if (to === 70) win(g);
    else transition(g);
    return;
  }
  log(
    g,
    `${kind === 'reset' ? '처음으로' : kind === 'manual' ? '수동 위치 조정' : '특수 이동'} · ${from} → ${to}번 칸`,
  );
  g.pending = to;
  g.moveKind = kind;
  g.triggerArrival = trigger;
  g.phase = 'MOVING';
}
export function reduceGame(source: Game, action: Action): Game {
  if (source.phase === 'FINISHED') return source;
  const g = clone(source);
  if (action.type === 'end') {
    log(g, '게임을 종료했습니다');
    g.phase = 'FINISHED';
    g.winner = null;
    g.pending = null;
    g.mission = null;
  } else if (action.type === 'pause' && g.phase !== 'PAUSED') {
    g.resumePhase = g.phase;
    g.phase = 'PAUSED';
  } else if (action.type === 'resume' && g.phase === 'PAUSED') {
    g.phase = g.resumePhase ?? 'WAITING_ROLL';
    g.resumePhase = null;
  } else if (g.phase === 'PAUSED') return source;
  else if (
    action.type === 'roll' &&
    g.phase === 'WAITING_ROLL' &&
    Number.isInteger(action.result) &&
    action.result >= 1 &&
    action.result <= 6
  ) {
    g.dice = action.result;
    g.pending = clamp(g.positions[g.current] + action.result);
    g.phase = 'ROLLING';
    g.moveKind = 'dice';
    g.triggerArrival = true;
    g.visited = [];
    log(g, `주사위 ${g.dice} · ${g.positions[g.current]} → ${g.pending}번 칸`);
  } else if (action.type === 'tick') {
    if (g.phase === 'ROLLING') g.phase = 'MOVING';
    else if (g.phase === 'MOVING' && g.pending !== null) {
      g.positions[g.current] += Math.sign(g.pending - g.positions[g.current]);
      if (g.positions[g.current] === g.pending) {
        g.pending = null;
        arrive(g, g.triggerArrival);
      }
    } else if (g.phase === 'PROCESSING_EFFECT') {
      const c = g.snapshot.cells[g.positions[g.current] - 1];
      if (g.positions[g.current] === 70) win(g);
      else if (!c.effectEnabled || !applies(c.effectTarget, g.current) || c.effect === 'none')
        transition(g);
      else if (c.effect === 'choose') {
        g.phase = 'WAITING_OWNER_SELECTION';
        log(g, `지안의 목적지 선택 대기 · 이동 대상 ${names[g.current]}`);
      } else if (c.effect === 'rest') {
        g.rest[g.current] += c.value;
        log(g, `${c.value}회 휴식 예약`);
        transition(g);
      } else if (c.effect === 'reroll') {
        g.extra += c.value;
        log(g, `추가 주사위 ${c.value}회 획득`);
        transition(g);
      } else {
        const n = g.positions[g.current];
        const destination =
          c.effect === 'reset'
            ? 1
            : c.effect === 'teleport'
              ? c.value
              : c.effect === 'forward'
                ? n + c.value
                : n - c.value;
        move(g, destination, c.effect === 'reset' ? 'reset' : 'effect', g.chain);
      }
    } else if (g.phase === 'TURN_TRANSITION') {
      g.turn++;
      if (g.extra > 0) {
        g.extra--;
        log(g, '추가 주사위 굴리기');
      } else {
        g.current = g.current === 'owner' ? 'cat' : 'owner';
        while (g.rest[g.current] > 0) {
          g.rest[g.current]--;
          log(g, '휴식 · 이번 차례를 쉽니다');
          g.turn++;
          g.current = g.current === 'owner' ? 'cat' : 'owner';
        }
      }
      g.phase = 'WAITING_ROLL';
      g.visited = [];
    }
  } else if (action.type === 'mission' && g.phase === 'WAITING_MISSION') {
    log(g, `${g.mission}번 칸 · 미션 ${action.skipped ? '건너뛰기' : '수행 완료'}`);
    g.mission = null;
    if (g.positions[g.current] === 70) win(g);
    else g.phase = 'PROCESSING_EFFECT';
  } else if (
    action.type === 'select' &&
    g.phase === 'WAITING_OWNER_SELECTION' &&
    Number.isInteger(action.destination) &&
    action.destination >= 1 &&
    action.destination <= 70
  ) {
    log(g, `지안 지정 · ${names[g.current]}의 목적지 ${action.destination}번 칸`);
    move(g, action.destination, 'effect', g.chain);
  } else if (
    action.type === 'manual' &&
    g.phase === 'WAITING_ROLL' &&
    Number.isInteger(action.destination) &&
    action.destination >= 1 &&
    action.destination <= 70
  ) {
    const previous = g.current;
    g.current = action.player;
    g.visited = [];
    if (action.trigger || action.destination === 70) {
      if (g.positions[action.player] === action.destination) {
        log(g, `수동 위치 조정 · ${action.destination}번 칸 · 기능 실행`);
        arrive(g, true);
      } else move(g, action.destination, 'manual', true);
    } else {
      log(
        g,
        `수동 위치 조정 · ${g.positions[action.player]} → ${action.destination}번 칸 · 기능 실행 안 함`,
        action.player,
      );
      g.positions[action.player] = action.destination;
      g.current = previous;
    }
  } else return source;
  g.savedAt = new Date().toISOString();
  return g;
}
