import { ChevronLeft, ChevronRight, FastForward, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { VILA_AURORA_TUTORIAL } from '../data/tutorial';
import { isSpeechMuted, isSpeechSupported, setSpeechMuted, speakPortuguese, stopSpeech } from '../game/speech';

interface Props {
  onComplete: () => void;
  onSkip: () => void;
}

export function TutorialOverlay({ onComplete, onSkip }: Props) {
  const [stepIdx, setStepIdx] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [muted, setMuted] = useState(isSpeechMuted);
  const [speechSupported] = useState(isSpeechSupported);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const lastSpokenRef = useRef<string>('');

  const step = VILA_AURORA_TUTORIAL[stepIdx];
  const isTyping = charCount < step.text.length;
  const isLast = stepIdx >= VILA_AURORA_TUTORIAL.length - 1;

  const readStep = useCallback(
    (idx: number, force = false) => {
      const target = VILA_AURORA_TUTORIAL[idx];
      if (!target || !speechSupported || muted) {
        setIsSpeaking(false);
        return;
      }
      const key = `${idx}:${target.id}`;
      if (!force && lastSpokenRef.current === key) return;
      lastSpokenRef.current = key;
      speakPortuguese(`${target.title}. ${target.text}`, {
        rate: 1.02,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    },
    [speechSupported, muted]
  );

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  // Typewriter effect per step
  useEffect(() => {
    setCharCount(0);
    const total = step.text.length;
    const timer = window.setInterval(() => {
      setCharCount((prev) => {
        if (prev >= total) {
          window.clearInterval(timer);
          return total;
        }
        return prev + 1;
      });
    }, 24);
    return () => window.clearInterval(timer);
  }, [step.text]);

  // Auto-narrate current step via Web Speech API in Portuguese
  useEffect(() => {
    if (muted) {
      stopSpeech();
      return;
    }
    readStep(stepIdx);
  }, [stepIdx, muted, readStep]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSpeechMuted(next);
    if (next) {
      setIsSpeaking(false);
    } else {
      lastSpokenRef.current = `${stepIdx}:${step.id}`;
      speakPortuguese(`${step.title}. ${step.text}`, {
        rate: 1.02,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    }
  };

  const handleRepeat = () => {
    if (muted) {
      setMuted(false);
      setSpeechMuted(false);
    }
    lastSpokenRef.current = `${stepIdx}:${step.id}`;
    speakPortuguese(`${step.title}. ${step.text}`, {
      rate: 1.02,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });
  };

  const handleSkip = () => {
    stopSpeech();
    onSkip();
  };

  const handlePrev = () => {
    if (stepIdx <= 0) return;
    const prevIdx = Math.max(0, stepIdx - 1);
    readStep(prevIdx, true);
    setStepIdx(prevIdx);
  };

  const handleNext = () => {
    if (isTyping) {
      setCharCount(step.text.length);
      return;
    }
    if (isLast) {
      stopSpeech();
      onComplete();
    } else {
      const nextIdx = Math.min(VILA_AURORA_TUTORIAL.length - 1, stepIdx + 1);
      readStep(nextIdx, true);
      setStepIdx(nextIdx);
    }
  };

  const visibleText = step.text.slice(0, charCount);

  return (
    <div className="tutorial-wrap" role="dialog" aria-label={`Tutorial: ${step.title}`}>
      <div className="tutorial-card">
        <div className="tutorial-header">
          <div className="tutorial-title-group">
            <span className="tutorial-badge">
              <Sparkles size={12} /> {step.speaker}
            </span>
            <h3 className="tutorial-title">{step.title}</h3>
          </div>

          <div className="tutorial-audio-controls">
            {speechSupported && (
              <>
                <button
                  type="button"
                  className="tutorial-icon-btn"
                  onClick={handleRepeat}
                  title="Ouvir narração novamente"
                  aria-label="Repetir narração"
                >
                  <RotateCcw size={14} />
                </button>
                <button
                  type="button"
                  className={`tutorial-icon-btn ${isSpeaking ? 'speaking' : ''}`}
                  onClick={toggleMute}
                  title={muted ? 'Ativar narração em português' : 'Silenciar narração'}
                  aria-label={muted ? 'Ativar narração' : 'Silenciar narração'}
                >
                  {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
              </>
            )}
            <button
              id="btn-tutorial-skip"
              type="button"
              className="tutorial-skip-btn"
              onClick={handleSkip}
            >
              <FastForward size={13} /> Pular
            </button>
          </div>
        </div>

        <p
          className="tutorial-text"
          onClick={() => {
            if (isTyping) setCharCount(step.text.length);
          }}
        >
          {visibleText}
          {isTyping && <span className="tutorial-cursor">▍</span>}
        </p>

        <div className="tutorial-tip">{step.tip}</div>

        <div className="tutorial-footer">
          <div className="tutorial-dots" aria-label={`Etapa ${stepIdx + 1} de ${VILA_AURORA_TUTORIAL.length}`}>
            {VILA_AURORA_TUTORIAL.map((s, idx) => (
              <span
                key={s.id}
                className={`tutorial-dot ${idx === stepIdx ? 'active' : idx < stepIdx ? 'done' : ''}`}
              />
            ))}
            <span className="tutorial-step-count">
              {stepIdx + 1}/{VILA_AURORA_TUTORIAL.length}
            </span>
          </div>

          <div className="tutorial-nav">
            {stepIdx > 0 && (
              <button type="button" className="tutorial-nav-btn secondary" onClick={handlePrev}>
                <ChevronLeft size={15} /> Anterior
              </button>
            )}
            <button id="btn-tutorial-next" type="button" className="tutorial-nav-btn primary" onClick={handleNext}>
              {isTyping ? 'Mostrar tudo' : isLast ? 'Começar!' : 'Próximo'}
              {!isLast && <ChevronRight size={15} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
