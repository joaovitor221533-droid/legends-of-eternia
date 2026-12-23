import { Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CharacterSelect } from './components/CharacterSelect';
import { DialogueOverlay } from './components/DialogueOverlay';
import { FloatingTexts } from './components/FloatingTexts';
import { HUD } from './components/HUD';
import { MenuModals, type MenuTab } from './components/MenuModals';
import { MobileControls } from './components/MobileControls';
import { TitleScreen } from './components/TitleScreen';
import { TutorialOverlay } from './components/TutorialOverlay';
import { GameEngine } from './game/GameEngine';
import type { GameSnapshot } from './types/game';

const TUTORIAL_DONE_KEY = 'loe_tutorial_done_v1';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot | null>(null);
  const [menuTab, setMenuTab] = useState<MenuTab | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const tutorialPendingRef = useRef(false);

  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = new GameEngine(canvasRef.current, (s) => setSnap(s));
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Automatically open Shop modal when NPC finishes dialogue with shopId
  useEffect(() => {
    if (snap?.openShopId && !menuTab) {
      setMenuTab('shop');
    }
  }, [snap?.openShopId, menuTab]);

  // Keep pause menu synced with Escape key
  useEffect(() => {
    if (snap?.mode === 'paused' && !menuTab) {
      setMenuTab('pause');
    } else if (snap?.mode === 'playing' && menuTab === 'pause') {
      setMenuTab(null);
    }
  }, [snap?.mode, menuTab]);

  // Launch Vila Aurora guided tutorial right after New Game intro cutscene concludes
  useEffect(() => {
    if (tutorialPendingRef.current && snap?.mode === 'playing' && snap.regionId === 'aethelgard') {
      tutorialPendingRef.current = false;
      setTutorialOpen(true);
    }
  }, [snap?.mode, snap?.regionId]);

  const finishTutorial = () => {
    setTutorialOpen(false);
    try {
      localStorage.setItem(TUTORIAL_DONE_KEY, '1');
    } catch {
      // ignore
    }
  };

  const isTouchDevice =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));

  const showMobileControls =
    snap?.mode === 'playing' &&
    !menuTab &&
    (snap.settings.mobileControls === 'always' || (snap.settings.mobileControls === 'auto' && isTouchDevice));

  const openMenu = (tab: MenuTab) => {
    setMenuTab(tab);
    if (tab === 'pause' && snap?.mode === 'playing') {
      engineRef.current?.togglePause();
    }
  };

  const closeMenu = () => {
    if (menuTab === 'shop') engineRef.current?.closeShop();
    if (snap?.mode === 'paused') engineRef.current?.togglePause();
    setMenuTab(null);
  };

  return (
    <div className="eternia-root">
      <canvas ref={canvasRef} className="eternia-canvas" />

      {/* Loading screen */}
      {(!snap || snap.mode === 'loading') && (
        <div className="loading-screen">
          <div className="loading-crest">
            <Sparkles size={28} color="#f4c864" />
          </div>
          <h1 className="loading-title">LEGENDS OF ETERNIA</h1>
          <div className="loading-bar-wrap">
            <div className="loading-bar-fill" style={{ width: `${snap?.loadingPct ?? 12}%` }} />
          </div>
          <div className="loading-label">{snap?.loadingLabel ?? 'Carregando mundo 3D...'}</div>
        </div>
      )}

      {/* Title screen */}
      {snap?.mode === 'title' && !menuTab && (
        <TitleScreen
          hasSave={snap.hasSave}
          onNewGame={() => engineRef.current?.openCharacterSelect()}
          onContinue={() => {
            tutorialPendingRef.current = false;
            setTutorialOpen(false);
            void engineRef.current?.continueGame();
          }}
          onOpenSettings={() => setMenuTab('settings')}
        />
      )}

      {/* Character Select */}
      {snap?.mode === 'select' && (
        <CharacterSelect
          selectedId={snap.heroId}
          onSelect={(id) => void engineRef.current?.previewHero(id)}
          onConfirm={(id) => {
            try {
              localStorage.removeItem(TUTORIAL_DONE_KEY);
            } catch {
              // ignore
            }
            tutorialPendingRef.current = true;
            setTutorialOpen(false);
            void engineRef.current?.startNewGame(id);
          }}
          onBack={() => engineRef.current?.backToTitle()}
        />
      )}

      {/* Active Gameplay HUD & Controls */}
      {snap && (snap.mode === 'playing' || snap.mode === 'dialogue') && (
        <>
          <FloatingTexts items={snap.floatingTexts} />
          {snap.mode === 'playing' && (
            <HUD
              snap={snap}
              onOpenMenu={openMenu}
              onInteract={() => engineRef.current?.triggerInteract()}
              onSkill={(idx) => engineRef.current?.castSkill(idx)}
              onPotionHp={() => engineRef.current?.useItem('pot_hp')}
              onPotionMp={() => engineRef.current?.useItem('pot_mp')}
              onAttack={() => engineRef.current?.attackLight()}
            />
          )}
          <MobileControls
            snap={snap}
            visible={Boolean(showMobileControls)}
            onJoystick={(x, y) => engineRef.current?.setJoystick(x, y)}
            onCamStart={(id, x, y) => engineRef.current?.cameraTouchStart(id, x, y)}
            onCamMove={(id, x, y) => engineRef.current?.cameraTouchMove(id, x, y)}
            onCamEnd={(id) => engineRef.current?.cameraTouchEnd(id)}
            onAttack={() => engineRef.current?.attackLight()}
            onHeavy={() => engineRef.current?.attackHeavy()}
            onDodge={() => engineRef.current?.dodge()}
            onJump={() => engineRef.current?.jump()}
            onBlock={(active) => engineRef.current?.setBlocking(active)}
            onSkill={(idx) => engineRef.current?.castSkill(idx)}
            onPotionHp={() => engineRef.current?.useItem('pot_hp')}
          />
        </>
      )}

      {/* Guided Vila Aurora Tutorial with Typewriter + Web Speech API (pt-BR) */}
      {snap?.mode === 'playing' && tutorialOpen && !menuTab && (
        <TutorialOverlay onComplete={finishTutorial} onSkip={finishTutorial} />
      )}

      {/* Dialogue Cutscene */}
      {snap?.mode === 'dialogue' && snap.dialogue && (
        <DialogueOverlay
          lines={snap.dialogue.lines}
          index={snap.dialogue.index}
          onNext={() => engineRef.current?.advanceDialogue()}
        />
      )}

      {/* RPG Modal Menus */}
      {snap && menuTab && (
        <MenuModals
          tab={menuTab}
          snap={snap}
          onChangeTab={(t) => setMenuTab(t)}
          onClose={closeMenu}
          onUseItem={(id) => engineRef.current?.useItem(id)}
          onBuyItem={(id) => engineRef.current?.buyItem(id)}
          onUnlockTalent={(id) => engineRef.current?.unlockTalent(id)}
          onAddStat={(k) => engineRef.current?.allocateStat(k)}
          onTravel={(id) => void engineRef.current?.travelToRegion(id)}
          onUpdateSettings={(s) => engineRef.current?.updateSettings(s)}
          onSave={() => engineRef.current?.saveGame()}
          onTitle={() => {
            setTutorialOpen(false);
            setMenuTab(null);
            engineRef.current?.backToTitle();
          }}
          onResetSave={() => {
            setTutorialOpen(false);
            setMenuTab(null);
            engineRef.current?.resetSaveAndRestart();
          }}
          onChangeHero={() => {
            setTutorialOpen(false);
            setMenuTab(null);
            engineRef.current?.openCharacterSelect();
          }}
          onReplayTutorial={() => {
            closeMenu();
            setTutorialOpen(true);
          }}
        />
      )}

      {/* Game Over */}
      {snap?.mode === 'gameover' && (
        <div className="gameover-overlay">
          <h2 className="gameover-title">VOCÊ CAIU EM BATALHA</h2>
          <p style={{ color: 'var(--ink-cream)', margin: 0 }}>
            Suas armas e seu progresso foram preservados.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button className="btn-primary btn-sm" onClick={() => engineRef.current?.respawnAtVillage()}>
              Renascimento na Vila
            </button>
            <button className="btn-secondary btn-sm" onClick={() => engineRef.current?.backToTitle()}>
              Tela Inicial
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification Banner */}
      {snap?.toast && (
        <div className="toast-container">
          <div className="toast-banner">{snap.toast}</div>
        </div>
      )}
    </div>
  );
}
