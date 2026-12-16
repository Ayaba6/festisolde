// Musiques de fond générées par l'appli (aucun fichier, aucun droit d'auteur).
// Tout est à 120 BPM : avec des slides de 1,5 / 2 / 2,5 s…, chaque changement de slide tombe sur un temps.
// Music.renderLoop(styleId) → Promise<AudioBuffer> (boucle de 8 s)
export const Music = (function () {
  const BPM = 120;
  const BEAT = 60 / BPM;      // 0,5 s
  const STEP = BEAT / 4;      // double-croche
  const BAR = BEAT * 4;       // 2 s
  const SR = 44100;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // ---------- instruments ----------
  function kit(ctx, out) {
    const noiseBuf = ctx.createBuffer(1, SR, SR);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const env = (g, t, a, peak, dec, sustainEnd) => {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, sustainEnd || t + a + dec);
    };
    const noise = (t, dur, type, freq, q, peak, dec) => {
      const s = ctx.createBufferSource();
      s.buffer = noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain();
      env(g, t, 0.002, peak, dec);
      s.connect(f).connect(g).connect(out);
      s.start(t, Math.random() * 0.5, dur);
    };
    const tone = (t, type, freq, peak, a, dec, filterFreq, detune = 0) => {
      const o = ctx.createOscillator();
      o.type = type; o.frequency.value = freq; o.detune.value = detune;
      const g = ctx.createGain();
      env(g, t, a, peak, dec);
      if (filterFreq) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = filterFreq; f.Q.value = 2;
        o.connect(f).connect(g);
      } else o.connect(g);
      g.connect(out);
      o.start(t); o.stop(t + a + dec + 0.05);
    };

    return {
      kick(t, v = 1) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.setValueAtTime(150, t);
        o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
        env(g, t, 0.003, 0.9 * v, 0.35);
        o.connect(g).connect(out);
        o.start(t); o.stop(t + 0.4);
      },
      snare(t, v = 1) {
        noise(t, 0.2, 'highpass', 1500, 0.7, 0.35 * v, 0.16);
        tone(t, 'triangle', 190, 0.25 * v, 0.002, 0.08);
      },
      clap(t, v = 1) {
        [0, 0.012, 0.024].forEach((dt) => noise(t + dt, 0.15, 'bandpass', 1200, 1.2, 0.45 * v, dt === 0.024 ? 0.14 : 0.02));
      },
      rim(t, v = 1) { tone(t, 'square', 1700, 0.08 * v, 0.001, 0.03, 3000); },
      hat(t, v = 1, open = false) { noise(t, open ? 0.3 : 0.06, 'highpass', 7500, 0.8, 0.14 * v, open ? 0.22 : 0.04); },
      shaker(t, v = 1) { noise(t, 0.08, 'bandpass', 5500, 2, 0.12 * v, 0.05); },
      bass(t, m, len, v = 1, type = 'sawtooth') {
        const o = ctx.createOscillator();
        o.type = type; o.frequency.value = mtof(m);
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.Q.value = 5;
        f.frequency.setValueAtTime(900, t);
        f.frequency.exponentialRampToValueAtTime(220, t + Math.min(len, 0.3));
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.38 * v, t + 0.01);
        g.gain.setValueAtTime(0.38 * v, t + len * 0.8);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(f).connect(g).connect(out);
        o.start(t); o.stop(t + len + 0.05);
      },
      pad(t, notes, len, v = 1, bright = 1400) {
        notes.forEach((m) => [-8, 8].forEach((det) => {
          const o = ctx.createOscillator();
          o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
          const f = ctx.createBiquadFilter();
          f.type = 'lowpass'; f.frequency.value = bright;
          const g = ctx.createGain();
          const pk = (0.05 * v) / notes.length * 2;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(pk, t + Math.min(0.3, len / 3));
          g.gain.setValueAtTime(pk, t + len * 0.75);
          g.gain.exponentialRampToValueAtTime(0.0001, t + len);
          o.connect(f).connect(g).connect(out);
          o.start(t); o.stop(t + len + 0.05);
        }));
      },
      stab(t, notes, v = 1) { notes.forEach((m) => tone(t, 'sawtooth', mtof(m), 0.07 * v, 0.004, 0.18, 2500, 6)); },
      pluck(t, m, v = 1) { tone(t, 'square', mtof(m), 0.07 * v, 0.003, 0.22, 2400); },
      keys(t, notes, len, v = 1) {
        notes.forEach((m) => {
          tone(t, 'sine', mtof(m), 0.09 * v, 0.005, len);
          tone(t, 'triangle', mtof(m) * 2, 0.025 * v, 0.003, len * 0.4);
        });
      },
      marimba(t, m, v = 1) {
        tone(t, 'sine', mtof(m), 0.2 * v, 0.002, 0.35);
        tone(t, 'sine', mtof(m) * 4, 0.05 * v, 0.001, 0.06);
      },
    };
  }

  // ---------- ambiances ----------
  // Patterns sur 16 pas (1 mesure). 'x' = coup, '.' = rien.
  const hit = (pat, s) => pat[s] === 'x';

  const STYLES = {
    energique: {
      name: 'Énergique (house)',
      chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], // Am F C G
      roots: [33, 29, 36, 31],
      bar(k, t, b, c, r) {
        for (let s = 0; s < 16; s++) {
          const ts = t + s * STEP;
          if (s % 4 === 0) k.kick(ts);
          if (s === 4 || s === 12) k.clap(ts, 0.9);
          if (s % 4 === 2) { k.hat(ts, 1, true); k.bass(ts, r + 12, STEP * 1.8, 0.9); }
          else k.hat(ts, 0.4);
          if (hit('..x..x....x..x..', s)) k.stab(ts, c.map((n) => n + 12), 0.8);
        }
        if (b % 2 === 0) k.pad(t, c, BAR * 2, 0.7, 1100);
      },
    },
    pop: {
      name: 'Pop fun',
      chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], // C G Am F
      roots: [36, 31, 33, 29],
      bar(k, t, b, c, r) {
        const arp = [0, 1, 2, 1, 0, 2, 1, 2];
        for (let s = 0; s < 16; s++) {
          const ts = t + s * STEP;
          if (hit('x.....x.x.......', s)) k.kick(ts);
          if (s === 4 || s === 12) k.snare(ts);
          if (s % 2 === 0) k.hat(ts, s % 4 === 0 ? 0.5 : 0.3);
          if (hit('x..x..x...x..x..', s)) k.bass(ts, r + (s === 6 || s === 13 ? 19 : 12), STEP * 2, 0.8, 'square');
          if (s % 2 === 0) k.pluck(ts, c[arp[(s / 2) % 8]] + 12, 0.9);
        }
      },
    },
    chic: {
      name: 'Chic lounge',
      chords: [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]], // Dm7 G7 Cmaj7 Am7
      roots: [38, 31, 36, 33],
      bar(k, t, b, c, r) {
        for (let s = 0; s < 16; s++) {
          const ts = t + s * STEP;
          if (hit('x.........x.....', s)) k.kick(ts, 0.7);
          if (s === 8) k.rim(ts, 1.2);
          if (s % 2 === 0) k.hat(ts, s % 4 === 2 ? 0.35 : 0.18);
        }
        k.bass(t, r, BEAT * 1.5, 0.7, 'triangle');
        k.bass(t + BEAT * 2.5, r + 7, BEAT * 1.2, 0.6, 'triangle');
        k.keys(t, c, BEAT * 1.8, 0.9);
        k.keys(t + BEAT * 2.5, c, BEAT * 1.2, 0.6);
      },
    },
    festif: {
      name: 'Festif (afro-dance)',
      chords: [[55, 59, 62], [50, 54, 57], [52, 55, 59], [48, 52, 55]], // G D Em C
      roots: [31, 26, 28, 36],
      bar(k, t, b, c, r) {
        const mel = [0, 2, 1, 2, 0, 1, 2, 1];
        for (let s = 0; s < 16; s++) {
          const ts = t + s * STEP;
          if (hit('x..x..x...x.....', s)) k.kick(ts);
          if (hit('....x..x....x...', s)) k.rim(ts, 1.3);
          if (s === 12) k.clap(ts, 0.6);
          k.shaker(ts, s % 2 ? 0.5 : 1);
          if (hit('x..x..x.x..x..x.', s)) k.bass(ts, r + 12, STEP * 1.5, 0.75, 'square');
          if (hit('x.xx.x.x.xx.x.x.', s)) k.marimba(ts, c[mel[s % 8]] + 12, 0.8);
        }
      },
    },
  };

  // Calcule une boucle de 4 mesures (8 s) qui se répète sans coupure :
  // on rend 8 s + 1,5 s de résonance, puis on replie la résonance sur le début.
  const cache = {};
  function renderLoop(styleId) {
    const st = STYLES[styleId];
    if (!st) return Promise.resolve(null);
    if (cache[styleId]) return cache[styleId];
    const loopLen = Math.round(4 * BAR * SR);
    const tail = Math.round(1.5 * SR);
    const ctx = new OfflineAudioContext(2, loopLen + tail, SR);
    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    const k = kit(ctx, master);
    for (let b = 0; b < 4; b++) st.bar(k, b * BAR, b, st.chords[b], st.roots[b]);
    cache[styleId] = ctx.startRendering().then((full) => {
      const out = new AudioBuffer({ numberOfChannels: 2, length: loopLen, sampleRate: SR });
      for (let ch = 0; ch < 2; ch++) {
        const src = full.getChannelData(ch);
        const dst = out.getChannelData(ch);
        dst.set(src.subarray(0, loopLen));
        for (let i = 0; i < tail; i++) dst[i] += src[loopLen + i];
        // limiteur doux
        let peak = 0;
        for (let i = 0; i < loopLen; i++) peak = Math.max(peak, Math.abs(dst[i]));
        if (peak > 0.95) { const g = 0.95 / peak; for (let i = 0; i < loopLen; i++) dst[i] *= g; }
      }
      return out;
    }).catch((e) => { delete cache[styleId]; throw e; });
    return cache[styleId];
  }

  return {
    styles: Object.entries(STYLES).map(([id, s]) => ({ id, name: s.name })),
    renderLoop,
  };
})();
