export type Player = 'owner' | 'cat';
export type Target = Player | 'both';
export type Effect =
  'none' | 'reset' | 'choose' | 'teleport' | 'forward' | 'backward' | 'rest' | 'reroll';
export type Phase =
  | 'READY'
  | 'WAITING_ROLL'
  | 'ROLLING'
  | 'MOVING'
  | 'WAITING_MISSION'
  | 'PROCESSING_EFFECT'
  | 'WAITING_OWNER_SELECTION'
  | 'TURN_TRANSITION'
  | 'PAUSED'
  | 'FINISHED';
export type Pose = 'idle' | 'roll' | 'walk' | 'mission' | 'select' | 'reset' | 'win' | 'lose';
export const names: Record<Player, string> = { owner: '지안', cat: '고냐니' };
export const effects: Record<Effect, { label: string; icon: string; style: string }> = {
  none: { label: '일반', icon: '', style: '' },
  reset: { label: '처음으로', icon: '↶', style: 'reset' },
  choose: { label: '지안 지정', icon: '★', style: 'choose' },
  teleport: { label: '지정 칸 이동', icon: '↗', style: 'move' },
  forward: { label: '앞으로 이동', icon: '+', style: 'move' },
  backward: { label: '뒤로 이동', icon: '−', style: 'move' },
  rest: { label: '한 턴 쉬기', icon: 'Ⅱ', style: 'rest' },
  reroll: { label: '다시 굴리기', icon: '↻', style: 'reroll' },
};
export interface Cell {
  number: number;
  title: string;
  text: string;
  missionEnabled: boolean;
  missionTarget: Target;
  effect: Effect;
  effectEnabled: boolean;
  effectTarget: Target;
  value: number;
  color: string;
}
export interface MissionSet {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion: 1;
  cells: Cell[];
}
export interface Settings {
  first: Player | 'random';
  chain: boolean;
  showSpecial: boolean;
  preview: boolean;
  dark: boolean;
  sound: boolean;
  diceMs: number;
  stepMs: number;
  reducedMotion: boolean;
}
export const defaults: Settings = {
  first: 'owner',
  chain: false,
  showSpecial: true,
  preview: false,
  dark: false,
  sound: false,
  diceMs: 700,
  stepMs: 150,
  reducedMotion: false,
};
export const blankCell = (number: number): Cell => ({
  number,
  title: '',
  text: '',
  missionEnabled: false,
  missionTarget: 'both',
  effect: 'none',
  effectEnabled: false,
  effectTarget: 'both',
  value: 1,
  color: '',
});
export const makeSet = (name = '기본 미션 세트'): MissionSet => ({
  id: crypto.randomUUID(),
  name,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  schemaVersion: 1,
  cells: Array.from({ length: 70 }, (_, i) => blankCell(i + 1)),
});
export interface Log {
  turn: number;
  player: Player;
  message: string;
}
export interface Game {
  phase: Phase;
  resumePhase: Phase | null;
  positions: Record<Player, number>;
  current: Player;
  turn: number;
  dice: number;
  rest: Record<Player, number>;
  extra: number;
  pending: number | null;
  moveKind: 'dice' | 'effect' | 'reset' | 'manual';
  triggerArrival: boolean;
  mission: number | null;
  visited: number[];
  snapshot: MissionSet;
  chain: boolean;
  logs: Log[];
  winner: Player | null;
  savedAt: string;
}
export interface Data {
  schemaVersion: 1;
  sets: MissionSet[];
  activeSet: string;
  settings: Settings;
  game: Game | null;
  undo: Game[];
}
export const clone = <T>(value: T): T => structuredClone(value);
export const clamp = (n: number) => Math.max(1, Math.min(70, n));
export const applies = (target: Target, player: Player) => target === 'both' || target === player;
export function effectDescription(cell: Cell) {
  const target = cell.effectTarget === 'both' ? '모두' : names[cell.effectTarget];
  const extra =
    cell.effect === 'teleport'
      ? `${cell.value}번 칸`
      : ['forward', 'backward'].includes(cell.effect)
        ? `${cell.value}칸`
        : ['rest', 'reroll'].includes(cell.effect)
          ? `${cell.value}회`
          : '';
  return `${effects[cell.effect].label}${extra ? ' · ' + extra : ''} · ${target}에게 적용`;
}
export function boardOrder(columns: number) {
  return Array.from({ length: 70 / columns }, (_, row) =>
    Array.from(
      { length: columns },
      (_, col) => row * columns + (row % 2 ? columns - col : col + 1),
    ),
  ).flat();
}
