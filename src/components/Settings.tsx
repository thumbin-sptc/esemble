import { useState } from 'react';
import type { ChangeEvent } from 'react';
import type { Data, Settings as SettingsType } from '../model';
import { store, useData } from '../store';
import { download, initialData, validateData, validateSet } from '../storage';
import { Modal, Toggle } from './Shared';
export function Settings() {
  const data = useData(),
    s = data.settings;
  const [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [confirm, setConfirm] = useState<'game' | 'all' | null>(null),
    [backup, setBackup] = useState<Data | null>(null);
  function update<K extends keyof SettingsType>(key: K, value: SettingsType[K]) {
    store.settings({ [key]: value });
  }
  async function read(e: ChangeEvent<HTMLInputElement>, kind: 'set' | 'backup') {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 20_000_000) throw new Error('20MB 이하 JSON 파일을 선택하세요.');
      const raw = JSON.parse(await file.text());
      if (kind === 'set') {
        store.importSet(validateSet(raw));
        setNotice('미션 세트를 추가했습니다.');
      } else setBackup(validateData(raw));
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
          <p className="eyebrow">JUST THE WAY YOU LIKE</p>
          <h2>환경 설정</h2>
          <p className="muted">두 사람에게 편한 속도와 규칙으로 즐겨요.</p>
        </div>
        <span className="pill">자동 저장</span>
      </div>
      <div className="preferences-grid">
        <fieldset>
          <legend>게임 설정</legend>
          <label>
            선공 플레이어
            <select
              value={s.first}
              onChange={(e) => update('first', e.target.value as SettingsType['first'])}
            >
              <option value="owner">지안</option>
              <option value="cat">고냐니</option>
              <option value="random">무작위</option>
            </select>
          </label>
          <Toggle
            label="연쇄 발동 허용"
            note="특수 이동 후 도착 칸의 미션과 기능 실행"
            checked={s.chain}
            onChange={(v) => update('chain', v)}
          />
          <p className="small-note">
            선공과 연쇄 발동은 새 게임부터 적용됩니다. 같은 칸 재방문 또는 최대 16회에서 연쇄를
            중지합니다.
          </p>
          <Toggle
            label="특수 칸 표시"
            checked={s.showSpecial}
            onChange={(v) => update('showSpecial', v)}
          />
          <Toggle
            label="게임 중 미션 미리보기"
            note="게임 보드의 칸을 눌러 내용을 확인"
            checked={s.preview}
            onChange={(v) => update('preview', v)}
          />
        </fieldset>
        <fieldset>
          <legend>화면 및 효과</legend>
          <Toggle label="다크 모드" checked={s.dark} onChange={(v) => update('dark', v)} />
          <Toggle
            label="효과음"
            note="주사위와 이동 효과음"
            checked={s.sound}
            onChange={(v) => update('sound', v)}
          />
          <Toggle
            label="애니메이션 최소화"
            note="기기의 동작 줄이기 설정도 반영합니다"
            checked={s.reducedMotion}
            onChange={(v) => update('reducedMotion', v)}
          />
          <label>
            주사위 애니메이션 속도
            <select value={s.diceMs} onChange={(e) => update('diceMs', Number(e.target.value))}>
              <option value={350}>빠르게</option>
              <option value={700}>보통</option>
              <option value={1200}>느리게</option>
            </select>
          </label>
          <label>
            말 이동 속도
            <select value={s.stepMs} onChange={(e) => update('stepMs', Number(e.target.value))}>
              <option value={70}>빠르게</option>
              <option value={150}>보통</option>
              <option value={300}>느리게</option>
            </select>
          </label>
        </fieldset>
        <fieldset className="data-panel">
          <legend>데이터 관리</legend>
          <p className="muted">
            미션은 이 기기의 브라우저에 저장됩니다. localStorage는 암호화된 저장소가 아니며 브라우저
            데이터를 삭제하면 저장 정보도 사라집니다. 중요한 미션은 JSON으로 백업하세요.
          </p>
          <div className="data-actions">
            <button
              className="secondary"
              onClick={() =>
                download(
                  'esemble-missions.json',
                  data.sets.find((s) => s.id === data.activeSet),
                )
              }
            >
              미션 세트 내보내기
            </button>
            <label className="file-button secondary">
              미션 세트 가져오기
              <input type="file" accept=".json,application/json" onChange={(e) => read(e, 'set')} />
            </label>
            <button className="secondary" onClick={() => download('esemble-backup.json', data)}>
              전체 데이터 백업
            </button>
            <label className="file-button secondary">
              백업 복원
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => read(e, 'backup')}
              />
            </label>
            <button className="secondary" onClick={() => setConfirm('game')}>
              현재 게임 초기화
            </button>
            <button className="secondary danger" onClick={() => setConfirm('all')}>
              전체 데이터 초기화
            </button>
          </div>
        </fieldset>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="success">
          {notice}
        </p>
      )}
      {confirm && (
        <Modal
          title={confirm === 'all' ? '전체 데이터 초기화' : '현재 게임 초기화'}
          onClose={() => setConfirm(null)}
        >
          <p>
            {confirm === 'all'
              ? '모든 미션 세트, 환경 설정과 게임 기록을 삭제할까요? 이 작업은 되돌릴 수 없습니다. 먼저 전체 데이터 백업을 권장합니다.'
              : '진행 중인 게임과 게임 기록을 삭제할까요? 미션 세트는 유지됩니다.'}
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setConfirm(null)}>
              취소
            </button>
            <button
              className="primary"
              onClick={() => {
                if (confirm === 'all') store.replace(initialData());
                else store.clearGame();
                setConfirm(null);
                setNotice('초기화했습니다.');
              }}
            >
              초기화
            </button>
          </div>
        </Modal>
      )}
      {backup && (
        <Modal title="전체 백업 복원" onClose={() => setBackup(null)}>
          <p>
            미션 세트 {backup.sets.length}개와{' '}
            {backup.game ? `${backup.game.turn}턴의 게임` : '게임이 없는 상태'}를 복원합니다. 현재
            데이터 전체가 교체됩니다.
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setBackup(null)}>
              취소
            </button>
            <button
              className="primary"
              onClick={() => {
                store.replace(backup);
                setBackup(null);
                setNotice('백업을 복원했습니다.');
              }}
            >
              복원하기
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
