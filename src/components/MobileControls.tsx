import { ArrowUp, FlaskConical, Shield, Sparkles, Swords, Wind, Zap } from 'lucide-react';
import { useRef, useState } from 'react';
import type { GameSnapshot } from '../types/game';

interface Props {
  snap: GameSnapshot;
  visible: boolean;
  onJoystick: (x: number, y: number) => void;
  onCamStart: (id: number, x: number, y: number) => void;
  onCamMove: (id: number, x: number, y: number) => void;
  onCamEnd: (id: number) => void;
  onAttack: () => void;
  onHeavy: () => void;
  onDodge: () => void;
  onJump: () => void;
  onBlock: (active: boolean) => void;
  onSkill: (idx: 0 | 1 | 2 | 3) => void;
  onPotionHp: () => void;
}

export function MobileControls({
  snap,
  visible,
  onJoystick,
  onCamStart,
  onCamMove,
  onCamEnd,
  onAttack,
  onHeavy,
  onDodge,
  onJump,
  onBlock,
  onSkill,
  onPotionHp,
}: Props) {
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyId = useRef<number | null>(null);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });

  if (!visible) return null;

  const updateStick = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobPos({ x: dx, y: dy });
    onJoystick(dx / maxR, dy / maxR);
  };

  return (
    <div className="mobile-controls">
      {/* Right half touch camera orbit zone */}
      <div
        className="mobile-camera-zone"
        onTouchStart={(e) => {
          const t = e.changedTouches[0];
          if (t) onCamStart(t.identifier, t.clientX, t.clientY);
        }}
        onTouchMove={(e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            onCamMove(t.identifier, t.clientX, t.clientY);
          }
        }}
        onTouchEnd={(e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            onCamEnd(e.changedTouches[i].identifier);
          }
        }}
      />

      {/* Left virtual joystick */}
      <div
        ref={joyRef}
        className="joystick-zone"
        onTouchStart={(e) => {
          e.preventDefault();
          const t = e.changedTouches[0];
          if (!t) return;
          joyId.current = t.identifier;
          updateStick(t.clientX, t.clientY);
        }}
        onTouchMove={(e) => {
          e.preventDefault();
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === joyId.current) {
              updateStick(t.clientX, t.clientY);
              break;
            }
          }
        }}
        onTouchEnd={(e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === joyId.current) {
              joyId.current = null;
              setKnobPos({ x: 0, y: 0 });
              onJoystick(0, 0);
              break;
            }
          }
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') return;
          joyId.current = -1;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (joyId.current === -1) updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          if (joyId.current === -1) {
            joyId.current = null;
            setKnobPos({ x: 0, y: 0 });
            onJoystick(0, 0);
          }
        }}
      >
        <div
          className="joystick-knob"
          style={{ transform: `translate3d(${knobPos.x}px, ${knobPos.y}px, 0)` }}
        />
      </div>

      {/* Right thumb action buttons */}
      <div className="mobile-action-cluster">
        <button className="m-btn attack" onTouchStart={(e) => { e.preventDefault(); onAttack(); }} onClick={onAttack}>
          <Swords size={24} />
          <span>ATQ</span>
        </button>

        <button className="m-btn heavy" onTouchStart={(e) => { e.preventDefault(); onHeavy(); }} onClick={onHeavy}>
          <Swords size={16} color="#ffbe42" />
          <span>PES</span>
        </button>

        <button className="m-btn dodge" onTouchStart={(e) => { e.preventDefault(); onDodge(); }} onClick={onDodge}>
          <Wind size={17} />
          <span>ESQ</span>
        </button>

        <button className="m-btn jump" onTouchStart={(e) => { e.preventDefault(); onJump(); }} onClick={onJump}>
          <ArrowUp size={18} />
        </button>

        <button
          className="m-btn block"
          onTouchStart={(e) => { e.preventDefault(); onBlock(true); }}
          onTouchEnd={() => onBlock(false)}
          onMouseDown={() => onBlock(true)}
          onMouseUp={() => onBlock(false)}
        >
          <Shield size={16} />
        </button>

        <button className="m-btn skill1" onTouchStart={(e) => { e.preventDefault(); onSkill(0); }} onClick={() => onSkill(0)}>
          <Sparkles size={15} />
          <span>{snap.skillCooldowns[0] > 0 ? Math.ceil(snap.skillCooldowns[0]) : 'Q'}</span>
        </button>

        <button className="m-btn skill2" onTouchStart={(e) => { e.preventDefault(); onSkill(1); }} onClick={() => onSkill(1)}>
          <Sparkles size={15} color="#7ad7f0" />
          <span>{snap.skillCooldowns[1] > 0 ? Math.ceil(snap.skillCooldowns[1]) : 'E'}</span>
        </button>

        <button className="m-btn skill3" onTouchStart={(e) => { e.preventDefault(); onSkill(2); }} onClick={() => onSkill(2)}>
          <Sparkles size={15} color="#5ee6a0" />
          <span>{snap.skillCooldowns[2] > 0 ? Math.ceil(snap.skillCooldowns[2]) : 'R'}</span>
        </button>

        <button className="m-btn ult" onTouchStart={(e) => { e.preventDefault(); onSkill(3); }} onClick={() => onSkill(3)}>
          <Zap size={18} color="#ffd45c" />
          <span>{snap.skillCooldowns[3] > 0 ? Math.ceil(snap.skillCooldowns[3]) : 'ULT'}</span>
        </button>

        <button className="m-btn potion" onTouchStart={(e) => { e.preventDefault(); onPotionHp(); }} onClick={onPotionHp}>
          <FlaskConical size={15} color="#ff6b6b" />
          <span>{snap.potionQty}</span>
        </button>
      </div>
    </div>
  );
}
