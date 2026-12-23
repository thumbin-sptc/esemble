import { useSyncExternalStore } from 'react';
import { clone, makeSet } from './model';
import type { Data, Game, MissionSet, Player, Settings } from './model';
import { newGame, reduceGame } from './engine';
import type { Action } from './engine';
import { loadData, STORAGE_KEY } from './storage';
const loaded = loadData(localStorage);
let data = loaded.data;
let warning = loaded.error;
const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((l) => l());
}
function commit(next: Data) {
  data = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    warning = '';
  } catch {
    warning = '자동 저장에 실패했습니다. 브라우저 저장 공간을 확인하고 JSON 백업을 내려받으세요.';
  }
  emit();
}
export const store = {
  get: () => data,
  warning: () => warning,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  action(action: Action) {
    if (!data.game) return;
    const game = reduceGame(data.game, action);
    if (game === data.game) return;
    const undo =
      action.type === 'roll' || action.type === 'manual' || action.type === 'end'
        ? [...data.undo.slice(-39), clone(data.game)]
        : data.undo;
    commit({ ...data, game, undo });
  },
  start(set?: MissionSet, first?: Player) {
    commit({
      ...data,
      game: newGame(set ?? data.sets.find((s) => s.id === data.activeSet)!, data.settings, first),
      undo: [],
    });
  },
  undo() {
    if (!data.undo.length) return;
    commit({ ...data, game: clone(data.undo.at(-1)!), undo: data.undo.slice(0, -1) });
  },
  settings(patch: Partial<Settings>) {
    commit({ ...data, settings: { ...data.settings, ...patch } });
  },
  saveSet(set: MissionSet) {
    commit({
      ...data,
      sets: data.sets.map((s) =>
        s.id === set.id ? { ...clone(set), updatedAt: new Date().toISOString() } : s,
      ),
    });
  },
  selectSet(id: string) {
    commit({ ...data, activeSet: id });
  },
  addSet(name: string, source?: MissionSet) {
    if (data.sets.length >= 200) throw new Error('미션 세트는 최대 200개까지 저장할 수 있습니다.');
    const set = makeSet(name);
    if (source) set.cells = clone(source.cells);
    commit({ ...data, sets: [...data.sets, set], activeSet: set.id });
  },
  importSet(set: MissionSet) {
    if (data.sets.length >= 200) throw new Error('미션 세트는 최대 200개까지 저장할 수 있습니다.');
    const imported = { ...clone(set), id: crypto.randomUUID() };
    commit({ ...data, sets: [...data.sets, imported], activeSet: imported.id });
  },
  deleteSet(id: string) {
    if (data.sets.length === 1) return;
    const sets = data.sets.filter((s) => s.id !== id);
    commit({ ...data, sets, activeSet: data.activeSet === id ? sets[0].id : data.activeSet });
  },
  clearGame() {
    commit({ ...data, game: null, undo: [] });
  },
  replace(next: Data) {
    commit(clone(next));
  },
};
export function useData() {
  return useSyncExternalStore(store.subscribe, store.get);
}
export function poseFor(game: Game | null, player: Player) {
  if (!game) return 'idle' as const;
  if (game.phase === 'FINISHED' && game.winner)
    return game.winner === player ? ('win' as const) : ('lose' as const);
  if (game.current !== player) return 'idle' as const;
  const phase = game.phase === 'PAUSED' ? game.resumePhase : game.phase;
  if (phase === 'ROLLING') return 'roll' as const;
  if (phase === 'MOVING') return game.moveKind === 'reset' ? ('reset' as const) : ('walk' as const);
  if (phase === 'WAITING_MISSION') return 'mission' as const;
  if (phase === 'WAITING_OWNER_SELECTION') return 'select' as const;
  return 'idle' as const;
}
