import { ArrowLeft, Play, Shield, Sparkles, Swords } from 'lucide-react';
import { HEROES, HERO_MAP } from '../data/heroes';

interface Props {
  selectedId: string;
  onSelect: (id: string) => void;
  onConfirm: (id: string) => void;
  onBack: () => void;
}

const STAT_LABELS: { key: keyof typeof HEROES[0]['stats']; label: string }[] = [
  { key: 'forca', label: 'FOR' },
  { key: 'agilidade', label: 'AGI' },
  { key: 'inteligencia', label: 'INT' },
  { key: 'vitalidade', label: 'VIT' },
  { key: 'sorte', label: 'SOR' },
];

export function CharacterSelect({ selectedId, onSelect, onConfirm, onBack }: Props) {
  const hero = HERO_MAP[selectedId] || HEROES[0];

  return (
    <div className="select-overlay">
      <div className="select-topbar">
        <button id="btn-select-back" className="btn-secondary btn-sm select-back-btn" onClick={onBack}>
          <ArrowLeft size={16} />
          Voltar
        </button>
        <h2 className="select-heading">ESCOLHA SEU HERÓI</h2>
      </div>

      <div className="select-stage-spacer" />

      <div className="select-roster">
        {HEROES.map((h) => (
          <button
            key={h.id}
            id={`hero-pick-${h.id}`}
            className={`hero-card ${h.id === hero.id ? 'active' : ''}`}
            onClick={() => onSelect(h.id)}
          >
            <div className="hero-swatch" style={{ background: `linear-gradient(135deg, ${h.accentColor}, #1e2d40)` }}>
              {h.name[0]}
            </div>
            <div className="hero-card-info">
              <div className="hero-card-name">{h.name}</div>
              <div className="hero-card-role">
                {h.element} • {h.role.split(' / ')[0]}
              </div>
            </div>
          </button>
        ))}
      </div>

      <div className="select-detail">
        <div className="hero-detail-head">
          <div>
            <h3 className="hero-detail-title">{hero.name}</h3>
            <p className="hero-detail-sub">{hero.title}</p>
          </div>
          <div className="tag-row">
            <span className="tag">
              <Sparkles size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {hero.element}
            </span>
            <span className="tag">
              <Swords size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {hero.weaponType}
            </span>
            <span className="tag">
              <Shield size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              HP {hero.baseHp}
            </span>
          </div>
        </div>

        <p className="hero-detail-lore">{hero.lore}</p>

        <div className="stat-grid">
          {STAT_LABELS.map(({ key, label }) => {
            const val = hero.stats[key];
            return (
              <div className="stat-row" key={key}>
                <strong style={{ color: 'var(--gold-bright)' }}>{label}</strong>
                <div className="stat-track">
                  <div className="stat-fill" style={{ width: `${Math.min(100, (val / 22) * 100)}%` }} />
                </div>
                <span style={{ textAlign: 'right' }}>{val}</span>
              </div>
            );
          })}
        </div>

        <div className="skill-mini-list">
          {hero.skills.map((s) => (
            <div className="skill-mini" key={s.id}>
              <div className="skill-mini-head">
                <span>
                  <strong style={{ color: 'var(--gold-bright)', marginRight: 6 }}>[{s.key}]</strong>
                  {s.name}
                </span>
                <span style={{ color: 'var(--accent-azure)' }}>{s.manaCost} MP</span>
              </div>
              <div className="skill-mini-desc">{s.desc}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="select-bottom">
        <button id="btn-confirm-hero" className="btn-primary" onClick={() => onConfirm(hero.id)}>
          <Play size={18} />
          INICIAR COMO {hero.name.toUpperCase()}
        </button>
      </div>
    </div>
  );
}
