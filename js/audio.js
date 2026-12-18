/* STARFALL // OUTPOST KESTREL — procedural audio engine
 * Every sound in the game is synthesized at runtime with the Web Audio API.
 * No sample files, no network requests.
 */
(function () {
  'use strict';

  const midiToHz = function (m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  };

  const THROTTLE_MS = {
    vulcan: 34,
    laser: 150,
    explosion: 42,
    rocketHit: 46,
    bombExplode: 38,
    death: 30,
    deathAir: 34,
    cryoPulse: 220,
    coreHit: 160,
    bossRoar: 1000,
    bossDeath: 500,
    ui: 28,
    select: 40,
    error: 180,
    build: 80,
    upgrade: 120,
    sell: 120,
    freeze: 90,
    orbitalCharge: 400,
    orbitalImpact: 400,
    novaBeacon: 300,
    bombDrop: 55,
    cryoStorm: 600,
    waveHorn: 400,
    waveClear: 400,
    ready: 400,
  };

  const samples={};
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.sfxGain = null;
      this.musicGain = null;
      this.reverbReturn = null;
      this.noiseBuffer = null;
      this.muted = false;
      this.musicStarted = false;
      this.musicTimer = null;
      this.nextStepTime = 0;
      this.stepIndex = 0;
      this.intensity = 0;
      this.musicDucked = false;
      this._lastPlay = {};
      this._volume = 0.86;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(function () {});
        }
        return;
      }
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
      } catch (err) {
        this.ctx = null;
        return;
      }
      const ctx = this.ctx;

      // Master chain: everything -> gentle glue compressor -> output.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.22;
      comp.connect(ctx.destination);

      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this._volume;
      this.master.connect(comp);

      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = 0.9;
      this.sfxGain.connect(this.master);

      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = 0.34;
      this.musicGain.connect(this.master);

      // Synthetic hall impulse response for that big pre-rendered sci-fi sound.
      const irLen = Math.floor(ctx.sampleRate * 1.9);
      const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch);
        let last = 0;
        for (let i = 0; i < irLen; i++) {
          const t = i / irLen;
          const white = Math.random() * 2 - 1;
          last = last * 0.55 + white * 0.45;
          data[i] = last * Math.pow(1 - t, 2.4) * (i < 800 ? i / 800 : 1);
        }
      }
      const conv = ctx.createConvolver();
      conv.buffer = ir;
      this.reverbReturn = ctx.createGain();
      this.reverbReturn.gain.value = 0.52;
      conv.connect(this.reverbReturn);
      this.reverbReturn.connect(this.master);
      this.reverbIn = conv;

      // Two seconds of cached white noise, shared by every noise voice.
      const nLen = Math.floor(ctx.sampleRate * 2);
      const nb = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nd = nb.getChannelData(0);
      for (let i = 0; i < nLen; i++) nd[i] = Math.random() * 2 - 1;
      this.noiseBuffer = nb;

      if (this.musicStarted) this._startScheduler();
    }

    now() {
      return this.ctx ? this.ctx.currentTime : 0;
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(this.muted ? 0 : this._volume, t, 0.04);
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    setDucked(ducked) {
      this.musicDucked = !!ducked;
      if (!this.ctx) return;
      const target = ducked ? 0.1 : 0.34;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
    }

    setIntensity(level) {
      this.intensity = Math.max(0, Math.min(2, level));
    }

    // ---------------------------------------------------------------- sound bus helpers
    _group(pan, volume, wet) {
      const ctx = this.ctx;
      const g = ctx.createGain();
      g.gain.value = volume == null ? 1 : volume;
      const p = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      if (p) {
        p.pan.value = Math.max(-1, Math.min(1, pan || 0));
        g.connect(p);
        p.connect(this.sfxGain);
        if (wet) {
          const w = ctx.createGain();
          w.gain.value = wet;
          p.connect(w);
          w.connect(this.reverbIn);
        }
      } else {
        g.connect(this.sfxGain);
        if (wet) {
          const w = ctx.createGain();
          w.gain.value = wet;
          g.connect(w);
          w.connect(this.reverbIn);
        }
      }
      return g;
    }

    _tone(out, o) {
      const ctx = this.ctx;
      const t = ctx.currentTime + (o.delay || 0);
      const dur = o.dur || 0.15;
      const attack = Math.min(o.attack == null ? 0.004 : o.attack, dur * 0.8);
      const vol = o.vol == null ? 0.1 : o.vol;
      const osc = ctx.createOscillator();
      osc.type = o.type || 'sine';
      const f0 = Math.max(1, o.f0 || 440);
      osc.frequency.setValueAtTime(f0, t);
      if (o.f1 != null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t + dur);
      }
      if (o.detune) osc.detune.value = o.detune;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.max(0.001, attack));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let tail = osc;
      if (o.filter) {
        const flt = ctx.createBiquadFilter();
        flt.type = o.filter;
        flt.frequency.setValueAtTime(o.fc0 || 1200, t);
        if (o.fc1) flt.frequency.exponentialRampToValueAtTime(Math.max(20, o.fc1), t + dur);
        flt.Q.value = o.q || 0.8;
        osc.connect(flt);
        tail = flt;
      }
      tail.connect(g);
      g.connect(out);
      if (o.vibrato) {
        const lfo = ctx.createOscillator();
        const lg = ctx.createGain();
        lfo.frequency.value = o.vibrato.rate || 6;
        lg.gain.value = o.vibrato.depth || 20;
        lfo.connect(lg);
        lg.connect(osc.frequency);
        lfo.start(t);
        lfo.stop(t + dur + 0.03);
      }
      osc.start(t);
      osc.stop(t + dur + 0.04);
    }

    _noise(out, o) {
      const ctx = this.ctx;
      const t = ctx.currentTime + (o.delay || 0);
      const dur = o.dur || 0.2;
      const attack = Math.min(o.attack == null ? 0.003 : o.attack, dur * 0.8);
      const vol = o.vol == null ? 0.1 : o.vol;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const flt = ctx.createBiquadFilter();
      flt.type = o.type || 'lowpass';
      flt.frequency.setValueAtTime(Math.max(20, o.f0 || 1000), t);
      if (o.f1 != null) flt.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + dur);
      flt.Q.value = o.q == null ? 0.7 : o.q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.max(0.001, attack));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(out);
      src.start(t, Math.random() * 0.8);
      src.stop(t + dur + 0.04);
    }

    _canPlay(name) {
      const ms = THROTTLE_MS[name] || 0;
      if (!ms) return true;
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      if (this._lastPlay[name] && now - this._lastPlay[name] < ms) return false;
      this._lastPlay[name] = now;
      return true;
    }

    // ---------------------------------------------------------------- sound recipes
    play(name, opts) {
      if (!this.ctx || this.muted) return;
      if (!this._canPlay(name)) return;
      opts = opts || {};
      const pan = Math.max(-0.85, Math.min(0.85, opts.pan || 0));
      const vol = opts.vol == null ? 1 : opts.vol;
      const g = this._group(pan, vol);
      if(window.G.reef?.active && Object.hasOwn(G.reef.clips,name)){
        if(!samples[name]){
          const raw=Uint8Array.from(atob(G.reef.clips[name]),c=>c.charCodeAt(0));
          const pcm=new Int16Array(raw.buffer,44);
          const sound=this.ctx.createBuffer(2,pcm.length/2,44100);
          for(let j=0;j<2;j++){
            const channel=sound.getChannelData(j);
            for(let k=0;k<channel.length;k++)channel[k]=pcm[k*2+j]/32768;
          }
          samples[name]=sound;
        }
        const src=this.ctx.createBufferSource();src.buffer=samples[name];
        g.gain.value*=({vulcan:.29,laser:.38,ui:.25,select:.3,error:.38,death:.42,deathAir:.42})[name]||.78;
        src.connect(g);src.start();return;
      }
      switch (name) {
        case 'ui':
          this._tone(g, { type: 'square', f0: 720, f1: 940, dur: 0.035, vol: 0.032 });
          this._noise(g, { type: 'highpass', f0: 2400, dur: 0.025, vol: 0.025 });
          break;
        case 'select':
          this._tone(g, { type: 'triangle', f0: 520, f1: 700, dur: 0.07, vol: 0.06 });
          break;
        case 'error':
          this._tone(g, { type: 'square', f0: 150, dur: 0.09, vol: 0.07, filter: 'lowpass', fc0: 500 });
          this._tone(g, { type: 'square', f0: 118, dur: 0.11, vol: 0.07, delay: 0.12, filter: 'lowpass', fc0: 460 });
          break;
        case 'vulcan': {
          const p = 0.94 + Math.random() * 0.12;
          this._noise(g, { type: 'bandpass', f0: 1700 * p, f1: 700, q: 0.8, dur: 0.06, vol: 0.16 });
          this._tone(g, { type: 'square', f0: 260 * p, f1: 82, dur: 0.055, vol: 0.075, filter: 'lowpass', fc0: 900 });
          this._tone(g, { type: 'sine', f0: 150 * p, f1: 46, dur: 0.07, vol: 0.14 });
          break;
        }
        case 'hammerLaunch':
          this._noise(g, { type: 'bandpass', f0: 320, f1: 1900, q: 0.9, dur: 0.42, vol: 0.22, attack: 0.02 });
          this._tone(g, { type: 'sawtooth', f0: 170, f1: 48, dur: 0.4, vol: 0.11, filter: 'lowpass', fc0: 900, fc1: 300 });
          this._tone(g, { type: 'square', f0: 110, dur: 0.06, vol: 0.07 });
          break;
        case 'rocketHit':
        case 'explosion': {
          const big = name === 'explosion' && opts.big;
          const p = 0.9 + Math.random() * 0.2;
          this._noise(g, { type: 'lowpass', f0: 1800 * p, f1: 110, q: 0.6, dur: big ? 0.75 : 0.42, vol: big ? 0.42 : 0.24 });
          this._tone(g, { type: 'sine', f0: 128 * p, f1: big ? 28 : 38, dur: big ? 0.7 : 0.38, vol: big ? 0.38 : 0.22 });
          this._noise(g, { type: 'highpass', f0: 2200, dur: 0.11, vol: 0.08, delay: 0.01 });
          this._noise(g, { type: 'bandpass', f0: 700, f1: 200, q: 0.7, dur: 0.3, vol: 0.12, delay: 0.08 });
          break;
        }
        case 'laser': {
          const p = 0.94 + Math.random() * 0.12;
          this._noise(g, { type: 'bandpass', f0: 2200 * p, f1: 3600, q: 1.1, dur: 0.16, vol: 0.05 });
          this._tone(g, { type: 'sawtooth', f0: 1480 * p, f1: 720, dur: 0.13, vol: 0.026, filter: 'highpass', fc0: 500 });
          this._tone(g, { type: 'sine', f0: 620 * p, f1: 320, dur: 0.12, vol: 0.035 });
          break;
        }
        case 'cryoPulse': {
          const p = 0.94 + Math.random() * 0.12;
          this._tone(g, { type: 'sine', f0: 880 * p, f1: 260, dur: 0.36, vol: 0.11, vibrato: { rate: 22, depth: 38 } });
          this._noise(g, { type: 'highpass', f0: 2600, f1: 5200, dur: 0.3, vol: 0.055, attack: 0.04 });
          this._tone(g, { type: 'triangle', f0: 1760 * p, f1: 1320, dur: 0.22, vol: 0.028, delay: 0.04 });
          break;
        }
        case 'death': {
          const p = 0.85 + Math.random() * 0.3;
          this._noise(g, { type: 'bandpass', f0: 620 * p, f1: 170, q: 0.9, dur: 0.17, vol: 0.12 });
          this._tone(g, { type: 'sawtooth', f0: 175 * p, f1: 52, dur: 0.14, vol: 0.06, filter: 'lowpass', fc0: 700 });
          break;
        }
        case 'deathAir': {
          const p = 0.9 + Math.random() * 0.25;
          this._noise(g, { type: 'bandpass', f0: 1500 * p, f1: 380, q: 1.0, dur: 0.14, vol: 0.09 });
          this._tone(g, { type: 'triangle', f0: 1100 * p, f1: 260, dur: 0.13, vol: 0.045 });
          break;
        }
        case 'freeze':
          this._noise(g, { type: 'highpass', f0: 4800, dur: 0.12, vol: 0.06 });
          this._tone(g, { type: 'triangle', f0: 2400, f1: 3200, dur: 0.08, vol: 0.03 });
          break;
        case 'bossRoar':
          this._tone(g, { type: 'sawtooth', f0: 92, f1: 44, dur: 1.25, vol: 0.22, attack: 0.16, filter: 'lowpass', fc0: 780, fc1: 260, vibrato: { rate: 17, depth: 9 } });
          this._tone(g, { type: 'sawtooth', f0: 63, f1: 37, dur: 1.3, vol: 0.1, attack: 0.2, filter: 'lowpass', fc0: 420 });
          this._noise(g, { type: 'lowpass', f0: 380, f1: 100, dur: 1.2, vol: 0.14, attack: 0.12 });
          break;
        case 'bossDeath': {
          const big = this._group(pan, vol, 0.3);
          this._noise(big, { type: 'lowpass', f0: 2400, f1: 90, dur: 1.1, vol: 0.45 });
          this._tone(big, { type: 'sine', f0: 120, f1: 24, dur: 1.15, vol: 0.42 });
          this._tone(big, { type: 'sawtooth', f0: 84, f1: 39, dur: 0.9, vol: 0.12, attack: 0.06, filter: 'lowpass', fc0: 600 });
          this._noise(big, { type: 'lowpass', f0: 1500, f1: 100, dur: 0.6, vol: 0.3, delay: 0.28 });
          this._tone(big, { type: 'sine', f0: 92, f1: 30, dur: 0.6, vol: 0.28, delay: 0.28 });
          this._noise(big, { type: 'lowpass', f0: 1900, f1: 90, dur: 0.7, vol: 0.34, delay: 0.62 });
          this._tone(big, { type: 'sine', f0: 100, f1: 26, dur: 0.7, vol: 0.32, delay: 0.62 });
          break;
        }
        case 'broodBurst':
          this._noise(g, { type: 'bandpass', f0: 900, f1: 280, q: 0.8, dur: 0.35, vol: 0.16, attack: 0.02 });
          this._tone(g, { type: 'sawtooth', f0: 160, f1: 60, dur: 0.3, vol: 0.09, filter: 'lowpass', fc0: 600 });
          break;
        case 'build': {
          const gg = this._group(pan, vol, 0.16);
          this._tone(gg, { type: 'square', f0: 165, f1: 78, dur: 0.11, vol: 0.12, filter: 'lowpass', fc0: 800 });
          this._noise(gg, { type: 'bandpass', f0: 1300, f1: 600, q: 1.2, dur: 0.08, vol: 0.13 });
          this._noise(gg, { type: 'bandpass', f0: 1700, q: 1.5, dur: 0.035, vol: 0.07, delay: 0.1 });
          this._noise(gg, { type: 'bandpass', f0: 1900, q: 1.5, dur: 0.035, vol: 0.07, delay: 0.17 });
          this._tone(gg, { type: 'triangle', f0: 392, dur: 0.1, vol: 0.08, delay: 0.22 });
          this._tone(gg, { type: 'triangle', f0: 587, dur: 0.16, vol: 0.085, delay: 0.31 });
          break;
        }
        case 'upgrade': {
          const gg = this._group(pan, vol, 0.22);
          for (let i = 0; i < 4; i++) {
            this._noise(gg, { type: 'bandpass', f0: 1500 + i * 220, q: 1.6, dur: 0.04, vol: 0.1, delay: i * 0.065 });
          }
          this._tone(gg, { type: 'sawtooth', f0: 110, f1: 420, dur: 0.35, vol: 0.08, attack: 0.05, filter: 'lowpass', fc0: 1450 });
          const notes = [392, 523.25, 659.25, 783.99];
          notes.forEach((f, i) => {
            this._tone(gg, { type: 'triangle', f0: f, dur: 0.2, vol: 0.1, delay: 0.26 + i * 0.075 });
            this._tone(gg, { type: 'square', f0: f * 2, dur: 0.1, vol: 0.02, delay: 0.26 + i * 0.075 });
          });
          this._noise(gg, { type: 'highpass', f0: 3000, dur: 0.5, vol: 0.05, delay: 0.45, attack: 0.08 });
          break;
        }
        case 'sell':
          this._tone(g, { type: 'square', f0: 180, f1: 90, dur: 0.1, vol: 0.09, filter: 'lowpass', fc0: 700 });
          this._tone(g, { type: 'triangle', f0: 720, f1: 540, dur: 0.1, vol: 0.08, delay: 0.09 });
          this._tone(g, { type: 'triangle', f0: 540, f1: 360, dur: 0.16, vol: 0.08, delay: 0.18 });
          this._noise(g, { type: 'bandpass', f0: 1300, dur: 0.08, vol: 0.08 });
          break;
        case 'waveHorn': {
          const gg = this._group(pan, vol, 0.4);
          this._tone(gg, { type: 'sawtooth', f0: 82.4, dur: 1.5, vol: 0.18, attack: 0.28, filter: 'lowpass', fc0: 560, fc1: 330 });
          this._tone(gg, { type: 'sawtooth', f0: 123.5, dur: 1.4, vol: 0.11, attack: 0.32, filter: 'lowpass', fc0: 680, detune: 8 });
          this._tone(gg, { type: 'sine', f0: 41.2, dur: 1.5, vol: 0.16, attack: 0.2 });
          this._noise(gg, { type: 'lowpass', f0: 500, f1: 180, dur: 1.3, vol: 0.1, attack: 0.3 });
          this._tone(gg, { type: 'sawtooth', f0: 110, dur: 0.55, vol: 0.1, attack: 0.05, delay: 1.18, filter: 'lowpass', fc0: 620 });
          break;
        }
        case 'waveClear': {
          const gg = this._group(pan, vol, 0.32);
          const seq = [392, 493.88, 587.33, 783.99];
          seq.forEach((f, i) => {
            this._tone(gg, { type: 'triangle', f0: f, dur: 0.26, vol: 0.11, delay: i * 0.085, attack: 0.01 });
            this._tone(gg, { type: 'sine', f0: f * 2, dur: 0.2, vol: 0.03, delay: i * 0.085 });
          });
          this._tone(gg, { type: 'triangle', f0: 783.99, dur: 0.75, vol: 0.1, delay: 0.38 });
          this._tone(gg, { type: 'sine', f0: 392, dur: 0.8, vol: 0.1, delay: 0.38 });
          this._noise(gg, { type: 'highpass', f0: 4200, dur: 0.7, vol: 0.045, delay: 0.3, attack: 0.1 });
          break;
        }
        case 'ready':
          this._tone(g, { type: 'triangle', f0: 880, dur: 0.09, vol: 0.07 });
          this._tone(g, { type: 'triangle', f0: 1320, dur: 0.17, vol: 0.075, delay: 0.1 });
          break;
        case 'orbitalCharge': {
          const gg = this._group(pan, vol, 0.34);
          this._tone(gg, { type: 'sawtooth', f0: 62, f1: 1100, dur: 0.95, vol: 0.12, attack: 0.42, filter: 'lowpass', fc0: 240, fc1: 3400 });
          this._noise(gg, { type: 'bandpass', f0: 220, f1: 3200, q: 1.4, dur: 0.95, vol: 0.16, attack: 0.5 });
          this._tone(gg, { type: 'sine', f0: 1200, f1: 2400, dur: 0.9, vol: 0.035, attack: 0.55 });
          break;
        }
        case 'orbitalImpact': {
          const gg = this._group(pan, vol, 0.5);
          this._noise(gg, { type: 'lowpass', f0: 5200, f1: 70, q: 0.5, dur: 1.15, vol: 0.5 });
          this._tone(gg, { type: 'sine', f0: 90, f1: 22, dur: 1.2, vol: 0.46 });
          this._tone(gg, { type: 'sawtooth', f0: 460, f1: 42, dur: 0.5, vol: 0.1, filter: 'lowpass', fc0: 1600, fc1: 300 });
          this._noise(gg, { type: 'highpass', f0: 2000, dur: 0.2, vol: 0.16 });
          this._noise(gg, { type: 'lowpass', f0: 1600, f1: 80, dur: 0.9, vol: 0.3, delay: 0.22 });
          break;
        }
        case 'novaBeacon': {
          const gg = this._group(pan, vol, 0.24);
          [0, 0.18, 0.36].forEach((d, i) => {
            this._tone(gg, { type: 'triangle', f0: 760 + i * 140, dur: 0.14, vol: 0.075, delay: d });
            this._tone(gg, { type: 'sine', f0: 1520 + i * 280, dur: 0.1, vol: 0.035, delay: d });
          });
          this._noise(gg, { type: 'bandpass', f0: 900, q: 2, dur: 0.2, vol: 0.04 });
          break;
        }
        case 'bombDrop': {
          const p = 0.92 + Math.random() * 0.16;
          this._tone(g, { type: 'sine', f0: 1900 * p, f1: 620, dur: 0.42, vol: 0.055, attack: 0.03 });
          this._noise(g, { type: 'bandpass', f0: 2600, f1: 700, q: 1.6, dur: 0.4, vol: 0.035, attack: 0.06 });
          break;
        }
        case 'bombExplode': {
          const p = 0.9 + Math.random() * 0.2;
          this._noise(g, { type: 'lowpass', f0: 2400 * p, f1: 120, q: 0.6, dur: 0.5, vol: 0.3 });
          this._tone(g, { type: 'sine', f0: 115 * p, f1: 33, dur: 0.46, vol: 0.26 });
          this._noise(g, { type: 'highpass', f0: 2400, dur: 0.09, vol: 0.08 });
          break;
        }
        case 'cryoStorm': {
          const gg = this._group(pan, vol, 0.5);
          this._noise(gg, { type: 'highpass', f0: 6000, f1: 1800, dur: 0.85, vol: 0.15, attack: 0.04 });
          this._tone(gg, { type: 'sine', f0: 148, f1: 34, dur: 0.85, vol: 0.27 });
          this._tone(gg, { type: 'sine', f0: 980, f1: 180, dur: 0.6, vol: 0.08, vibrato: { rate: 30, depth: 50 } });
          const chimes = [1318.5, 1567.98, 1975.53, 2637.02, 3135.96];
          chimes.forEach((f, i) => {
            this._tone(gg, { type: 'triangle', f0: f, dur: 0.5, vol: 0.035, delay: 0.05 + i * 0.075 });
          });
          this._noise(gg, { type: 'bandpass', f0: 900, f1: 2400, q: 1.2, dur: 0.45, vol: 0.1, delay: 0.1 });
          break;
        }
        case 'coreHit': {
          const gg = this._group(pan, vol, 0.2);
          this._tone(gg, { type: 'sawtooth', f0: 330, f1: 250, dur: 0.3, vol: 0.12, filter: 'lowpass', fc0: 950 });
          this._tone(gg, { type: 'square', f0: 415, f1: 310, dur: 0.27, vol: 0.055, delay: 0.16, filter: 'lowpass', fc0: 1200 });
          this._noise(gg, { type: 'lowpass', f0: 1300, f1: 140, dur: 0.35, vol: 0.2 });
          this._tone(gg, { type: 'sine', f0: 110, f1: 38, dur: 0.34, vol: 0.2 });
          break;
        }
        case 'victory': {
          const gg = this._group(pan, vol, 0.42);
          const notes = [293.66, 349.23, 440, 587.33, 698.46, 880, 1174.66];
          notes.forEach((f, i) => {
            this._tone(gg, { type: 'triangle', f0: f, dur: 0.55, vol: 0.1, delay: i * 0.12, attack: 0.015 });
            this._tone(gg, { type: 'sawtooth', f0: f / 2, dur: 0.45, vol: 0.04, delay: i * 0.12, filter: 'lowpass', fc0: 900 });
          });
          this._tone(gg, { type: 'triangle', f0: 587.33, dur: 1.6, vol: 0.12, delay: 0.9 });
          this._tone(gg, { type: 'triangle', f0: 880, dur: 1.6, vol: 0.1, delay: 0.9 });
          this._tone(gg, { type: 'sine', f0: 73.42, dur: 1.8, vol: 0.22, delay: 0.9 });
          this._noise(gg, { type: 'highpass', f0: 5000, dur: 1.4, vol: 0.04, delay: 0.8, attack: 0.2 });
          break;
        }
        case 'defeat': {
          const gg = this._group(pan, vol, 0.42);
          [196, 164.81, 130.81, 98].forEach((f, i) => {
            this._tone(gg, { type: 'sawtooth', f0: f, dur: 1.15, vol: 0.11, delay: i * 0.32, attack: 0.08, filter: 'lowpass', fc0: 520, fc1: 260 });
            this._tone(gg, { type: 'sine', f0: f / 2, dur: 1.2, vol: 0.14, delay: i * 0.32, attack: 0.06 });
          });
          this._noise(gg, { type: 'lowpass', f0: 300, f1: 60, dur: 2.1, vol: 0.16, attack: 0.2 });
          break;
        }
        default:
          break;
      }
    }

    // ---------------------------------------------------------------- ambient / combat music
    startMusic() {
      this.musicStarted = true;
      if (!this.ctx) return;
      this._startScheduler();
    }

    stopMusic() {
      this.musicStarted = false;
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }

    _startScheduler() {
      if (this.musicTimer || !this.ctx) return;
      this.nextStepTime = this.ctx.currentTime + 0.12;
      this.stepIndex = 0;
      const self = this;
      this.musicTimer = setInterval(function () {
        self._schedule();
      }, 70);
      this._schedule();
    }

    _schedule() {
      if (!this.ctx || !this.musicStarted) return;
      const now = this.ctx.currentTime;
      if (this.nextStepTime < now - 0.4) this.nextStepTime = now + 0.06;
      while (this.nextStepTime < now + 0.22) {
        this._scheduleStep(this.stepIndex, this.nextStepTime);
        this.nextStepTime += 0.15625; // 16th note @ 96 BPM
        this.stepIndex++;
      }
    }

    _musicTone(time, o) {
      const ctx = this.ctx;
      const dur = o.dur || 0.2;
      const attack = o.attack == null ? 0.01 : o.attack;
      const osc = ctx.createOscillator();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f0, time);
      if (o.f1 != null) osc.frequency.exponentialRampToValueAtTime(o.f1, time + dur);
      if (o.detune) osc.detune.value = o.detune;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol), time + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      let tail = osc;
      if (o.filter) {
        const flt = ctx.createBiquadFilter();
        flt.type = o.filter;
        flt.frequency.setValueAtTime(o.fc0 || 700, time);
        if (o.fc1) flt.frequency.exponentialRampToValueAtTime(o.fc1, time + dur);
        flt.Q.value = o.q || 0.7;
        osc.connect(flt);
        tail = flt;
      }
      tail.connect(g);
      g.connect(this.musicGain);
      if (o.wet) {
        const w = ctx.createGain();
        w.gain.value = o.wet;
        g.connect(w);
        w.connect(this.reverbIn);
      }
      osc.start(time);
      osc.stop(time + dur + 0.05);
    }

    _musicNoise(time, o) {
      const ctx = this.ctx;
      const dur = o.dur || 0.08;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const flt = ctx.createBiquadFilter();
      flt.type = o.type || 'highpass';
      flt.frequency.setValueAtTime(o.f0 || 6000, time);
      flt.Q.value = o.q || 0.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol), time + (o.attack || 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.musicGain);
      if (o.wet) {
        const w = ctx.createGain();
        w.gain.value = o.wet;
        g.connect(w);
        w.connect(this.reverbIn);
      }
      src.start(time, Math.random() * 0.7);
      src.stop(time + dur + 0.04);
    }

    _scheduleStep(step, time) {
      const ctx = this.ctx;
      if (time < ctx.currentTime - 0.5) return;
      const bar = Math.floor(step / 16) % 4;
      const s = step % 16;
      const intensity = this.intensity;
      const roots = [38, 34, 41, 36];
      const pads = [
        [50, 53, 57],
        [46, 50, 53, 58],
        [53, 57, 60],
        [48, 52, 55],
      ];
      const root = roots[bar];
      const pad = pads[bar];

      if (s === 0) {
        // Warm analog pad on every bar.
        for (let i = 0; i < pad.length; i++) {
          const f = midiToHz(pad[i]);
          this._musicTone(time, { type: 'sawtooth', f0: f, dur: 2.55, vol: 0.032, attack: 0.55, filter: 'lowpass', fc0: 620, fc1: 860, detune: -6, wet: 0.35 });
          this._musicTone(time, { type: 'sawtooth', f0: f, dur: 2.55, vol: 0.024, attack: 0.65, filter: 'lowpass', fc0: 540, detune: 7, wet: 0.35 });
        }
        this._musicTone(time, { type: 'sine', f0: midiToHz(root), dur: 2.5, vol: 0.12, attack: 0.08 });
      }

      // Bass pulse.
      if ([0, 3, 6, 8, 11, 14].indexOf(s) !== -1) {
        const oct = (s === 6 || s === 14) ? 12 : 0;
        const f = midiToHz(root + 12 + oct);
        this._musicTone(time, { type: 'sawtooth', f0: f, dur: 0.26, vol: intensity > 0 ? 0.17 : 0.13, attack: 0.01, filter: 'lowpass', fc0: 420, fc1: 260 });
        this._musicTone(time, { type: 'square', f0: f / 2, dur: 0.22, vol: 0.045, attack: 0.01, filter: 'lowpass', fc0: 280 });
      }

      // Arp / pluck — calm and sparse, then driving during a wave.
      const arpStep = intensity > 0 ? 1 : 2;
      if (s % arpStep === 0) {
        const seq = [0, 1, 2, 1, 0, 2, 1, 2, 0, 1, 2, 0, 1, 2, 1, 0];
        const idx = Math.floor(s / arpStep) % seq.length;
        const note = pad[seq[idx] % pad.length] + 12 + (s % 8 === 4 ? 12 : 0);
        this._musicTone(time, { type: 'triangle', f0: midiToHz(note), dur: 0.2, vol: intensity > 0 ? 0.06 : 0.045, attack: 0.005, wet: 0.3 });
        if (intensity > 1 && s % 2 === 0) {
          this._musicTone(time + 0.15625 / 2, { type: 'triangle', f0: midiToHz(note + 12), dur: 0.14, vol: 0.022, attack: 0.004, wet: 0.28 });
        }
      }

      // Drums.
      const kickSteps = intensity > 0 ? [0, 4, 8, 12] : [0, 8];
      if (kickSteps.indexOf(s) !== -1) {
        const vol = intensity > 0 ? 0.28 : 0.2;
        this._musicTone(time, { type: 'sine', f0: 148, f1: 42, dur: 0.2, vol: vol, attack: 0.003 });
        this._musicNoise(time, { type: 'lowpass', f0: 900, dur: 0.035, vol: 0.04 });
      }
      if (intensity > 0 && (s === 4 || s === 12)) {
        this._musicNoise(time, { type: 'bandpass', f0: 1700, q: 0.8, dur: 0.14, vol: 0.085 });
        this._musicTone(time, { type: 'triangle', f0: 185, f1: 110, dur: 0.1, vol: 0.055 });
      }
      if (s % 2 === 1) {
        this._musicNoise(time, { type: 'highpass', f0: 6200, dur: 0.035, vol: 0.03 });
      } else if (intensity > 0 && s % 4 === 2) {
        this._musicNoise(time, { type: 'highpass', f0: 7000, dur: 0.03, vol: 0.018 });
      }
      if (intensity > 1 && (s === 0 || s === 8)) {
        // Boss-wave toms for extra pressure.
        this._musicTone(time + 0.09, { type: 'sine', f0: 110, f1: 62, dur: 0.24, vol: 0.14 });
        this._musicTone(time + 0.15625 * 2, { type: 'sine', f0: 92, f1: 55, dur: 0.22, vol: 0.1 });
      }
    }
  }

  window.AudioEngine = AudioEngine;
})();
