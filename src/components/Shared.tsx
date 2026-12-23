import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { names } from '../model';
import type { Player, Pose } from '../model';
export function Character({
  player,
  pose = 'idle',
  className = '',
}: {
  player: Player;
  pose?: Pose;
  className?: string;
}) {
  return (
    <img
      className={`character ${player} ${className}`}
      src={`${import.meta.env.BASE_URL}characters/${player}/${pose}.png`}
      alt={`${names[player]} · ${{ idle: '대기', roll: '주사위 굴리기', walk: '이동', mission: '미션', select: '목적지 선택', reset: '출발로 복귀', win: '승리', lose: '패배' }[pose]}`}
      draggable={false}
    />
  );
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose?: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? 'wide' : ''}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
    >
      <div className="modal-head">
        <span>{title}</span>
        {onClose && (
          <button className="close" onClick={onClose} aria-label="닫기">
            ×
          </button>
        )}
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
const faces: Record<number, number[]> = {
  0: [5],
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};
export function Die({ value, rolling }: { value: number; rolling: boolean }) {
  return (
    <div
      role="img"
      aria-label={rolling ? '주사위 굴리는 중' : `주사위 ${value || '대기'}`}
      className={`die ${rolling ? 'rolling' : ''}`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={`dot ${faces[value || 1].includes(i + 1) ? 'visible' : ''}`} />
      ))}
    </div>
  );
}
export function Toggle({
  label,
  checked,
  onChange,
  note,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  note?: string;
}) {
  return (
    <label className="toggle-row">
      <span>
        <strong>{label}</strong>
        {note && <small>{note}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
