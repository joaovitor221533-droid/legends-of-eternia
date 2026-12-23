import {
  Backpack,
  BookOpen,
  Compass,
  FlaskConical,
  Map as MapIcon,
  Pause,
  Shield,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import { type CSSProperties, useEffect, useRef } from 'react';
import { HERO_MAP } from '../data/heroes';
import { QUEST_MAP } from '../data/quests';
import type { GameSnapshot } from '../types/game';

interface Props {
  snap: GameSnapshot;
  onOpenMenu: (tab: 'inventory' | 'skills' | 'map' | 'quests' | 'settings' | 'pause') => void;
  onInteract: () => void;
  onSkill: (idx: 0 | 1 | 2 | 3) => void;
  onPotionHp: () => void;
  onPotionMp: () => void;
  onAttack: () => void;
}

export function HUD({ snap, onOpenMenu, onInteract, onSkill, onPotionHp, onPotionMp, onAttack }: Props) {
  const hero = HERO_MAP[snap.heroId];
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  // Active quest tracker
  const activeQuestId =
    (snap.activeQuestId && snap.quests[snap.activeQuestId]?.status === 'active'
      ? snap.activeQuestId
      : Object.keys(snap.quests).find((id) => snap.quests[id].status === 'active')) || null;
  const activeQuest = activeQuestId ? QUEST_MAP[activeQuestId] : null;
  const activeProgress = activeQuestId ? snap.quests[activeQuestId]?.progress ?? 0 : 0;

  useEffect(() => {
    const cv = minimapRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const w = cv.width;
    const h = cv.height;
    ctx.clearRect(0, 0, w, h);

    // Terrain radial gradient bg
    const bgPalettes: Record<string, [string, string]> = {
      aethelgard: ['#356138', '#1d3621'],
      solaria: ['#70562a', '#3c2d15'],
      borealis: ['#456985', '#243a4c'],
      ignis: ['#6d3c23', '#361d12'],
      eternia: ['#353658', '#18192a'],
    };
    const [cIn, cOut] = bgPalettes[snap.regionId] || ['#2e4d63', '#192a38'];
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.08, w * 0.5, h * 0.5, w * 0.72);
    grad.addColorStop(0, cIn);
    grad.addColorStop(1, cOut);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle topographic concentric rings + crosshairs
    ctx.strokeStyle = 'rgba(248, 243, 230, 0.07)';
    ctx.lineWidth = 1;
    for (const r of [w * 0.22, w * 0.4]) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Water hint for Vale de Aethelgard (rio + Lago da Aurora)
    if (snap.regionId === 'aethelgard') {
      const half = Math.max(1, snap.minimap.worldSize / 2);
      ctx.save();
      ctx.strokeStyle = 'rgba(84, 198, 238, 0.42)';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const wx = -half + (i / 24) * half * 2;
        const wz = 40 + Math.sin(wx * 0.06) * 6;
        const rx = ((wx / half) * 0.45 + 0.5) * w;
        const ry = ((wz / half) * 0.45 + 0.5) * h;
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.stroke();
      const lx = ((58 / half) * 0.45 + 0.5) * w;
      const ly = ((38 / half) * 0.45 + 0.5) * h;
      ctx.fillStyle = 'rgba(84, 198, 238, 0.45)';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 10, 7.5, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Road line
    ctx.strokeStyle = 'rgba(244, 200, 100, 0.32)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.62);
    ctx.lineTo(w / 2, h * 0.08);
    ctx.stroke();

    // Markers with soft ambient glow for POIs
    for (const m of snap.minimap.markers) {
      const mx = (m.x * 0.45 + 0.5) * w;
      const my = (m.z * 0.45 + 0.5) * h;
      if (m.kind === 'boss') {
        ctx.fillStyle = 'rgba(255, 77, 77, 0.28)';
        ctx.beginPath();
        ctx.arc(mx, my, 8.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff4d4d';
        ctx.strokeStyle = '#ffd6a5';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(mx, my, 4.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (m.kind === 'enemy') {
        ctx.fillStyle = '#ff8a5c';
        ctx.beginPath();
        ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (m.kind === 'npc') {
        ctx.fillStyle = 'rgba(255, 212, 92, 0.24)';
        ctx.beginPath();
        ctx.arc(mx, my, 5.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd45c';
        ctx.beginPath();
        ctx.arc(mx, my, 2.9, 0, Math.PI * 2);
        ctx.fill();
      } else if (m.kind === 'chest') {
        ctx.fillStyle = '#62e6ff';
        ctx.fillRect(mx - 2.1, my - 2.1, 4.2, 4.2);
      } else if (m.kind === 'portal') {
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.35)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(mx, my, 4.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#d8b4fe';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(mx, my, 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Subtle cardinal ticks (N / L / S / O)
    ctx.font = '700 8px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(244, 200, 100, 0.85)';
    ctx.fillText('N', w / 2, 7.5);
    ctx.fillStyle = 'rgba(248, 243, 230, 0.45)';
    ctx.fillText('S', w / 2, h - 7);
    ctx.fillText('L', w - 7, h / 2);
    ctx.fillText('O', 7.5, h / 2);

    // Directional rotating player chevron (aligned with playerYaw)
    const px = (snap.minimap.playerX * 0.45 + 0.5) * w;
    const py = (snap.minimap.playerZ * 0.45 + 0.5) * h;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.PI - snap.minimap.playerYaw);
    // Soft directional FOV cone
    ctx.fillStyle = 'rgba(244, 200, 100, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 16, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fill();
    // Crisp arrow chevron
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#f4c864';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.6, 4.4);
    ctx.lineTo(0, 2);
    ctx.lineTo(-4.6, 4.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [snap.minimap, snap.regionId]);

  const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (snap.mp / Math.max(1, snap.maxMp)) * 100));
  const xpPct = Math.max(0, Math.min(100, (snap.xp / Math.max(1, snap.xpToNext)) * 100));

  return (
    <div className="hud-layer">
      {/* Top Left: Player Frame & Quest Tracker */}
      <div className="hud-top-left">
        <div className="player-frame">
          <div className="player-level-badge">
            <span>NV</span>
            <strong>{snap.level}</strong>
          </div>
          <div className="player-bars">
            <div className="player-name-row">
              <span>{hero?.name}</span>
              <span className="player-gold">{snap.gold} ouro</span>
            </div>
            <div className="bar-wrap">
              <div className="bar-fill hp" style={{ width: `${hpPct}%` }} />
              <div className="bar-text">
                {snap.hp} / {snap.maxHp}
              </div>
            </div>
            <div className="bar-wrap thin">
              <div className="bar-fill mp" style={{ width: `${mpPct}%` }} />
            </div>
            <div className="bar-wrap xp">
              <div className="bar-fill xp" style={{ width: `${xpPct}%` }} />
            </div>
          </div>
        </div>

        {activeQuest && (
          <div className="quest-tracker">
            <div className="quest-tracker-label">
              {activeQuest.kind === 'main' ? 'História Principal' : 'Missão Secundária'}
            </div>
            <div className="quest-tracker-title">{activeQuest.title}</div>
            <div className="quest-tracker-obj">
              {activeQuest.desc} ({activeProgress}/{activeQuest.required})
            </div>
          </div>
        )}
      </div>

      {/* Center Top: Boss Health Bar */}
      {snap.bossInfo && (
        <div className="boss-bar-wrap">
          <div className="boss-name">
            {snap.bossInfo.name} — {snap.bossInfo.title} {snap.bossInfo.phase > 1 ? `• Fase ${snap.bossInfo.phase}` : ''}
          </div>
          <div className="bar-wrap" style={{ height: 12 }}>
            <div
              className="bar-fill boss"
              style={{ width: `${Math.max(0, (snap.bossInfo.hp / Math.max(1, snap.bossInfo.maxHp)) * 100)}%` }}
            />
            <div className="bar-text">
              {snap.bossInfo.hp} / {snap.bossInfo.maxHp}
            </div>
          </div>
        </div>
      )}

      {/* Top Right: Quick Menu Buttons + Minimap */}
      <div className="hud-top-right">
        <div className="hud-menu-row">
          <button id="hud-btn-inv" className="btn-icon" title="Inventário" onClick={() => onOpenMenu('inventory')}>
            <Backpack size={18} />
          </button>
          <button id="hud-btn-skills" className="btn-icon" title="Habilidades & Talentos" onClick={() => onOpenMenu('skills')}>
            <Sparkles size={18} />
            {(snap.skillPoints > 0 || snap.statPoints > 0) && <span className="notif-dot" />}
          </button>
          <button id="hud-btn-quests" className="btn-icon" title="Missões" onClick={() => onOpenMenu('quests')}>
            <BookOpen size={18} />
          </button>
          <button id="hud-btn-map" className="btn-icon" title="Mapa & Viagem" onClick={() => onOpenMenu('map')}>
            <MapIcon size={18} />
          </button>
          <button id="hud-btn-pause" className="btn-icon" title="Pausa" onClick={() => onOpenMenu('pause')}>
            <Pause size={18} />
          </button>
        </div>

        <div className="minimap-card" onClick={() => onOpenMenu('map')} title="Abrir Mapa Mundial">
          <canvas ref={minimapRef} width={114} height={114} className="minimap-canvas" />
          <div className="minimap-meta">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <Compass size={10} /> {snap.regionName.replace('Vale de ', '').replace('Bosque de ', '').replace('Montanhas de ', '').replace('Deserto de ', '').replace('Cidadela de ', '')}
            </span>
            <span>{snap.timeLabel}</span>
          </div>
        </div>
      </div>

      {/* Combo Counter */}
      {snap.combo >= 2 && (
        <div className="combo-badge">
          <div className="combo-num">{snap.combo}</div>
          <div className="combo-label">COMBO</div>
        </div>
      )}

      {/* Water / Swimming State Indicator */}
      {snap.inWater && (
        <div className={`water-badge ${snap.isSwimming ? 'swimming' : ''}`}>
          <span>{snap.isSwimming ? 'Nadando • 56%' : 'Água rasa • 70%'}</span>
        </div>
      )}

      {/* Context Interact Prompt */}
      {snap.interactPrompt && (
        <button id="btn-interact" className="interact-prompt" onClick={onInteract}>
          <span className="interact-key">G</span>
          <span>{snap.interactPrompt.label}</span>
        </button>
      )}

      {/* Desktop Controls Hint */}
      <div className="controls-hint">
        WASD Mover • Clique/J Ataque • K Pesado • Shift Esquiva • Espaço Pular • B Defesa • Q/E/R/F Habilidades • G Interagir
      </div>

      {/* Desktop Skillbar */}
      <div className="desktop-skillbar">
        <button className="skill-slot" onClick={onAttack} title="Ataque Rápido (J / Clique)">
          <span className="skill-slot-key">J</span>
          <Swords size={18} />
          <span className="skill-slot-label">Ataque</span>
        </button>

        {hero?.skills.map((s, idx) => {
          const cd = snap.skillCooldowns[idx];
          const cdPct = cd > 0 ? Math.min(100, (cd / Math.max(0.5, s.cooldown)) * 100) : 0;
          return (
            <button
              key={s.id}
              className={`skill-slot ${s.isUltimate ? 'ultimate' : ''} ${cd > 0 ? 'cooling' : ''}`}
              style={cdPct > 0 ? ({ '--cd-pct': `${cdPct.toFixed(1)}%` } as CSSProperties) : undefined}
              onClick={() => onSkill(idx as 0 | 1 | 2 | 3)}
              title={`${s.name} (${s.manaCost} MP) — ${s.desc}`}
            >
              <span className="skill-slot-key">{s.key}</span>
              {s.isUltimate ? <Zap size={20} color="#ffd45c" /> : s.kind === 'heal' ? <Shield size={18} color="#5ee6a0" /> : <Sparkles size={18} />}
              <span className="skill-slot-label">{s.name.split(' ')[0]}</span>
              {cd > 0 && (
                <>
                  <div className="skill-slot-cd-fill" />
                  <div className="skill-slot-cd">{cd.toFixed(1)}</div>
                </>
              )}
            </button>
          );
        })}

        <button className="skill-slot" onClick={onPotionHp} title="Poção de Vida (1)">
          <span className="skill-slot-key">1</span>
          <FlaskConical size={18} color="#ff6b6b" />
          <span className="potion-count">{snap.potionQty}</span>
        </button>
        <button className="skill-slot" onClick={onPotionMp} title="Poção de Energia (2)">
          <span className="skill-slot-key">2</span>
          <FlaskConical size={18} color="#54cbf2" />
          <span className="potion-count">{snap.manaPotionQty}</span>
        </button>
      </div>
    </div>
  );
}
