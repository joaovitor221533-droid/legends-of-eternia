import type { RegionId } from '../types/game';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private soundEnabled = true;
  private musicEnabled = true;
  private volume = 0.65;
  private currentRegion: RegionId = 'aethelgard';
  private stepIdx = 0;

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.volume;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.startMusicLoop();
    } catch {
      // Audio unsupported
    }
  }

  public setConfig(soundEnabled: boolean, musicEnabled: boolean, volume: number): void {
    this.soundEnabled = soundEnabled;
    this.musicEnabled = musicEnabled;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain) this.masterGain.gain.value = this.volume;
  }

  public setRegion(region: RegionId): void {
    this.currentRegion = region;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.16,
    delay = 0
  ): void {
    if (!this.soundEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private playNoise(duration: number, gainVal = 0.12, filterFreq = 1200): void {
    if (!this.soundEnabled || !this.ctx || !this.masterGain) return;
    const bufSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.value = gainVal;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start();
  }

  public sfxClick(): void {
    this.playTone(680, 920, 0.07, 'triangle', 0.08);
  }

  public sfxSlash(heavy = false): void {
    this.playNoise(heavy ? 0.22 : 0.12, heavy ? 0.18 : 0.11, heavy ? 700 : 1700);
    this.playTone(heavy ? 240 : 420, heavy ? 80 : 150, heavy ? 0.22 : 0.12, 'sawtooth', 0.07);
  }

  public sfxHit(crit = false): void {
    this.playTone(crit ? 280 : 180, 60, crit ? 0.18 : 0.11, 'square', crit ? 0.14 : 0.09);
    if (crit) this.playTone(880, 1320, 0.16, 'triangle', 0.12, 0.02);
    this.playNoise(0.08, 0.1, 1000);
  }

  public sfxPlayerHurt(): void {
    this.playTone(150, 72, 0.2, 'sawtooth', 0.15);
  }

  public sfxDodge(): void {
    this.playNoise(0.18, 0.1, 2100);
    this.playTone(300, 190, 0.14, 'sine', 0.06);
  }

  public sfxSkill(ult = false): void {
    if (ult) {
      this.playTone(220, 880, 0.45, 'sawtooth', 0.12);
      this.playTone(440, 1320, 0.55, 'triangle', 0.12, 0.08);
      this.playNoise(0.45, 0.15, 900);
    } else {
      this.playTone(330, 660, 0.2, 'triangle', 0.12);
      this.playNoise(0.16, 0.09, 1800);
    }
  }

  public sfxHeal(): void {
    this.playTone(523, 523, 0.22, 'sine', 0.1);
    this.playTone(659, 659, 0.24, 'sine', 0.1, 0.08);
    this.playTone(784, 1046, 0.35, 'triangle', 0.11, 0.16);
  }

  public sfxLevelUp(): void {
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((n, i) => this.playTone(n, n, 0.28, 'triangle', 0.13, i * 0.075));
  }

  public sfxChest(): void {
    this.playTone(587, 587, 0.16, 'triangle', 0.12);
    this.playTone(880, 1175, 0.32, 'sine', 0.13, 0.1);
  }

  public sfxQuest(): void {
    this.playTone(440, 440, 0.16, 'triangle', 0.1);
    this.playTone(554, 554, 0.18, 'triangle', 0.1, 0.09);
    this.playTone(659, 880, 0.3, 'triangle', 0.12, 0.18);
  }

  public sfxBossRoar(): void {
    this.playTone(110, 48, 0.7, 'sawtooth', 0.16);
    this.playNoise(0.6, 0.14, 420);
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const scales: Record<RegionId, number[]> = {
      aethelgard: [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3],
      solaria: [293.7, 329.6, 370.0, 440.0, 493.9, 587.3, 659.3],
      borealis: [246.9, 293.7, 329.6, 370.0, 440.0, 493.9, 587.3],
      ignis: [220.0, 233.1, 293.7, 329.6, 349.2, 440.0],
      eternia: [196.0, 220.0, 233.1, 293.7, 311.1, 392.0],
    };
    const pattern = [0, 2, 4, 2, 5, 4, 3, 1];

    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
      const scale = scales[this.currentRegion] || scales.aethelgard;
      const idx = pattern[this.stepIdx % pattern.length] % scale.length;
      const freq = scale[idx];
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = this.currentRegion === 'eternia' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(0.028, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 1.15);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.2);

      // Gentle bass pulse every 4 beats
      if (this.stepIdx % 4 === 0) {
        const bOsc = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        bOsc.type = 'sine';
        bOsc.frequency.setValueAtTime(scale[0] * 0.5, now);
        bg.gain.setValueAtTime(0.0005, now);
        bg.gain.linearRampToValueAtTime(0.032, now + 0.12);
        bg.gain.exponentialRampToValueAtTime(0.0005, now + 1.8);
        bOsc.connect(bg);
        bg.connect(this.masterGain);
        bOsc.start(now);
        bOsc.stop(now + 1.9);
      }
      this.stepIdx++;
    }, 680);
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
