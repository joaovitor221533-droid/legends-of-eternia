import { Play, RotateCcw, Settings, Sparkles } from 'lucide-react';

interface Props {
  hasSave: boolean;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenSettings: () => void;
}

export function TitleScreen({ hasSave, onNewGame, onContinue, onOpenSettings }: Props) {
  return (
    <div className="title-overlay">
      <div className="title-header">
        <p className="title-sub">Crônicas da Estrela Primordial</p>
        <h1 className="title-main">LEGENDS OF ETERNIA</h1>
        <p className="title-creator">Criado por: José Vitor Rodrigues Fernandes</p>
        <div className="title-divider" />
      </div>

      <div className="title-actions">
        <button id="btn-new-game" className="btn-primary" onClick={onNewGame}>
          <Play size={18} />
          NOVO JOGO
        </button>

        {hasSave && (
          <button id="btn-continue-game" className="btn-secondary" onClick={onContinue}>
            <RotateCcw size={17} />
            CONTINUAR AVENTURA
          </button>
        )}

        <button id="btn-title-settings" className="btn-secondary" onClick={onOpenSettings}>
          <Settings size={17} />
          CONFIGURAÇÕES
        </button>
      </div>

      <div className="title-footer">
        <Sparkles size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
        Mundo Aberto 3D • 10 Heróis • 5 Regiões • Compatível com iPhone & Desktop
      </div>
    </div>
  );
}
