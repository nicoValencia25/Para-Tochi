// Procedural & custom music audio engine tailored for iPhone Safari (Web Audio API)
(function () {
  'use strict';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function smoothStep(x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    return x * x * (3.0 - 2.0 * x);
  }

  function moveToward(cur, target, maxDelta) {
    if (Math.abs(target - cur) <= maxDelta) return target;
    return cur + Math.sign(target - cur) * maxDelta;
  }

  class AudioManager {
    constructor(musicConfig) {
      this.musicConfig = musicConfig || {};
      this.masterVolume = Math.max(0.05, Math.min(1.0, Number(this.musicConfig.volumen) || 0.45));
      this.mainFade = 0.0;
      this.finaleFade = 0.0;
      this.isMuted = false;
      this.inFinale = false;
      this.started = false;
      this.hasDistinctFinaleMusic = false;

      this.ctx = null;
      this.mainGain = null;
      this.sfxGain = null;
      this.ambientSource = null;

      this.customMainAudio = null;
      this.customFinaleAudio = null;
      this.usingCustomMain = false;

      this.buffers = {
        ambient: null,
        step: null,
        hop: null,
        kiss: null,
        spark: null,
        paper: null,
        lantern: null,
        ignite: []
      };

      this._setupVisibilityHandlers();
    }

    _setupVisibilityHandlers() {
      document.addEventListener('visibilitychange', () => {
        if (!this.started) return;
        if (document.hidden) {
          if (this.ctx && this.ctx.state === 'running') {
            this.ctx.suspend().catch(() => {});
          }
          if (this.customMainAudio && !this.customMainAudio.paused) {
            this.customMainAudio.pause();
          }
          if (this.customFinaleAudio && !this.customFinaleAudio.paused) {
            this.customFinaleAudio.pause();
          }
        } else {
          if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
          }
          if (this.usingCustomMain && this.customMainAudio && !this.isMuted) {
            this.customMainAudio.play().catch(() => {});
          }
          if (this.inFinale && this.hasDistinctFinaleMusic && this.customFinaleAudio && !this.isMuted) {
            this.customFinaleAudio.play().catch(() => {});
          }
        }
      });
    }

    _ensureContext() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return true;
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;

      // Modern iOS Safari (iOS 17+/iOS 26) allows playing audio even when Silent switch is engaged
      try {
        if (navigator.audioSession) {
          navigator.audioSession.type = 'playback';
        }
      } catch (_) {}

      this.ctx = new AudioCtx();
      this.mainGain = this.ctx.createGain();
      this.mainGain.gain.value = 0;
      this.mainGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 1.0;
      this.sfxGain.connect(this.ctx.destination);

      this._buildAllBuffers();
      return true;
    }

    _createStereoBuffer(sr, left, right) {
      const len = left.length;
      const buf = this.ctx.createBuffer(2, len, sr);
      const chL = buf.getChannelData(0);
      const chR = buf.getChannelData(1);
      for (let i = 0; i < len; i++) {
        chL[i] = Math.tanh(left[i]);
        chR[i] = Math.tanh(right[i]);
      }
      return buf;
    }

    _buildAllBuffers() {
      if (!this.ctx || this.buffers.ambient) return;

      this.buffers.ambient = this._generateAmbientLoop();
      this.buffers.step = this._generateStep();
      this.buffers.hop = this._generateHop();
      this.buffers.kiss = this._generateKiss();
      this.buffers.spark = this._generateSpark();
      this.buffers.paper = this._generatePaper();
      this.buffers.lantern = this._generateLanternSwell();

      const chords = [
        [261.63, 329.63, 392.00, 523.25], // Cmaj
        [293.66, 392.00, 440.00, 587.33], // Dsus/G
        [329.63, 392.00, 493.88, 659.25], // Em7
        [349.23, 440.00, 523.25, 659.25], // Fmaj7
        [392.00, 493.88, 587.33, 783.99], // Gmaj
        [440.00, 523.25, 659.25, 783.99]  // Am7
      ];
      this.buffers.ignite = chords.map((ch) => this._generateIgniteChime(ch));
    }

    _generateAmbientLoop() {
      const sr = 22050;
      const chordDur = 5.0;
      const totalDur = chordDur * 4.0; // 20s seamless loop
      const count = Math.floor(sr * totalDur);
      const left = new Float32Array(count);
      const right = new Float32Array(count);

      // Warm romantic progression: Fmaj9 -> Cmaj9 -> Am9 -> G6
      const pads = [
        [174.61, 220.00, 261.63, 329.63, 392.00],
        [130.81, 196.00, 246.94, 293.66, 329.63],
        [110.00, 164.81, 246.94, 261.63, 329.63],
        [196.00, 246.94, 293.66, 329.63, 440.00]
      ];

      // Gentle music-box / felt-piano arpeggio notes per chord
      const notes = [
        [523.25, 659.25, 587.33, 440.00],
        [587.33, 523.25, 392.00, 493.88],
        [659.25, 587.33, 523.25, 493.88],
        [587.33, 493.88, 440.00, 392.00]
      ];

      const twoPi = Math.PI * 2.0;

      for (let c = 0; c < 4; c++) {
        const startSec = c * chordDur;
        const startIdx = Math.floor(startSec * sr);
        const padLen = Math.floor((chordDur + 1.4) * sr);
        const freqs = pads[c];

        for (let i = 0; i < padLen; i++) {
          const t = i / sr;
          let env = 1.0;
          if (t < 1.2) env = smoothStep(t / 1.2);
          else if (t > chordDur - 0.2) env = 1.0 - smoothStep((t - (chordDur - 0.2)) / 1.6);
          env *= 0.052;

          let lSum = 0;
          let rSum = 0;
          for (let n = 0; n < freqs.length; n++) {
            const f = freqs[n];
            const breath = 0.85 + 0.15 * Math.sin(twoPi * (0.18 + n * 0.04) * t);
            const h2 = 0.22 * Math.sin(twoPi * (f * 2.0) * t);
            const wL = Math.sin(twoPi * (f - 0.25) * t) + h2;
            const wR = Math.sin(twoPi * (f + 0.25) * t) + h2;
            lSum += wL * breath;
            rSum += wR * breath;
          }

          const idx = (startIdx + i) % count;
          left[idx] += lSum * env;
          right[idx] += rSum * env;
        }

        const mel = notes[c];
        for (let k = 0; k < mel.length; k++) {
          const noteTime = startSec + 0.55 + k * 1.15;
          const nStart = Math.floor(noteTime * sr);
          const nLen = Math.floor(2.6 * sr);
          const f = mel[k];
          const panL = k % 2 === 0 ? 0.62 : 0.38;
          const panR = 1.0 - panL;

          for (let i = 0; i < nLen; i++) {
            const t = i / sr;
            const atk = t < 0.025 ? t / 0.025 : 1.0;
            const dec = Math.exp(-t * 1.9);
            const sig =
              (Math.sin(twoPi * f * t) +
                0.28 * Math.sin(twoPi * f * 2.0 * t) * Math.exp(-t * 3.0) +
                0.08 * Math.sin(twoPi * f * 3.0 * t) * Math.exp(-t * 5.0)) *
              atk *
              dec *
              0.11;
            const idx = (nStart + i) % count;
            left[idx] += sig * panL;
            right[idx] += sig * panR;
          }
        }
      }

      return this._createStereoBuffer(sr, left, right);
    }

    _generateIgniteChime(freqs) {
      const sr = 22050;
      const count = Math.floor(sr * 2.6);
      const left = new Float32Array(count);
      const right = new Float32Array(count);
      const twoPi = Math.PI * 2.0;

      for (let n = 0; n < freqs.length; n++) {
        const delay = n * 0.075;
        const start = Math.floor(delay * sr);
        const f = freqs[n];
        const pan = 0.32 + 0.36 * (n / Math.max(1, freqs.length - 1));

        for (let i = start; i < count; i++) {
          const t = (i - start) / sr;
          const atk = t < 0.015 ? t / 0.015 : 1.0;
          const dec = Math.exp(-t * 2.05);
          const s =
            (Math.sin(twoPi * f * t) +
              0.32 * Math.sin(twoPi * f * 2.0 * t) * Math.exp(-t * 2.8) +
              0.12 * Math.sin(twoPi * f * 3.0 * t) * Math.exp(-t * 4.5)) *
            atk *
            dec *
            0.22;
          left[i] += s * (1.0 - pan * 0.5);
          right[i] += s * (0.5 + pan * 0.5);
        }
      }

      return this._createStereoBuffer(sr, left, right);
    }

    _generateLanternSwell() {
      const sr = 22050;
      const count = Math.floor(sr * 4.2);
      const left = new Float32Array(count);
      const right = new Float32Array(count);
      const twoPi = Math.PI * 2.0;

      const harp = [261.63, 329.63, 392.00, 493.88, 523.25, 587.33, 659.25, 783.99, 1046.50];
      for (let n = 0; n < harp.length; n++) {
        const start = Math.floor(n * 0.14 * sr);
        const f = harp[n];
        const pan = 0.2 + 0.6 * (n / (harp.length - 1));
        for (let i = start; i < count; i++) {
          const t = (i - start) / sr;
          const atk = t < 0.02 ? t / 0.02 : 1.0;
          const dec = Math.exp(-t * 1.25);
          const s =
            (Math.sin(twoPi * f * t) +
              0.25 * Math.sin(twoPi * f * 2.0 * t) * Math.exp(-t * 2.2)) *
            atk *
            dec *
            0.14;
          left[i] += s * (1.0 - pan * 0.5);
          right[i] += s * (0.5 + pan * 0.5);
        }
      }

      return this._createStereoBuffer(sr, left, right);
    }

    _generateKiss() {
      const sr = 22050;
      const count = Math.floor(sr * 1.15);
      const left = new Float32Array(count);
      const right = new Float32Array(count);
      const twoPi = Math.PI * 2.0;

      const freqs = [659.25, 880.00, 1046.50];
      const delays = [0.0, 0.11, 0.22];
      for (let n = 0; n < freqs.length; n++) {
        const start = Math.floor(delays[n] * sr);
        const f = freqs[n];
        for (let i = start; i < count; i++) {
          const t = (i - start) / sr;
          const atk = t < 0.018 ? t / 0.018 : 1.0;
          const dec = Math.exp(-t * 3.6);
          const s =
            (Math.sin(twoPi * f * t) +
              0.22 * Math.sin(twoPi * f * 2.0 * t) * Math.exp(-t * 5.0)) *
            atk *
            dec *
            0.16;
          left[i] += s * (0.55 - n * 0.06);
          right[i] += s * (0.45 + n * 0.06);
        }
      }
      return this._createStereoBuffer(sr, left, right);
    }

    _generateHop() {
      const sr = 22050;
      const count = Math.floor(sr * 0.18);
      const left = new Float32Array(count);
      const right = new Float32Array(count);
      const twoPi = Math.PI * 2.0;

      let phase = 0.0;
      for (let i = 0; i < count; i++) {
        const t = i / sr;
        const freq = 270.0 + t * 1150.0;
        phase += (twoPi * freq) / sr;
        const atk = t < 0.012 ? t / 0.012 : 1.0;
        const dec = Math.exp(-t * 17.5);
        const s =
          (Math.sin(phase) + 0.25 * Math.sin(phase * 2.0) * Math.exp(-t * 25.0)) *
          atk *
          dec *
          0.24;
        left[i] = s;
        right[i] = s;
      }
      return this._createStereoBuffer(sr, left, right);
    }

    _generateStep() {
      const sr = 22050;
      const count = Math.floor(sr * 0.14);
      const left = new Float32Array(count);
      const right = new Float32Array(count);
      const rng = mulberry32(42);
      const twoPi = Math.PI * 2.0;
      let lp = 0;

      for (let i = 0; i < count; i++) {
        const t = i / sr;
        const env = Math.sin(Math.PI * Math.min(1.0, t / 0.12)) * Math.exp(-t * 22.0);
        const noise = rng() * 2.0 - 1.0;
        lp = lp * 0.86 + noise * 0.14;
        const thud = Math.sin(twoPi * (115.0 - t * 280.0) * t) * 0.35;
        const s = (lp * 0.7 + thud) * env * 0.45;
        left[i] = s;
        right[i] = s;
      }
      return this._createStereoBuffer(sr, left, right);
    }

    _generateSpark() {
      const sr = 22050;
      const count = Math.floor(sr * 0.38);
      const left = new Float32Array(count);
      const right = new Float32Array(count);
      const rng = mulberry32(108);
      const twoPi = Math.PI * 2.0;
      let lp = 0;

      for (let i = 0; i < count; i++) {
        const t = i / sr;
        const env = (t < 0.04 ? t / 0.04 : 1.0) * Math.exp(-t * 7.5);
        const noise = rng() * 2.0 - 1.0;
        lp = lp * 0.72 + noise * 0.28;
        const shimmer = Math.sin(twoPi * (740.0 + t * 420.0) * t) * 0.08;
        const s = (lp * 0.35 + shimmer) * env;
        left[i] = s;
        right[i] = s * 0.95;
      }
      return this._createStereoBuffer(sr, left, right);
    }

    _generatePaper() {
      const sr = 22050;
      const count = Math.floor(sr * 0.24);
      const left = new Float32Array(count);
      const right = new Float32Array(count);
      const rng = mulberry32(77);
      let lp = 0;
      let prev = 0;

      for (let i = 0; i < count; i++) {
        const t = i / sr;
        const env = Math.sin(Math.PI * (t / 0.24)) * Math.exp(-t * 4.5);
        const noise = rng() * 2.0 - 1.0;
        lp = lp * 0.65 + noise * 0.35;
        const hp = lp - prev * 0.7;
        prev = lp;
        const s = hp * env * 0.28;
        left[i] = s * 0.95;
        right[i] = s;
      }
      return this._createStereoBuffer(sr, left, right);
    }

    startMusic() {
      if (!this._ensureContext()) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.started) return;
      this.started = true;

      const mainFile = (this.musicConfig.archivo || '').trim();
      const finaleFile = (this.musicConfig.archivo_final || '').trim();

      if (mainFile) {
        const mainUrl = mainFile.startsWith('musica/') ? './' + mainFile : './musica/' + mainFile;
        const audioEl = new Audio(mainUrl);
        audioEl.loop = true;
        audioEl.volume = 0;
        audioEl.preload = 'auto';
        this.customMainAudio = audioEl;
        this.usingCustomMain = true;

        audioEl.play().catch(() => {
          // Fallback to warm procedural ambient loop if custom file is missing or blocked
          this.usingCustomMain = false;
          this._startProceduralAmbient();
        });
      } else {
        this._startProceduralAmbient();
      }

      if (finaleFile && finaleFile.toLowerCase() !== mainFile.toLowerCase()) {
        const finUrl = finaleFile.startsWith('musica/') ? './' + finaleFile : './musica/' + finaleFile;
        const finEl = new Audio(finUrl);
        finEl.loop = true;
        finEl.volume = 0;
        finEl.preload = 'auto';
        this.customFinaleAudio = finEl;
        this.hasDistinctFinaleMusic = true;
      }
    }

    _startProceduralAmbient() {
      if (!this.ctx || !this.buffers.ambient || this.ambientSource) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.ambient;
      src.loop = true;
      src.connect(this.mainGain);
      src.start(0);
      this.ambientSource = src;
    }

    enterFinale() {
      this.inFinale = true;
      this.playLanternSwell();
      if (this.hasDistinctFinaleMusic && this.customFinaleAudio) {
        try {
          this.customFinaleAudio.currentTime = 0;
          this.customFinaleAudio.volume = 0;
          this.customFinaleAudio.play().catch(() => {});
        } catch (_) {}
      }
    }

    exitFinale() {
      this.inFinale = false;
    }

    toggleMute() {
      this._ensureContext();
      this.isMuted = !this.isMuted;
      this._applyVolumes();
      return this.isMuted;
    }

    adjustVolume(delta) {
      this.masterVolume = Math.max(0.05, Math.min(1.0, this.masterVolume + delta));
      if (this.isMuted && delta > 0) this.isMuted = false;
      this._applyVolumes();
    }

    update(dt) {
      if (!this.started) return;
      const mainTarget = this.inFinale && this.hasDistinctFinaleMusic ? 0.0 : 1.0;
      const finaleTarget = this.inFinale && this.hasDistinctFinaleMusic ? 1.0 : 0.0;
      const rate = 0.45 * dt;
      this.mainFade = moveToward(this.mainFade, mainTarget, rate);
      this.finaleFade = moveToward(this.finaleFade, finaleTarget, rate);
      this._applyVolumes();
    }

    _applyVolumes() {
      const mult = this.isMuted ? 0.0 : this.masterVolume;
      if (this.mainGain && this.ctx) {
        const val = this.usingCustomMain ? 0.0 : mult * this.mainFade;
        this.mainGain.gain.setTargetAtTime(val, this.ctx.currentTime, 0.04);
      }
      if (this.customMainAudio && this.usingCustomMain) {
        this.customMainAudio.volume = Math.max(0, Math.min(1, mult * this.mainFade));
      }
      if (this.customFinaleAudio && this.hasDistinctFinaleMusic) {
        this.customFinaleAudio.volume = Math.max(0, Math.min(1, mult * this.finaleFade));
      }
    }

    _playBuffer(buf, relVol) {
      if (this.isMuted || !buf || !this._ensureContext()) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const g = this.ctx.createGain();
        g.gain.value = Math.min(1.0, this.masterVolume * relVol * 1.4);
        src.connect(g);
        g.connect(this.sfxGain);
        src.start(0);
      } catch (_) {}
    }

    playStep() { this._playBuffer(this.buffers.step, 0.22); }
    playHop() { this._playBuffer(this.buffers.hop, 0.30); }
    playKiss() { this._playBuffer(this.buffers.kiss, 0.42); }
    playSpark() { this._playBuffer(this.buffers.spark, 0.28); }
    playPaper() { this._playBuffer(this.buffers.paper, 0.32); }
    playLanternSwell() { this._playBuffer(this.buffers.lantern, 0.60); }

    playIgnite(monthIndex) {
      if (!this.buffers.ignite || this.buffers.ignite.length === 0) return;
      const idx = Math.abs(monthIndex) % this.buffers.ignite.length;
      this._playBuffer(this.buffers.ignite[idx], 0.55);
    }
  }

  window.AudioManager = AudioManager;
})();
