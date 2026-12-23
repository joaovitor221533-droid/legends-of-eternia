import {
  Backpack,
  BookOpen,
  Check,
  Coins,
  Map as MapIcon,
  Pause,
  Plus,
  Settings,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { HERO_MAP } from '../data/heroes';
import { ITEM_MAP, RARITY_LABEL, SHOPS } from '../data/items';
import { QUESTS } from '../data/quests';
import { REGION_LIST } from '../data/regions';
import type { BaseStats, GameSettings, GameSnapshot, RegionId } from '../types/game';

export type MenuTab = 'inventory' | 'skills' | 'map' | 'quests' | 'shop' | 'settings' | 'pause';

interface Props {
  tab: MenuTab;
  snap: GameSnapshot;
  onChangeTab: (t: MenuTab) => void;
  onClose: () => void;
  onUseItem: (id: string) => void;
  onBuyItem: (id: string) => void;
  onUnlockTalent: (id: string) => void;
  onAddStat: (key: keyof BaseStats) => void;
  onTravel: (id: RegionId) => void;
  onUpdateSettings: (s: Partial<GameSettings>) => void;
  onSave: () => void;
  onTitle: () => void;
  onResetSave: () => void;
  onChangeHero: () => void;
  onReplayTutorial?: () => void;
}

const STAT_META: { key: keyof BaseStats; label: string; tip: string }[] = [
  { key: 'forca', label: 'Força', tip: 'Dano físico' },
  { key: 'agilidade', label: 'Agilidade', tip: 'Velocidade e crítico' },
  { key: 'inteligencia', label: 'Inteligência', tip: 'Dano mágico e MP' },
  { key: 'vitalidade', label: 'Vitalidade', tip: 'Vida máxima e defesa' },
  { key: 'sorte', label: 'Sorte', tip: 'Crítico e ouro' },
];

export function MenuModals({
  tab,
  snap,
  onChangeTab,
  onClose,
  onUseItem,
  onBuyItem,
  onUnlockTalent,
  onAddStat,
  onTravel,
  onUpdateSettings,
  onSave,
  onTitle,
  onResetSave,
  onChangeHero,
  onReplayTutorial,
}: Props) {
  const hero = HERO_MAP[snap.heroId];
  const shop = snap.openShopId ? SHOPS[snap.openShopId] : null;
  const inGame = snap.mode !== 'title';

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-tabs">
            {inGame && (
              <>
                <button className={`tab-btn ${tab === 'inventory' ? 'active' : ''}`} onClick={() => onChangeTab('inventory')}>
                  <Backpack size={15} /> Inventário
                </button>
                <button className={`tab-btn ${tab === 'skills' ? 'active' : ''}`} onClick={() => onChangeTab('skills')}>
                  <Sparkles size={15} /> Herói
                </button>
                <button className={`tab-btn ${tab === 'map' ? 'active' : ''}`} onClick={() => onChangeTab('map')}>
                  <MapIcon size={15} /> Mapa
                </button>
                <button className={`tab-btn ${tab === 'quests' ? 'active' : ''}`} onClick={() => onChangeTab('quests')}>
                  <BookOpen size={15} /> Missões
                </button>
              </>
            )}
            {shop && (
              <button className={`tab-btn ${tab === 'shop' ? 'active' : ''}`} onClick={() => onChangeTab('shop')}>
                <ShoppingBag size={15} /> Loja
              </button>
            )}
            <button className={`tab-btn ${tab === 'settings' ? 'active' : ''}`} onClick={() => onChangeTab('settings')}>
              <Settings size={15} /> Config
            </button>
            {inGame && (
              <button className={`tab-btn ${tab === 'pause' ? 'active' : ''}`} onClick={() => onChangeTab('pause')}>
                <Pause size={15} /> Pausa
              </button>
            )}
          </div>
          <button className="btn-icon" onClick={onClose} title="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* ==================== INVENTORY ==================== */}
          {tab === 'inventory' && (
            <div className="menu-grid-2">
              <div className="card-surface">
                <h3>Equipamento Atual</h3>
                <div className="item-list">
                  {(['weapon', 'armor', 'accessory'] as const).map((slot) => {
                    const id = snap.equipped[slot];
                    const item = id ? ITEM_MAP[id] : null;
                    const label = slot === 'weapon' ? 'Arma' : slot === 'armor' ? 'Armadura' : 'Acessório';
                    return (
                      <div className="item-row" key={slot}>
                        <div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>{label}</div>
                          <strong className={item ? `rarity-${item.rarity}` : ''}>
                            {item ? item.name : 'Vazio'}
                          </strong>
                          {item && <div style={{ fontSize: '0.72rem', color: 'var(--ink-cream)' }}>{item.desc}</div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                  <span>ATQ: <strong>{snap.derivedAtk}</strong></span>
                  <span>DEF: <strong>{snap.derivedDef}</strong></span>
                  <span>CRIT: <strong>{snap.derivedCrit}%</strong></span>
                </div>
              </div>

              <div className="card-surface">
                <h3>Mochila • {snap.gold} ouro</h3>
                <div className="item-list">
                  {snap.inventory.length === 0 && <p style={{ color: 'var(--ink-muted)' }}>Sua mochila está vazia.</p>}
                  {snap.inventory.map(({ itemId, qty }) => {
                    const item = ITEM_MAP[itemId];
                    if (!item) return null;
                    const isEquipped =
                      snap.equipped.weapon === itemId ||
                      snap.equipped.armor === itemId ||
                      snap.equipped.accessory === itemId;
                    return (
                      <div className="item-row" key={itemId}>
                        <div style={{ minWidth: 0 }}>
                          <strong className={`rarity-${item.rarity}`}>
                            {item.name} {qty > 1 ? `×${qty}` : ''}
                          </strong>
                          <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                            {RARITY_LABEL[item.rarity]} • {item.desc}
                          </div>
                        </div>
                        <button
                          className="btn-secondary btn-sm"
                          disabled={isEquipped}
                          onClick={() => onUseItem(itemId)}
                        >
                          {isEquipped ? 'Em uso' : item.slot === 'consumable' ? 'Usar' : 'Equipar'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ==================== SKILLS, TALENTS & STATS ==================== */}
          {tab === 'skills' && hero && (
            <div className="menu-grid-2">
              <div className="card-surface">
                <h3>
                  {hero.name} — Nível {snap.level} ({snap.evolutionTitle})
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', marginTop: 0 }}>
                  Pontos de Atributo disponíveis:{' '}
                  <strong style={{ color: 'var(--gold-bright)' }}>{snap.statPoints}</strong>
                </p>
                <div className="item-list" style={{ gap: 6 }}>
                  {STAT_META.map(({ key, label, tip }) => (
                    <div className="item-row" key={key} style={{ padding: '7px 10px' }}>
                      <div>
                        <strong>{label}</strong>
                        <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', marginLeft: 8 }}>{tip}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <strong style={{ color: 'var(--gold-bright)' }}>{snap.totalStats[key]}</strong>
                        {snap.statPoints > 0 && (
                          <button className="btn-icon" style={{ width: 28, height: 28 }} onClick={() => onAddStat(key)}>
                            <Plus size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <h3 style={{ marginTop: 12, marginBottom: 8 }}>Evoluções</h3>
                <div className="item-list" style={{ gap: 6 }}>
                  {hero.evolutions.map((evo) => (
                    <div className="item-row" key={evo.level} style={{ padding: '7px 10px' }}>
                      <div>
                        <strong style={{ fontSize: '0.86rem' }}>
                          Nv. {evo.level} — {evo.title}
                        </strong>
                        <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>{evo.bonusDesc}</div>
                      </div>
                      {snap.level >= evo.level && <Check size={16} color="#5ee6a0" />}
                    </div>
                  ))}
                </div>
              </div>

              <div className="card-surface">
                <h3>
                  Árvore de Talentos ({snap.skillPoints} pts)
                </h3>
                <div className="talent-grid">
                  {hero.talents.map((t) => {
                    const unlocked = snap.unlockedTalents.includes(t.id);
                    return (
                      <div className={`talent-node ${unlocked ? 'unlocked' : ''}`} key={t.id}>
                        <div style={{ fontSize: '0.7rem', color: 'var(--gold-bright)' }}>Grau {t.tier}</div>
                        <strong style={{ fontSize: '0.9rem' }}>{t.name}</strong>
                        <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>{t.desc}</div>
                        <button
                          className={unlocked ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}
                          disabled={unlocked || snap.skillPoints < t.cost}
                          onClick={() => onUnlockTalent(t.id)}
                          style={{ marginTop: 4 }}
                        >
                          {unlocked ? 'Desbloqueado' : `Ativar (${t.cost} pt)`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ==================== WORLD MAP & FAST TRAVEL ==================== */}
          {tab === 'map' && (
            <div className="region-grid">
              {REGION_LIST.map((r) => {
                const isCurrent = snap.regionId === r.id;
                const bossDead = snap.defeatedBosses.includes(r.bossId);
                return (
                  <div className={`region-card ${isCurrent ? 'current' : ''}`} key={r.id}>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--gold-bright)', letterSpacing: '0.08em' }}>
                        Nível recomendado: {r.recommendedLevel}
                      </div>
                      <h3 style={{ fontFamily: 'var(--font-display)', margin: '4px 0', color: 'var(--ink-ivory)' }}>
                        {r.name}
                      </h3>
                      <div style={{ fontSize: '0.76rem', color: 'var(--accent-azure)', marginBottom: 6 }}>
                        {r.subtitle}
                      </div>
                      <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', margin: 0 }}>{r.description}</p>
                      {bossDead && (
                        <div style={{ marginTop: 8, fontSize: '0.74rem', color: '#5ee6a0' }}>
                          ✓ Guardião derrotado
                        </div>
                      )}
                    </div>
                    <button
                      className={isCurrent ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}
                      disabled={isCurrent}
                      onClick={() => {
                        onTravel(r.id);
                        onClose();
                      }}
                    >
                      {isCurrent ? 'Você está aqui' : 'Viajar Agora'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* ==================== QUEST LOG ==================== */}
          {tab === 'quests' && (
            <div className="item-list">
              {QUESTS.map((q) => {
                const st = snap.quests[q.id];
                const statusLabel =
                  st?.status === 'completed'
                    ? 'Concluída'
                    : st?.status === 'active'
                      ? `Em andamento (${st.progress}/${q.required})`
                      : 'Disponível';
                return (
                  <div className="item-row" key={q.id}>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: q.kind === 'main' ? 'var(--gold-bright)' : 'var(--accent-azure)' }}>
                        {q.kind === 'main' ? 'CAMPANHA PRINCIPAL' : 'MISSÃO SECUNDÁRIA'} • {statusLabel}
                      </div>
                      <strong>{q.title}</strong>
                      <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>{q.desc}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ink-cream)', marginTop: 3 }}>
                        Recompensa: {q.rewardXp} XP • {q.rewardGold} ouro
                        {q.rewardItemId && ITEM_MAP[q.rewardItemId] ? ` • ${ITEM_MAP[q.rewardItemId].name}` : ''}
                      </div>
                    </div>
                    {st?.status === 'completed' && <Check size={18} color="#5ee6a0" />}
                  </div>
                );
              })}
            </div>
          )}

          {/* ==================== SHOP ==================== */}
          {tab === 'shop' && shop && (
            <div className="card-surface">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h3 style={{ margin: 0 }}>{shop.title}</h3>
                <span style={{ color: 'var(--gold-bright)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Coins size={16} /> {snap.gold} ouro
                </span>
              </div>
              <div className="item-list">
                {shop.items.map((id) => {
                  const item = ITEM_MAP[id];
                  if (!item) return null;
                  return (
                    <div className="item-row" key={id}>
                      <div>
                        <strong className={`rarity-${item.rarity}`}>{item.name}</strong>
                        <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                          {RARITY_LABEL[item.rarity]} • {item.desc}
                        </div>
                      </div>
                      <button
                        className="btn-primary btn-sm"
                        disabled={snap.gold < item.price}
                        onClick={() => onBuyItem(id)}
                      >
                        {item.price} o
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ==================== SETTINGS ==================== */}
          {tab === 'settings' && (
            <div className="menu-grid-2">
              <div className="card-surface">
                <h3>Gráficos e Desempenho</h3>
                <div className="item-list">
                  <div className="item-row">
                    <span>Qualidade Visual</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {(['low', 'medium', 'high'] as const).map((q) => (
                        <button
                          key={q}
                          className={snap.settings.quality === q ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                          onClick={() => onUpdateSettings({ quality: q })}
                        >
                          {q === 'low' ? 'Baixa' : q === 'medium' ? 'Média' : 'Alta'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="item-row">
                    <span>Controles Mobile</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {(['auto', 'always', 'off'] as const).map((m) => (
                        <button
                          key={m}
                          className={snap.settings.mobileControls === m ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                          onClick={() => onUpdateSettings({ mobileControls: m })}
                        >
                          {m === 'auto' ? 'Auto' : m === 'always' ? 'Sempre' : 'Não'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="item-row">
                    <span>Ciclo Dia/Noite</span>
                    <input
                      type="range"
                      min={0}
                      max={4}
                      step={0.5}
                      value={snap.settings.dayNightSpeed}
                      onChange={(e) => onUpdateSettings({ dayNightSpeed: Number(e.target.value) })}
                    />
                  </div>
                </div>
              </div>

              <div className="card-surface">
                <h3>Áudio e Câmera</h3>
                <div className="item-list">
                  <div className="item-row">
                    <span>Efeitos Sonoros</span>
                    <button
                      className={snap.settings.soundEnabled ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                      onClick={() => onUpdateSettings({ soundEnabled: !snap.settings.soundEnabled })}
                    >
                      {snap.settings.soundEnabled ? 'Ligado' : 'Mudo'}
                    </button>
                  </div>
                  <div className="item-row">
                    <span>Música de Fundo</span>
                    <button
                      className={snap.settings.musicEnabled ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                      onClick={() => onUpdateSettings({ musicEnabled: !snap.settings.musicEnabled })}
                    >
                      {snap.settings.musicEnabled ? 'Ligada' : 'Desligada'}
                    </button>
                  </div>
                  <div className="item-row">
                    <span>Sensibilidade da Câmera</span>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.1}
                      value={snap.settings.cameraSensitivity}
                      onChange={(e) => onUpdateSettings({ cameraSensitivity: Number(e.target.value) })}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== PAUSE ==================== */}
          {tab === 'pause' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 360, margin: '8px auto' }}>
              <div className="card-surface" style={{ textAlign: 'center' }}>
                <h3 style={{ marginBottom: 6 }}>Progresso da Jornada</h3>
                <div style={{ fontSize: '0.84rem', color: 'var(--ink-cream)' }}>
                  Monstros derrotados: <strong>{snap.defeatedEnemies}</strong> • Chefes:{' '}
                  <strong>{snap.defeatedBosses.length}/5</strong>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: 4 }}>
                  Baús abertos: {snap.openedChests.length} • Tempo: {Math.floor(snap.playTimeSec / 60)}m{' '}
                  {snap.playTimeSec % 60}s
                </div>
              </div>
              <button className="btn-primary" onClick={onClose}>
                CONTINUAR JOGO
              </button>
              <button className="btn-secondary" onClick={() => { onSave(); onClose(); }}>
                SALVAR AGORA
              </button>
              {onReplayTutorial && (
                <button className="btn-secondary" onClick={onReplayTutorial}>
                  REVER TUTORIAL
                </button>
              )}
              <button className="btn-secondary" onClick={onChangeHero}>
                TROCAR DE HERÓI
              </button>
              <button className="btn-secondary" onClick={onTitle}>
                VOLTAR À TELA INICIAL
              </button>
              <button className="btn-secondary btn-danger" onClick={onResetSave}>
                APAGAR SAVE E RECOMEÇAR
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
