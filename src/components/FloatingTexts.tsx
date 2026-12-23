import type { FloatingTextItem } from '../types/game';

export function FloatingTexts({ items }: { items: FloatingTextItem[] }) {
  return (
    <div className="floating-layer">
      {items.map((it) => (
        <div
          key={it.id}
          className={`floating-text ${it.kind}`}
          style={{
            left: `${it.x}px`,
            top: `${it.y}px`,
            opacity: it.opacity,
          }}
        >
          {it.text}
        </div>
      ))}
    </div>
  );
}
