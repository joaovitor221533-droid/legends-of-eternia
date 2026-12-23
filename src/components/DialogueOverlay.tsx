import type { DialogueLine } from '../types/game';

interface Props {
  lines: DialogueLine[];
  index: number;
  onNext: () => void;
}

export function DialogueOverlay({ lines, index, onNext }: Props) {
  const line = lines[index];
  if (!line) return null;
  const isLast = index >= lines.length - 1;

  return (
    <>
      <div className="cinema-bar-top" />
      <div className="cinema-bar-bottom" />
      <div className="dialogue-backdrop" onClick={onNext}>
        <div className="dialogue-box">
          <div>
            <span className="dialogue-speaker">{line.speaker}</span>
            {line.role && <span className="dialogue-role">{line.role}</span>}
          </div>
          <p className="dialogue-text">{line.text}</p>
          <div className="dialogue-footer">
            <span>
              {index + 1} / {lines.length}
            </span>
            <span>{isLast ? 'Toque para continuar ▸' : 'Próximo ▸'}</span>
          </div>
        </div>
      </div>
    </>
  );
}
