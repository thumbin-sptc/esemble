import { useEffect, useState } from 'react';
import { boardOrder, effects, names } from '../model';
import type { Cell, Game, Settings } from '../model';
import { poseFor } from '../store';
import { Character } from './Shared';
export function Board({
  cells,
  game,
  settings,
  selecting = false,
  selected,
  onSelect,
  editing = false,
}: {
  cells: Cell[];
  game: Game | null;
  settings: Settings;
  selecting?: boolean;
  selected?: number;
  onSelect?: (n: number) => void;
  editing?: boolean;
}) {
  const [columns, setColumns] = useState(() => (matchMedia('(max-width:760px)').matches ? 7 : 10));
  useEffect(() => {
    const media = matchMedia('(max-width:760px)');
    const update = () => setColumns(media.matches ? 7 : 10);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return (
    <div className={`board-wrap ${selecting ? 'selecting' : ''}`}>
      <div className="board" aria-label="70칸 게임 보드">
        {boardOrder(columns).map((number) => {
          const c = cells[number - 1];
          const special =
            c.effectEnabled && c.effect !== 'none' && (settings.showSpecial || editing);
          const occupants = game
            ? (['owner', 'cat'] as const).filter((p) => game.positions[p] === number)
            : [];
          return (
            <button
              key={number}
              type="button"
              data-cell={number}
              className={`tile ${number === 1 ? 'start' : number === 70 ? 'finish' : special ? effects[c.effect].style : ''} ${occupants.map((p) => `has-${p}`).join(' ')} ${selected === number ? 'selected' : ''} ${occupants.includes(game?.current ?? 'owner') ? 'current-cell' : ''}`}
              style={
                c.color && number !== 1 && number !== 70 ? { backgroundColor: c.color } : undefined
              }
              aria-label={`${number}번 칸${number === 1 ? ' 출발' : number === 70 ? ' 도착' : ''}${special ? ' ' + effects[c.effect].label : ''}${occupants.map((p) => ' ' + names[p]).join('')}${editing && c.missionEnabled && c.text ? ' 미션 설정됨' : ''}`}
              aria-pressed={selected === number}
              disabled={!editing && !selecting && !settings.preview}
              onClick={() => onSelect?.(number)}
            >
              <span className="number">{String(number).padStart(2, '0')}</span>
              {!occupants.length && (
                <>
                  <span className="glyph">
                    {number === 1
                      ? '▶'
                      : number === 70
                        ? '◆'
                        : special
                          ? effects[c.effect].icon
                          : editing && c.missionEnabled && c.text
                            ? '·'
                            : ''}
                  </span>
                  <span className="feature">
                    {number === 1
                      ? '출발'
                      : number === 70
                        ? '도착'
                        : special
                          ? effects[c.effect].label
                          : ''}
                  </span>
                </>
              )}
              {occupants.map((p, i) => (
                <span
                  key={`${p}-${number}`}
                  className={`token ${occupants.length === 2 ? 'shared token-' + i : ''} ${game?.phase === 'MOVING' && game.current === p ? 'hopping' : ''} ${Math.floor((number - 1) / columns) % 2 ? 'reverse' : ''}`}
                >
                  <Character player={p} pose={poseFor(game, p)} />
                </span>
              ))}
            </button>
          );
        })}
      </div>
    </div>
  );
}
export function Legend() {
  return (
    <div className="legend">
      {[
        ['', '일반'],
        ['reset', '처음으로'],
        ['choose', '지안 지정'],
        ['reroll', '다시 굴리기'],
        ['move', '이동'],
        ['rest', '휴식'],
      ].map(([style, label]) => (
        <span key={label}>
          <i className={style} />
          {label}
        </span>
      ))}
    </div>
  );
}
