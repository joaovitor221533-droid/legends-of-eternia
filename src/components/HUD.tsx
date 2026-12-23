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
import { useEffect, useRef } from 'react';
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

    // Terrain bg
    const bgMap: Record<string, string> = {
      aethelgard: '#2a4a2d',
      solaria: '#544322',
      borealis: '#334d63',
      ignis: '#522f1f',
      eternia: '#25263a',
    };
    ctx.fillStyle = bgMap[snap.regionId] || '#243a4d';
    ctx.fillRect(0, 0, w, h);

    // Road line
    ctx.strokeStyle = 'rgba(244, 200, 100, 0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.6);
    ctx.lineTo(w / 2, h * 0.08);
    ctx.stroke();

    // Markers
    for (const m of snap.minimap.markers) {
      const mx = (m.x * 0.45 + 0.5) * w;
      const my = (m.z * 0.45 + 0.5) * h;
      ctx.beginPath();
      if (m.kind === 'boss') {
        ctx.fillStyle = '#ff4d4d';
        ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
      } else if (m.kind === 'enemy') {
        ctx.fillStyle = '#ff9266';
        ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
      } else if (m.kind === 'npc') {
        ctx.fillStyle = '#ffd45c';
        ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
      } else if (m.kind === 'chest') {
        ctx.fillStyle = '#62e6ff';
        ctx.rect(mx - 2, my - 2, 4, 4);
      } else if (m.kind === 'portal') {
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 1.8;
        ctx.arc(mx, my, 4, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      ctx.fill();
    }

    // Player dot
    const px = (snap.minimap.playerX * 0.45 + 0.5) * w;
    const py = (snap.minimap.playerZ * 0.45 + 0.5) * h;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f4c864';
    ctx.lineWidth = 1.5;
    ctx.stroke();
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
          return (
            <button
              key={s.id}
              className={`skill-slot ${s.isUltimate ? 'ultimate' : ''} ${cd > 0 ? 'cooling' : ''}`}
              onClick={() => onSkill(idx as 0 | 1 | 2 | 3)}
              title={`${s.name} (${s.manaCost} MP) — ${s.desc}`}
            >
              <span className="skill-slot-key">{s.key}</span>
              {s.isUltimate ? <Zap size={20} color="#ffd45c" /> : s.kind === 'heal' ? <Shield size={18} color="#5ee6a0" /> : <Sparkles size={18} />}
              <span className="skill-slot-label">{s.name.split(' ')[0]}</span>
              {cd > 0 && <div className="skill-slot-cd">{cd.toFixed(1)}</div>}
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
