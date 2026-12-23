import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { blankCell, clone, effects } from '../model';
import type { Cell, Effect, MissionSet, Target } from '../model';
import { store, useData } from '../store';
import { download, validateSet } from '../storage';
import { Board, Legend } from './Board';
import { Modal, Toggle } from './Shared';
const targetOptions = (
  <>
    <option value="both">모두</option>
    <option value="owner">지안</option>
    <option value="cat">고냐니</option>
  </>
);
export function Editor() {
  const data = useData(),
    set = data.sets.find((s) => s.id === data.activeSet)!;
  const [number, setNumber] = useState(1),
    [view, setView] = useState<'board' | 'list'>('board'),
    [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Cell>(clone(set.cells[0])),
    [notice, setNotice] = useState(''),
    [error, setError] = useState('');
  const [operation, setOperation] = useState<
      'new' | 'rename' | 'duplicate' | 'delete' | 'reset' | null
    >(null),
    [name, setName] = useState('');
  const [imported, setImported] = useState<MissionSet | null>(null);
  const configured = set.cells.filter(
    (c) => (c.missionEnabled && c.text.trim()) || (c.effectEnabled && c.effect !== 'none'),
  ).length;
  function open(n: number) {
    setNumber(n);
    setDraft(clone(set.cells[n - 1]));
    setEditing(true);
    setNotice('');
  }
  function patch(p: Partial<Cell>) {
    setDraft((d) => ({ ...d, ...p }));
  }
  function manage(op: NonNullable<typeof operation>) {
    setOperation(op);
    setName(
      op === 'rename'
        ? set.name
        : op === 'duplicate'
          ? `${set.name.slice(0, 95)} 복사본`
          : '새 미션 세트',
    );
  }
  function execute() {
    try {
      if (operation === 'new') store.addSet(name.trim());
      if (operation === 'duplicate') store.addSet(name.trim(), set);
      if (operation === 'rename') store.saveSet({ ...set, name: name.trim() });
      if (operation === 'delete') store.deleteSet(set.id);
      if (operation === 'reset')
        store.saveSet({ ...set, cells: Array.from({ length: 70 }, (_, i) => blankCell(i + 1)) });
      setOperation(null);
      setNotice('미션 세트를 저장했습니다.');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function importFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 10_000_000) throw new Error('10MB 이하 JSON 파일을 선택하세요.');
      setImported(validateSet(JSON.parse(await file.text())));
      setError('');
    } catch (err) {
      setError((err as Error).message);
    }
    e.target.value = '';
  }
  return (
    <section className="panel settings-panel">
      <div className="section-title">
        <div>
          <p className="eyebrow">MAKE IT YOURS</p>
          <h2>우리만의 미션 설정</h2>
          <p className="muted">원하는 칸에 미션과 특별한 규칙을 담아 보세요.</p>
        </div>
        <span className="pill">{configured} / 70 설정됨</span>
      </div>
      <div className="set-toolbar">
        <label className="set-select">
          미션 세트
          <select
            aria-label="미션 세트 선택"
            value={set.id}
            onChange={(e) => {
              store.selectSet(e.target.value);
              setEditing(false);
            }}
          >
            {data.sets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <div className="toolbar-actions">
          <button className="secondary" onClick={() => manage('new')}>
            ＋ 새 세트
          </button>
          <button className="secondary" onClick={() => manage('rename')}>
            이름 변경
          </button>
          <button className="secondary" onClick={() => manage('duplicate')}>
            복제
          </button>
          <button
            className="secondary"
            disabled={data.sets.length === 1}
            onClick={() => manage('delete')}
          >
            삭제
          </button>
          <button className="secondary" onClick={() => manage('reset')}>
            초기화
          </button>
        </div>
      </div>
      <div className="editor-subhead">
        <div className="segmented">
          <button className={view === 'board' ? 'active' : ''} onClick={() => setView('board')}>
            보드 보기
          </button>
          <button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}>
            목록 보기
          </button>
        </div>
        <div className="toolbar-actions">
          <button className="text-button" onClick={() => download('esemble-missions.json', set)}>
            ↓ JSON 내보내기
          </button>
          <label className="file-button">
            ↑ JSON 가져오기
            <input type="file" accept=".json,application/json" onChange={importFile} />
          </label>
        </div>
      </div>
      {view === 'board' ? (
        <>
          <Board
            cells={set.cells}
            game={null}
            settings={data.settings}
            selected={number}
            onSelect={open}
            editing
          />
          <Legend />
          <p className="small-note">
            칸을 선택해 편집하세요. 시작·도착 칸에도 미션을 설정할 수 있어요.
          </p>
        </>
      ) : (
        <div className="cell-list">
          {set.cells.map((c) => (
            <button
              key={c.number}
              className={`cell-row ${(c.missionEnabled && c.text) || (c.effectEnabled && c.effect !== 'none') ? 'configured' : ''}`}
              onClick={() => open(c.number)}
            >
              <b>{String(c.number).padStart(2, '0')}</b>
              <span>
                {c.title || (c.text ? '제목 없는 미션' : '미설정')}
                <small>
                  {c.missionEnabled && c.text
                    ? `미션 활성 · ${c.missionTarget === 'both' ? '모두' : c.missionTarget === 'owner' ? '지안' : '고냐니'}`
                    : '미션 비활성'}
                </small>
              </span>
              <span className="badge">
                {c.effectEnabled && c.effect !== 'none'
                  ? `${effects[c.effect].label} · ${c.effectTarget === 'both' ? '모두' : c.effectTarget === 'owner' ? '지안' : '고냐니'}`
                  : '특수 기능 없음'}
              </span>
              <span>›</span>
            </button>
          ))}
        </div>
      )}
      <p className="small-note">
        자동 저장됩니다. 진행 중인 게임에는 시작할 때 적용한 세트가 유지됩니다.
      </p>
      {notice && (
        <p role="status" className="success">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {editing && (
        <Modal title={`${number}번 칸 편집`} onClose={() => setEditing(false)} wide>
          <form
            className="cell-form"
            onSubmit={(e) => {
              e.preventDefault();
              const next = {
                ...set,
                cells: set.cells.map((c) => (c.number === number ? draft : c)),
              };
              store.saveSet(validateSet(next));
              setEditing(false);
              setNotice(`${number}번 칸을 저장했습니다.`);
            }}
          >
            <div className="form-columns">
              <fieldset>
                <legend>미션</legend>
                <Toggle
                  label="미션 활성화"
                  checked={draft.missionEnabled}
                  onChange={(v) => patch({ missionEnabled: v })}
                />
                <label>
                  미션 제목 <span className="muted">선택</span>
                  <input
                    value={draft.title}
                    maxLength={200}
                    onChange={(e) => patch({ title: e.target.value })}
                    placeholder="미션 제목"
                  />
                </label>
                <label>
                  미션 내용
                  <textarea
                    rows={5}
                    value={draft.text}
                    maxLength={50000}
                    onChange={(e) => patch({ text: e.target.value })}
                    placeholder="직접 작성한 미션을 입력하세요."
                  />
                </label>
                <label>
                  미션 적용 대상
                  <select
                    value={draft.missionTarget}
                    onChange={(e) => patch({ missionTarget: e.target.value as Target })}
                  >
                    {targetOptions}
                  </select>
                </label>
                <p className="small-note">내용이 비어 있으면 미션 팝업이 나타나지 않습니다.</p>
              </fieldset>
              <fieldset>
                <legend>특수 기능</legend>
                <Toggle
                  label="특수 기능 활성화"
                  checked={draft.effectEnabled}
                  onChange={(v) => patch({ effectEnabled: v })}
                />
                <label>
                  특수 기능 종류
                  <select
                    value={draft.effect}
                    onChange={(e) => patch({ effect: e.target.value as Effect })}
                  >
                    {Object.entries(effects).map(([key, v]) => (
                      <option key={key} value={key}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  특수 기능 적용 대상
                  <select
                    value={draft.effectTarget}
                    onChange={(e) => patch({ effectTarget: e.target.value as Target })}
                  >
                    {targetOptions}
                  </select>
                </label>
                {['teleport', 'forward', 'backward', 'rest', 'reroll'].includes(draft.effect) && (
                  <label>
                    {
                      (
                        {
                          teleport: '목적지 칸 번호',
                          forward: '앞으로 이동할 칸 수',
                          backward: '뒤로 이동할 칸 수',
                          rest: '쉬는 차례 수',
                          reroll: '추가 주사위 횟수',
                        } as Record<string, string>
                      )[draft.effect]
                    }
                    <input
                      type="number"
                      min={1}
                      max={70}
                      required
                      value={draft.value}
                      onChange={(e) => patch({ value: Number(e.target.value) })}
                    />
                  </label>
                )}
                {draft.effect === 'choose' && (
                  <p className="small-note">
                    도착한 플레이어의 목적지를 지안이 실시간으로 선택합니다.
                  </p>
                )}
                <label>
                  칸 색상
                  <div className="color-field">
                    <input
                      type="color"
                      aria-label="칸 색상"
                      value={draft.color || '#fff9f1'}
                      onChange={(e) => patch({ color: e.target.value })}
                    />
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => patch({ color: '' })}
                    >
                      기본 색상
                    </button>
                  </div>
                </label>
                {[1, 70].includes(number) && (
                  <p className="small-note">출발·도착 칸은 고유 색상과 기본 역할을 유지합니다.</p>
                )}
              </fieldset>
            </div>
            <div className="modal-actions">
              <button type="button" className="secondary" onClick={() => patch(blankCell(number))}>
                칸 초기화
              </button>
              <button type="submit" className="primary">
                저장하기
              </button>
            </div>
          </form>
        </Modal>
      )}
      {operation && (
        <Modal
          title={
            {
              new: '새 미션 세트',
              rename: '세트 이름 변경',
              duplicate: '미션 세트 복제',
              delete: '미션 세트 삭제',
              reset: '미션 세트 초기화',
            }[operation]
          }
          onClose={() => setOperation(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              execute();
            }}
          >
            {['new', 'rename', 'duplicate'].includes(operation) ? (
              <label>
                세트 이름
                <input
                  value={name}
                  maxLength={100}
                  required
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                />
              </label>
            ) : (
              <p>
                ‘{set.name}’{operation === 'delete' ? '를 삭제' : '의 모든 미션과 기능을 초기화'}
                할까요? 진행 중인 게임은 유지됩니다.
              </p>
            )}
            <div className="modal-actions">
              <button type="button" className="secondary" onClick={() => setOperation(null)}>
                취소
              </button>
              <button
                className="primary"
                disabled={['new', 'rename', 'duplicate'].includes(operation) && !name.trim()}
              >
                확인
              </button>
            </div>
          </form>
        </Modal>
      )}
      {imported && (
        <Modal title="미션 세트 가져오기" onClose={() => setImported(null)}>
          <p>‘{imported.name}’을 새 세트로 추가할까요?</p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setImported(null)}>
              취소
            </button>
            <button
              className="primary"
              onClick={() => {
                try {
                  store.importSet(imported);
                  setImported(null);
                  setNotice('미션 세트를 가져왔습니다.');
                } catch (e) {
                  setError((e as Error).message);
                  setImported(null);
                }
              }}
            >
              가져오기
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
