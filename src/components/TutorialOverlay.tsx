import { ChevronLeft, ChevronRight, FastForward, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { VILA_AURORA_TUTORIAL } from '../data/tutorial';

interface Props {
  onComplete: () => void;
  onSkip: () => void;
}

const MUTE_KEY = 'loe_tutorial_muted_v1';

function pickPortugueseVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  return (
    voices.find((v) => v.lang.toLowerCase() === 'pt-br') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('pt-br')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('pt')) ||
    null
  );
}

export function TutorialOverlay({ onComplete, onSkip }: Props) {
  const [stepIdx, setStepIdx] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [speechSupported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const voiceReadyRef = useRef(0);

  const step = VILA_AURORA_TUTORIAL[stepIdx];
  const isTyping = charCount < step.text.length;
  const isLast = stepIdx >= VILA_AURORA_TUTORIAL.length - 1;

  const stopSpeech = useCallback(() => {
    if (!speechSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore sandbox speech synthesis failures
    }
    setIsSpeaking(false);
  }, [speechSupported]);

  const speakStep = useCallback(
    (textToSpeak: string) => {
      if (!speechSupported || muted) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(textToSpeak);
        utter.lang = 'pt-BR';
        utter.rate = 1.02;
        utter.pitch = 1.0;
        const voice = pickPortugueseVoice();
        if (voice) utter.voice = voice;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
      }
    },
    [speechSupported, muted]
  );

  // Preload voices on browsers where getVoices() populates asynchronously
  useEffect(() => {
    if (!speechSupported) return;
    const onVoicesChanged = () => {
      voiceReadyRef.current += 1;
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoicesChanged);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', onVoicesChanged);
      stopSpeech();
    };
  }, [speechSupported, stopSpeech]);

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

  // Narrate current step automatically via Web Speech API in Portuguese
  useEffect(() => {
    if (muted) {
      stopSpeech();
      return;
    }
    const id = window.setTimeout(() => {
      speakStep(`${step.title}. ${step.text}`);
    }, 80);
    return () => {
      window.clearTimeout(id);
      stopSpeech();
    };
  }, [step.title, step.text, muted, speakStep, stopSpeech]);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MUTE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      if (next) stopSpeech();
      return next;
    });
  };

  const handleSkip = () => {
    stopSpeech();
    onSkip();
  };

  const handlePrev = () => {
    if (stepIdx <= 0) return;
    stopSpeech();
    setStepIdx((i) => Math.max(0, i - 1));
  };

  const handleNext = () => {
    if (isTyping) {
      setCharCount(step.text.length);
      return;
    }
    stopSpeech();
    if (isLast) {
      onComplete();
    } else {
      setStepIdx((i) => Math.min(VILA_AURORA_TUTORIAL.length - 1, i + 1));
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
                  onClick={() => speakStep(`${step.title}. ${step.text}`)}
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
