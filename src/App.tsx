import { useEffect, useState } from 'react';
import { effects, names, effectDescription } from './model';
import type { MissionSet, Player } from './model';
import { store, poseFor, useData } from './store';
import { rollDie } from './engine';
import { Character, Die, Modal } from './components/Shared';
import { Board, Legend } from './components/Board';
import { Editor } from './components/Editor';
import { Settings } from './components/Settings';
import { sound } from './sound';
const phaseText = {
  READY: '게임 시작 전',
  WAITING_ROLL: '주사위를 굴려 주세요',
  ROLLING: '주사위를 굴리는 중…',
  MOVING: '한 칸, 한 칸 이동 중…',
  WAITING_MISSION: '미션을 확인해 주세요',
  PROCESSING_EFFECT: '특수 기능 처리 중…',
  WAITING_OWNER_SELECTION: '지안이 목적지를 선택해 주세요',
  TURN_TRANSITION: '다음 차례를 준비하고 있어요',
  PAUSED: '잠시 쉬어가는 중',
  FINISHED: '함께한 게임을 마쳤어요',
};
export default function App() {
  const data = useData(),
    g = data.game,
    s = data.settings;
  const [tab, setTab] = useState<'game' | 'missions' | 'settings'>('game'),
    [dialog, setDialog] = useState<'new' | 'end' | 'manual' | 'history' | null>(null);
  const [startFirst, setStartFirst] = useState(s.first),
    [sameSet, setSameSet] = useState<MissionSet | null>(null),
    [destination, setDestination] = useState(1),
    [manualPlayer, setManualPlayer] = useState<Player>('owner'),
    [trigger, setTrigger] = useState(false);
  const [preview, setPreview] = useState<number | null>(null),
    [dismissedResult, setDismissedResult] = useState(false),
    [face, setFace] = useState(1);
  const reduced = s.reducedMotion || matchMedia('(prefers-reduced-motion:reduce)').matches;
  const activeSet = data.sets.find((set) => set.id === data.activeSet)!;
  const cells = g?.snapshot.cells ?? activeSet.cells;
  const selection = g?.phase === 'WAITING_OWNER_SELECTION';
  useEffect(() => {
    document.documentElement.dataset.theme = s.dark ? 'dark' : 'light';
    document.documentElement.classList.toggle('reduce-motion', reduced);
  }, [s.dark, reduced]);
  useEffect(() => {
    if (!g || dialog) return;
    const phase = g.phase;
    if (!['ROLLING', 'MOVING', 'PROCESSING_EFFECT', 'TURN_TRANSITION'].includes(phase)) return;
    const delay = reduced
      ? 15
      : phase === 'ROLLING'
        ? s.diceMs
        : phase === 'MOVING'
          ? s.stepMs
          : 180;
    const t = setTimeout(() => {
      store.action({ type: 'tick' });
      if (s.sound && phase === 'MOVING') sound('step');
    }, delay);
    return () => clearTimeout(t);
  }, [g, s.diceMs, s.stepMs, s.sound, reduced, dialog]);
  useEffect(() => {
    if (g?.phase !== 'ROLLING') return;
    let i = 0;
    const t = setInterval(() => setFace((++i % 6) + 1), 70);
    return () => clearInterval(t);
  }, [g?.phase]);
  useEffect(() => {
    if (g?.phase === 'FINISHED' && g.winner && s.sound) sound('win');
  }, [g?.phase, g?.winner, s.sound]);
  useEffect(() => {
    if (!selection) return;
    setDestination(1);
  }, [selection]);
  function navigate(next: typeof tab) {
    if (next !== 'game' && g && g.phase !== 'FINISHED' && g.phase !== 'PAUSED')
      store.action({ type: 'pause' });
    setTab(next);
    setPreview(null);
  }
  function openNew(snapshot: MissionSet | null = null) {
    setSameSet(snapshot);
    setStartFirst(s.first);
    setDialog('new');
  }
  function start() {
    const first = startFirst === 'random' ? (Math.random() < 0.5 ? 'owner' : 'cat') : startFirst;
    store.start(sameSet ?? undefined, first);
    setDialog(null);
    setDismissedResult(false);
    setTab('game');
  }
  function roll() {
    if (store.get().game?.phase !== 'WAITING_ROLL') return;
    if (s.sound) sound('roll');
    store.action({ type: 'roll', result: rollDie() });
  }
  function undo() {
    store.undo();
    setDismissedResult(false);
  }
  const mission = g?.mission ? cells[g.mission - 1] : null;
  const callout = !g
    ? '두 사람의 작은 모험'
    : g.phase === 'FINISHED'
      ? g.winner
        ? `${names[g.winner]}의 승리!`
        : '게임 종료'
      : g.phase === 'PAUSED'
        ? '잠시 쉬어가요'
        : selection
          ? '지안의 목적지 선택'
          : `${names[g.current]}의 차례!`;
  return (
    <div className="shell">
      <header className="header">
        <div className="brand">
          <div className="heart" aria-hidden="true" />
          <div>
            <h1>에세머블</h1>
            <div className="sub">JIAN & CAT · A LITTLE ADVENTURE</div>
          </div>
        </div>
        <nav className="nav" aria-label="주 메뉴">
          {[
            ['game', '게임'],
            ['missions', '미션 설정'],
            ['settings', '환경 설정'],
          ].map(([id, label]) => (
            <button
              key={id}
              className={tab === id ? 'active' : ''}
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => navigate(id as typeof tab)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="pill local-pill">
          <span className="status-dot" />
          2인 로컬 플레이
        </div>
      </header>
      {store.warning() && (
        <p className="error save-warning" role="alert">
          {store.warning()}
        </p>
      )}
      {tab === 'game' ? (
        <main className="layout">
          <section className="panel board-panel">
            <div className="board-heading">
              <h2>
                게임 보드 <span>01 — 70</span>
              </h2>
              <span className="hint">
                {selection ? '이동할 칸을 선택하세요' : '번갈아 주사위 굴리기'}
              </span>
            </div>
            <Board
              cells={cells}
              game={g}
              settings={s}
              selecting={selection}
              selected={selection ? destination : undefined}
              onSelect={(n) => {
                if (selection) setDestination(n);
                else if (s.preview) setPreview(n);
              }}
            />
            <Legend />
            {selection && (
              <section className="selection-panel" aria-label="지안의 목적지 선택">
                <div>
                  <strong>지안이 목적지를 골라 주세요</strong>
                  <p>
                    이동 대상: <b>{names[g!.current]}</b> · 현재 {g!.positions[g!.current]}번 칸 →{' '}
                    <b>{destination}번 칸</b>
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    store.action({ type: 'select', destination });
                  }}
                >
                  <label>
                    목적지
                    <input
                      aria-label="목적지 칸 번호"
                      type="number"
                      min={1}
                      max={70}
                      required
                      value={destination}
                      onChange={(e) => setDestination(Number(e.target.value))}
                    />
                  </label>
                  <button className="primary">이동 확정</button>
                </form>
              </section>
            )}
            <div className="board-footer">
              <span>{g ? g.snapshot.name : activeSet.name}</span>
              <span>
                {!g ? '준비되면 시작해요' : `지안 ${g.positions.owner} · 고냐니 ${g.positions.cat}`}
              </span>
            </div>
          </section>
          <aside className="side">
            <section className="panel turn-panel">
              <div className="turn">
                <span className="label">
                  {!g
                    ? '게임 준비'
                    : g.phase === 'PAUSED'
                      ? '일시정지'
                      : `현재 차례 · ${names[g.current]}`}
                </span>
                <span className="num">TURN {String(g?.turn ?? 1).padStart(2, '0')}</span>
              </div>
              <div className="turn-callout" aria-live="polite">
                {callout}
              </div>
              <div className="players">
                {(['owner', 'cat'] as const).map((p) => (
                  <div key={p} className={`player ${g?.current === p ? 'active' : ''}`}>
                    <Character player={p} pose={poseFor(g, p)} className="portrait" />
                    <div className="info">
                      <div className="player-name">{names[p]}</div>
                      <div className="plabel">
                        {g?.phase === 'FINISHED' && g.winner
                          ? g.winner === p
                            ? '승리!'
                            : '다음에 또 만나요'
                          : g?.rest[p]
                            ? `휴식 ${g.rest[p]}회`
                            : g?.current === p
                              ? '현재 차례'
                              : '대기 중'}
                      </div>
                    </div>
                    <b className="position" aria-label={`${names[p]} 위치 ${g?.positions[p] ?? 1}`}>
                      {g?.positions[p] ?? 1}
                    </b>
                  </div>
                ))}
              </div>
              <div className="dice-area">
                <div className="dice-visual">
                  <div className="dice-label">
                    {g?.phase === 'ROLLING'
                      ? '두근두근…'
                      : g?.dice
                        ? `주사위 결과 · ${g.dice}`
                        : '작은 행운을 굴려요'}
                  </div>
                  <Die
                    value={g?.phase === 'ROLLING' ? face : (g?.dice ?? 0)}
                    rolling={g?.phase === 'ROLLING'}
                  />
                </div>
                <button
                  className="primary roll-button"
                  disabled={!!g && !['WAITING_ROLL', 'FINISHED'].includes(g.phase)}
                  onClick={() => {
                    if (!g || g.phase === 'FINISHED') openNew();
                    else roll();
                  }}
                >
                  {!g
                    ? '게임 시작하기'
                    : g.phase === 'FINISHED'
                      ? '새 게임 시작'
                      : g.phase === 'WAITING_ROLL'
                        ? '주사위 굴리기'
                        : g.phase === 'ROLLING'
                          ? '주사위 굴리는 중…'
                          : g.phase === 'PAUSED'
                            ? '일시정지 중'
                            : '진행 중…'}
                </button>
              </div>
              <div className="small-actions">
                <button
                  className="secondary"
                  disabled={!data.undo.length || g?.phase === 'PAUSED'}
                  onClick={undo}
                >
                  ← 되돌리기
                </button>
                <button className="secondary" onClick={() => openNew()}>
                  새 게임
                </button>
              </div>
              {g && g.phase !== 'FINISHED' && (
                <div className="utility-actions">
                  <button
                    className="text-button"
                    onClick={() =>
                      store.action({ type: g.phase === 'PAUSED' ? 'resume' : 'pause' })
                    }
                  >
                    {g.phase === 'PAUSED' ? '▶ 이어서 진행' : 'Ⅱ 일시정지'}
                  </button>
                  <button
                    className="text-button"
                    disabled={g.phase !== 'WAITING_ROLL'}
                    onClick={() => {
                      setManualPlayer(g.current);
                      setDestination(g.positions[g.current]);
                      setTrigger(false);
                      setDialog('manual');
                    }}
                  >
                    위치 조정
                  </button>
                  <button className="text-button" onClick={() => setDialog('end')}>
                    종료
                  </button>
                </div>
              )}
              <p className="phase-status" role="status">
                {g ? phaseText[g.phase] : '지안과 고냐니, 함께 출발해 볼까요?'}
              </p>
              {g?.extra ? <p className="small-note">추가 굴림 {g.extra}회 남음</p> : null}
            </section>
            <section className="panel log-panel">
              <div className="log-head">
                <h3>게임 기록</h3>
                <button className="text-button" onClick={() => setDialog('history')}>
                  전체 보기 ↗
                </button>
              </div>
              {g?.logs.length ? (
                <>
                  {g.logs
                    .slice(-4)
                    .reverse()
                    .map((l, i) => (
                      <div className="event" key={i}>
                        <strong>{names[l.player]}</strong>
                        <span>{l.message.replaceAll('고양이', names.cat)}</span>
                      </div>
                    ))}
                </>
              ) : (
                <div className="empty-log">
                  <span>✧</span>
                  <p>
                    아직 조용한 게임 보드
                    <br />첫 주사위를 기다리고 있어요.
                  </p>
                </div>
              )}
            </section>
            <p className="autosave-note">
              <span className="status-dot" />이 브라우저에 자동 저장됩니다
            </p>
          </aside>
        </main>
      ) : (
        <main>{tab === 'missions' ? <Editor /> : <Settings />}</main>
      )}
      <footer className="site-footer">
        <span>에세머블</span>
        <span>지안과 고냐니의 작은 모험</span>
        <span>70칸, 우리만의 이야기</span>
      </footer>
      {tab === 'game' && g?.phase === 'WAITING_MISSION' && mission && (
        <Modal title={`MISSION · ${mission.number}번 칸`}>
          <div className="mission-content">
            <Character player={g.current} pose="mission" className="modal-art" />
            <h2>{names[g.current]}의 미션</h2>
            <span className="badge">
              {mission.effectEnabled && mission.effect !== 'none'
                ? effects[mission.effect].label
                : '일반 미션'}
            </span>
            {mission.title && <h3>{mission.title}</h3>}
            <div className="mission-text">{mission.text}</div>
            {mission.effectEnabled && mission.effect !== 'none' && (
              <p className="small-note">
                {effectDescription(mission)}
                <br />
                미션 처리 후 적용 대상에 맞는 특수 기능이 실행됩니다.
              </p>
            )}
            <button
              className="primary"
              onClick={() => store.action({ type: 'mission', skipped: false })}
            >
              미션 수행 완료
            </button>
            <button
              className="secondary full"
              onClick={() => store.action({ type: 'mission', skipped: true })}
            >
              미션 건너뛰기
            </button>
            <p className="small-note">완료 또는 건너뛰기를 선택해 진행하세요.</p>
          </div>
        </Modal>
      )}
      {g?.phase === 'FINISHED' && !dismissedResult && (
        <Modal
          title={g.winner ? '작은 모험의 끝 · RESULT' : '게임 종료'}
          onClose={() => setDismissedResult(true)}
        >
          <div className="result-content">
            {g.winner ? (
              <>
                <div className="celebration" aria-hidden="true">
                  ✦ · ✧ · ✦
                </div>
                <div className="result-characters">
                  {(['owner', 'cat'] as const).map((p) => (
                    <Character key={p} player={p} pose={p === g.winner ? 'win' : 'lose'} />
                  ))}
                </div>
                <h2>{names[g.winner]}의 승리!</h2>
              </>
            ) : (
              <h2>함께한 게임을 마쳤어요</h2>
            )}
            <p>
              총 {g.turn}턴 · 지안 {g.positions.owner}칸 / 고냐니 {g.positions.cat}칸
            </p>
            <p className="muted">
              미션 완료 {g.logs.filter((l) => l.message.includes('수행 완료')).length}회 · 건너뛰기{' '}
              {g.logs.filter((l) => l.message.includes('건너뛰기')).length}회
            </p>
            <button
              className="primary"
              onClick={() => {
                setDismissedResult(true);
                openNew(g.snapshot);
              }}
            >
              같은 미션 세트로 다시 시작
            </button>
            <button
              className="secondary full"
              onClick={() => {
                setDismissedResult(true);
                navigate('missions');
              }}
            >
              미션 설정으로 이동
            </button>
          </div>
        </Modal>
      )}
      {dialog === 'new' && (
        <Modal title={g ? '새 게임 시작' : '두 사람의 작은 모험'} onClose={() => setDialog(null)}>
          <div className="welcome-characters">
            <Character player="owner" />
            <Character player="cat" />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start();
            }}
          >
            <p>
              {g
                ? '현재 게임을 마치고 새로 시작할까요? 게임 기록과 실행 취소 내역이 초기화됩니다.'
                : '같은 기기에서 번갈아 주사위를 굴려 70번 칸까지 도착해 보세요.'}
            </p>
            <label>
              적용할 미션 세트
              {sameSet ? (
                <span className="snapshot-label">{sameSet.name} · 직전 게임과 동일한 규칙</span>
              ) : (
                <select value={data.activeSet} onChange={(e) => store.selectSet(e.target.value)}>
                  {data.sets.map((set) => (
                    <option key={set.id} value={set.id}>
                      {set.name}
                    </option>
                  ))}
                </select>
              )}
            </label>
            <label>
              먼저 시작할 플레이어
              <select
                value={startFirst}
                onChange={(e) => setStartFirst(e.target.value as typeof startFirst)}
              >
                <option value="owner">지안</option>
                <option value="cat">고냐니</option>
                <option value="random">무작위</option>
              </select>
            </label>
            <button className="primary full" type="submit">
              함께 시작하기
            </button>
          </form>
        </Modal>
      )}
      {dialog === 'end' && (
        <Modal title="게임 종료" onClose={() => setDialog(null)}>
          <p>
            진행 중인 게임을 종료할까요? 종료 기록은 남으며, 되돌리기로 직전 턴을 복구할 수
            있습니다.
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setDialog(null)}>
              계속 플레이
            </button>
            <button
              className="primary"
              onClick={() => {
                store.action({ type: 'end' });
                setDismissedResult(false);
                setDialog(null);
              }}
            >
              게임 종료
            </button>
          </div>
        </Modal>
      )}
      {dialog === 'manual' && (
        <Modal title="말 위치 수동 조정" onClose={() => setDialog(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              store.action({ type: 'manual', player: manualPlayer, destination, trigger });
              setDialog(null);
            }}
          >
            <label>
              이동할 플레이어
              <select
                value={manualPlayer}
                onChange={(e) => setManualPlayer(e.target.value as Player)}
              >
                <option value="owner">지안</option>
                <option value="cat">고냐니</option>
              </select>
            </label>
            <label>
              이동할 칸 번호
              <input
                type="number"
                min={1}
                max={70}
                required
                value={destination}
                onChange={(e) => setDestination(Number(e.target.value))}
              />
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={trigger}
                onChange={(e) => setTrigger(e.target.checked)}
              />
              도착 칸의 미션과 기능 실행
            </label>
            <p className="small-note">
              기능 실행 시 이동한 플레이어의 턴으로 처리합니다. 70번 칸은 항상 미션 처리 후 게임을
              종료합니다.
            </p>
            <button className="primary full">위치 조정 확정</button>
          </form>
        </Modal>
      )}
      {dialog === 'history' && (
        <Modal title="전체 게임 기록" onClose={() => setDialog(null)} wide>
          <div className="full-history">
            {g?.logs.length ? (
              g.logs.map((l, i) => (
                <div className="event" key={i}>
                  <b>
                    TURN {l.turn} · {names[l.player]}
                  </b>
                  <span>{l.message.replaceAll('고양이', names.cat)}</span>
                </div>
              ))
            ) : (
              <p className="muted">아직 게임 기록이 없습니다.</p>
            )}
          </div>
        </Modal>
      )}
      {preview !== null && (
        <Modal title={`${preview}번 칸 미리보기`} onClose={() => setPreview(null)}>
          <h3>{cells[preview - 1].title || '제목 없는 칸'}</h3>
          <p className="mission-text">
            {cells[preview - 1].missionEnabled
              ? cells[preview - 1].text || '설정된 미션이 없습니다.'
              : '활성화된 미션이 없습니다.'}
          </p>
          <p>
            미션 대상:{' '}
            {cells[preview - 1].missionTarget === 'both'
              ? '모두'
              : names[cells[preview - 1].missionTarget as Player]}
          </p>
          <p>
            특수 기능:{' '}
            {cells[preview - 1].effectEnabled ? effectDescription(cells[preview - 1]) : '없음'}
          </p>
        </Modal>
      )}
    </div>
  );
}
