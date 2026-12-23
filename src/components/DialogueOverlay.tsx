import { RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isSpeechMuted, isSpeechSupported, setSpeechMuted, speakPortuguese, stopSpeech } from '../game/speech';
import type { DialogueLine } from '../types/game';

interface Props {
  lines: DialogueLine[];
  index: number;
  onNext: () => void;
}

export function DialogueOverlay({ lines, index, onNext }: Props) {
  const line = lines[index];
  const [speechSupported] = useState(isSpeechSupported);
  const [muted, setMuted] = useState(isSpeechMuted);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const lastSpokenRef = useRef<string>('');

  const readLine = useCallback(
    (target: DialogueLine | undefined, key: string, force = false) => {
      if (!target || !speechSupported || muted) {
        setIsSpeaking(false);
        return;
      }
      if (!force && lastSpokenRef.current === key) return;
      lastSpokenRef.current = key;
      const spoken = target.speaker ? `${target.speaker}: ${target.text}` : target.text;
      speakPortuguese(spoken, {
        rate: 1.02,
        pitch: target.speaker === 'Rei Aldric' ? 0.94 : 1.0,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    },
    [speechSupported, muted]
  );

  // Read aloud each step of the dialogue automatically via Web Speech API (pt-BR)
  useEffect(() => {
    if (!line) return;
    readLine(line, `${index}:${line.text}`);
  }, [line, index, readLine]);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  useEffect(() => {
    if (!speechSupported) return;
    const onVoicesChanged = () => {
      if (!muted && line) readLine(line, `${index}:${line.text}`, true);
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoicesChanged);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', onVoicesChanged);
    };
  }, [speechSupported, muted, line, index, readLine]);

  if (!line) return null;
  const isLast = index >= lines.length - 1;

  const handleAdvance = () => {
    const nextLine = lines[index + 1];
    if (nextLine && !muted && speechSupported) {
      // Trigger synchronously inside the click gesture for iPhone Safari speech unlock
      readLine(nextLine, `${index + 1}:${nextLine.text}`, true);
    } else {
      stopSpeech();
    }
    onNext();
  };

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !muted;
    setMuted(next);
    setSpeechMuted(next);
    if (next) {
      setIsSpeaking(false);
    } else {
      lastSpokenRef.current = `${index}:${line.text}`;
      const spoken = line.speaker ? `${line.speaker}: ${line.text}` : line.text;
      speakPortuguese(spoken, {
        rate: 1.02,
        pitch: line.speaker === 'Rei Aldric' ? 0.94 : 1.0,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    }
  };

  const handleRepeat = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (muted) {
      setMuted(false);
      setSpeechMuted(false);
    }
    lastSpokenRef.current = `${index}:${line.text}`;
    const spoken = line.speaker ? `${line.speaker}: ${line.text}` : line.text;
    speakPortuguese(spoken, {
      rate: 1.02,
      pitch: line.speaker === 'Rei Aldric' ? 0.94 : 1.0,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });
  };

  return (
    <>
      <div className="cinema-bar-top" />
      <div className="cinema-bar-bottom" />
      <div className="dialogue-backdrop" onClick={handleAdvance}>
        <div className="dialogue-box">
          <div className="dialogue-header">
            <div>
              <span className="dialogue-speaker">{line.speaker}</span>
              {line.role && <span className="dialogue-role">{line.role}</span>}
            </div>
            {speechSupported && (
              <div className="tutorial-audio-controls">
                <button
                  type="button"
                  className="tutorial-icon-btn"
                  onClick={handleRepeat}
                  title="Ouvir fala novamente"
                  aria-label="Ouvir fala novamente"
                >
                  <RotateCcw size={14} />
                </button>
                <button
                  type="button"
                  className={`tutorial-icon-btn ${isSpeaking ? 'speaking' : ''}`}
                  onClick={handleToggleMute}
                  title={muted ? 'Ativar narração em português' : 'Silenciar narração'}
                  aria-label={muted ? 'Ativar narração' : 'Silenciar narração'}
                >
                  {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
              </div>
            )}
          </div>
          <p className="dialogue-text">{line.text}</p>
          <div className="dialogue-footer">
            <span>
              {index + 1} / {lines.length}
            </span>
            <span>{isLast ? 'Toque para continuar ▸' : 'Próximo ▸'}</span>
          </div>
        </div>
      </div>
    </>
  );
}
