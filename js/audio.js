// Gelişmiş prosedürel Web Audio ses motoru (motor, kar sıyırma, çarpışma efektleri, buz kayması ve tuz serpici)
(function () {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.initialized = false;
      this.engineOsc = null;
      this.engineGain = null;
      this.scrapeGain = null;
      this.scrapeFilter = null;
      this.slideGain = null;
      this.noiseBuffer = null;
      this._lastImpactTime = 0;
    }

    init() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume();
        }
        return;
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();

        // Paylaşılan beyaz gürültü tamponu
        const bufferSize = this.ctx.sampleRate * 2;
        this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const output = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          output[i] = Math.random() * 2 - 1;
        }

        // 1. Dizel motor sesi
        this.engineOsc = this.ctx.createOscillator();
        this.engineOsc.type = 'sawtooth';
        this.engineOsc.frequency.value = 54;

        const engineFilter = this.ctx.createBiquadFilter();
        engineFilter.type = 'lowpass';
        engineFilter.frequency.value = 175;

        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0.0;

        this.engineOsc.connect(engineFilter);
        engineFilter.connect(this.engineGain);
        this.engineGain.connect(this.ctx.destination);
        this.engineOsc.start();

        // 2. Kar sıyırma sesi
        const scrapeNoise = this.ctx.createBufferSource();
        scrapeNoise.buffer = this.noiseBuffer;
        scrapeNoise.loop = true;

        this.scrapeFilter = this.ctx.createBiquadFilter();
        this.scrapeFilter.type = 'bandpass';
        this.scrapeFilter.frequency.value = 650;
        this.scrapeFilter.Q.value = 0.9;

        this.scrapeGain = this.ctx.createGain();
        this.scrapeGain.gain.value = 0;

        scrapeNoise.connect(this.scrapeFilter);
        this.scrapeFilter.connect(this.scrapeGain);
        this.scrapeGain.connect(this.ctx.destination);
        scrapeNoise.start();

        // 3. Buz/Kar kayma (drift) ve tuz serpici hışırtı kanalı
        const slideNoise = this.ctx.createBufferSource();
        slideNoise.buffer = this.noiseBuffer;
        slideNoise.loop = true;

        const slideFilter = this.ctx.createBiquadFilter();
        slideFilter.type = 'highpass';
        slideFilter.frequency.value = 1650;

        this.slideGain = this.ctx.createGain();
        this.slideGain.gain.value = 0;

        slideNoise.connect(slideFilter);
        slideFilter.connect(this.slideGain);
        this.slideGain.connect(this.ctx.destination);
        slideNoise.start();

        this.initialized = true;
      } catch (e) {
        // Sessiz devam
      }
    }

    setEnabled(val) {
      this.enabled = val;
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      if (!val) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.08);
        this.scrapeGain.gain.setTargetAtTime(0, now, 0.08);
        this.slideGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    update(speedRatio, plowingIntensity, slipRatio, saltOn) {
      if (!this.initialized || !this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;

      const targetFreq = 48 + speedRatio * 58;
      const targetEngineVol = 0.032 + speedRatio * 0.036;
      this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
      this.engineGain.gain.setTargetAtTime(targetEngineVol, now, 0.08);

      const scrapeVol = plowingIntensity * (0.04 + speedRatio * 0.09);
      this.scrapeGain.gain.setTargetAtTime(scrapeVol, now, 0.06);
      this.scrapeFilter.frequency.setTargetAtTime(520 + speedRatio * 480, now, 0.08);

      const slideVol = Math.min(0.075, slipRatio * 0.055 + (saltOn ? 0.022 : 0));
      this.slideGain.gain.setTargetAtTime(slideVol, now, 0.07);
    }

    // Nesne çarpışma sesleri: plastic (koni), wood (kasa/bank), metal (varil/posta kutusu), snow (kardan adam!)
    playImpact(material, intensity) {
      if (!this.initialized || !this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      if (now - this._lastImpactTime < 0.06) return;
      this._lastImpactTime = now;

      const vol = Math.min(0.14, 0.035 + intensity * 0.1);

      if (material === 'snow') {
        // Yumuşak kar patlaması (puf!)
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(950, now);
        filt.frequency.exponentialRampToValueAtTime(220, now + 0.24);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(vol * 1.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        src.connect(filt);
        filt.connect(gain);
        gain.connect(this.ctx.destination);
        src.start(now);
        src.stop(now + 0.28);
        return;
      }

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      if (material === 'metal') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(340 + Math.random() * 90, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.24);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      } else if (material === 'plastic') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(280 + Math.random() * 80, now);
        osc.frequency.exponentialRampToValueAtTime(115, now + 0.12);
        gain.gain.setValueAtTime(vol * 0.85, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      } else {
        // wood (tahta kasa / bank)
        osc.type = 'square';
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 320;
        osc.frequency.setValueAtTime(155 + Math.random() * 35, now);
        osc.frequency.exponentialRampToValueAtTime(62, now + 0.15);
        gain.gain.setValueAtTime(vol * 0.9, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(filt);
        filt.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
        return;
      }

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.27);
    }

    playBladeClick(isDown) {
      if (!this.initialized || !this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isDown ? 150 : 210, now);
      osc.frequency.exponentialRampToValueAtTime(isDown ? 85 : 290, now + 0.14);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    }

    playIceMelted() {
      if (!this.initialized || !this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [660, 880].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0.07, now + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.28);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.3);
      });
    }

    playFireworkPop() {
      if (!this.initialized || !this.ctx || !this.enabled || !this.noiseBuffer) return;
      const now = this.ctx.currentTime;

      // Uzaktan yumuşak havai fişek patlama bası
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115 + Math.random() * 35, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);

      // Kıvılcım çıtırtısı
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 2600 + Math.random() * 900;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.032, now + 0.04);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      src.connect(filt);
      filt.connect(nGain);
      nGain.connect(this.ctx.destination);
      src.start(now + 0.03);
      src.stop(now + 0.44);
    }

    playVictory() {
      if (!this.initialized || !this.ctx || !this.enabled) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const now = this.ctx.currentTime;
      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, now + i * 0.12);
        gain.gain.linearRampToValueAtTime(0.09, now + i * 0.12 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.45);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + i * 0.12);
        osc.stop(now + i * 0.12 + 0.48);
      });
    }
  }

  window.SoundEngine = SoundEngine;
})();
