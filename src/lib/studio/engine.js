// Moteur du Studio pub : rendu des slides, filigrane, musique et enregistrement vidéo.
// Indépendant de React : la page Studio l'utilise via des refs.
import { U } from './utils';
import { TEMPLATES } from './templates';
import { Music } from './music';

export { U, TEMPLATES, Music };

export const W = 1080;
export const FORMATS = {
  story: { h: 1920, label: 'Story / Reel 9:16' },
  portrait: { h: 1350, label: 'Portrait 4:5' },
  square: { h: 1080, label: 'Carré 1:1' },
};
export const MAX_ITEMS = 10;
export const tplById = (id) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];

// ---------- polices (chargées seulement quand le Studio est ouvert) ----------
const FONT_URL =
  'https://fonts.googleapis.com/css2?family=Anton&family=Archivo+Black&family=Bangers&family=Bebas+Neue&family=Pacifico&family=Playfair+Display:ital,wght@0,600;0,800;1,600&family=Poppins:wght@400;600;800&display=swap';
const FONT_SPECS = [
  '40px Anton', '40px "Archivo Black"', '40px Bangers', '40px "Bebas Neue"', '40px Pacifico',
  '600 40px "Playfair Display"', '800 40px "Playfair Display"', 'italic 600 40px "Playfair Display"',
  '400 40px Poppins', '600 40px Poppins', '800 40px Poppins',
];
let fontsPromise = null;
export function loadFonts() {
  if (fontsPromise) return fontsPromise;
  // La feuille de style doit être chargée avant document.fonts.load,
  // sinon les polices sont inconnues et la promesse se résout tout de suite sans rien charger.
  const cssLoaded = new Promise((resolve) => {
    let link = document.getElementById('studio-fonts');
    if (link?.sheet) return resolve();
    if (!link) {
      link = document.createElement('link');
      link.id = 'studio-fonts';
      link.rel = 'stylesheet';
      link.href = FONT_URL;
      document.head.appendChild(link);
    }
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
  });
  fontsPromise = Promise.race([
    cssLoaded.then(() => Promise.all(FONT_SPECS.map((f) => document.fonts.load(f).catch(() => {})))),
    new Promise((r) => setTimeout(r, 8000)),
  ]);
  return fontsPromise;
}

// ---------- images ----------
// crossOrigin obligatoire : sinon le canvas devient « sale » et la vidéo ne peut pas être enregistrée.
const imageCache = new Map();
export function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (imageCache.has(src)) return imageCache.get(src);
  const p = new Promise((res) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.decoding = 'async';
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
  imageCache.set(src, p);
  return p;
}

// ---------- slides ----------
// items : [{ id, name, oldPrice, newPrice, tag, img }]
export function buildSlides(items, settings) {
  const s = [];
  if (settings.intro) s.push({ type: 'intro' });
  items.forEach((it, k) => s.push({ type: 'item', item: it, num: k + 1, count: items.length }));
  s.push({ type: 'outro' });
  return s;
}

// Filigrane de la version gratuite
export function drawWatermark(c, H) {
  c.save();
  c.font = '600 34px Poppins';
  const txt = 'Créé avec FestiSolde Studio';
  const w = c.measureText(txt).width + 110;
  const h = 72;
  const x = (W - w) / 2;
  const y = H - h - Math.round(H * 0.035);
  c.globalAlpha = 0.85;
  c.fillStyle = 'rgba(20,10,30,.72)';
  U.roundRect(c, x, y, w, h, h / 2);
  c.fill();
  c.globalAlpha = 1;
  const g = c.createLinearGradient(x, 0, x + 60, 0);
  g.addColorStop(0, '#ea580c');
  g.addColorStop(1, '#fb923c');
  c.fillStyle = g;
  c.beginPath(); c.arc(x + 44, y + h / 2, 18, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#fff';
  c.beginPath(); c.moveTo(x + 39, y + h / 2 - 9); c.lineTo(x + 52, y + h / 2); c.lineTo(x + 39, y + h / 2 + 9); c.closePath(); c.fill();
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.fillText(txt, x + 76, y + h / 2 + 2);
  c.restore();
}

// Version d'essai d'un modèle Pro : texte en diagonale sur toute l'image
export function drawTrialWatermark(c, H) {
  c.save();
  c.translate(W / 2, H / 2);
  c.rotate(-0.45);
  c.font = '800 54px Poppins';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = 3;
  c.strokeStyle = 'rgba(0,0,0,.28)';
  c.fillStyle = 'rgba(255,255,255,.4)';
  const txt = 'VERSION D’ESSAI · FESTISOLDE STUDIO';
  for (let k = -5; k <= 5; k++) {
    c.strokeText(txt, 0, k * 240);
    c.fillText(txt, 0, k * 240);
  }
  c.restore();
}

// watermark : false, true (filigrane discret) ou 'trial' (version d'essai d'un modèle Pro)
export function drawAt(ctx, tpl, slides, t, H, settings, watermark = false) {
  const dur = settings.dur;
  const n = slides.length;
  const idx = Math.min(n - 1, Math.floor(t / dur));
  const p = U.clamp((t - idx * dur) / dur);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.globalAlpha = 1;
  ctx.shadowColor = 'transparent';
  try {
    tpl.draw(ctx, slides[idx], p, { W, H, t, st: settings });
  } catch (err) {
    console.error(err);
  }
  ctx.restore();
  if (watermark === 'trial') drawTrialWatermark(ctx, H);
  if (watermark) drawWatermark(ctx, H);
}

// ---------- audio ----------
let audioCtx = null;
export function audioContext() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

// Musique : id d'ambiance, 'none', ou 'custom' (AudioBuffer fourni)
export function getTrack(music, customBuffer) {
  if (!music || music === 'none') return Promise.resolve(null);
  if (music === 'custom') return Promise.resolve(customBuffer || null);
  return Music.renderLoop(music).catch((e) => { console.error(e); return null; });
}

// Joue la piste en boucle de `offset` à `total` secondes, avec fondus. Retourne une fonction stop().
export function playTrack(buf, offset, total, volume, dests) {
  const c = audioContext();
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const g = c.createGain();
  const now = c.currentTime + 0.02;
  const remain = Math.max(0.05, total - offset);
  g.gain.setValueAtTime(volume, now);
  if (offset < 0.05) { g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(volume, now + 0.15); }
  g.gain.setValueAtTime(volume, now + Math.max(0.2, remain - 1.2));
  g.gain.linearRampToValueAtTime(0, now + remain);
  src.connect(g);
  dests.forEach((d) => g.connect(d));
  src.start(now, offset % buf.duration);
  src.stop(now + remain);
  return () => { try { src.stop(); } catch { /* déjà arrêtée */ } g.disconnect(); };
}

// ---------- enregistrement ----------
export function pickMime(withAudio) {
  const list = [
    ...(withAudio ? [
      'video/mp4;codecs=avc1.640028,mp4a.40.2',
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
    ] : []),
    'video/mp4;codecs=avc1.640028',
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  return list.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
}

export const canRecord = () => !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);

// Enregistre en temps réel : draw(t) est appelé à chaque image.
export async function recordVideo({ canvas, total, draw, track, volume = 0.8, monitor = false, onProgress }) {
  const mime = pickMime(!!track);
  if (!mime) throw new Error('unsupported');
  draw(0);
  const stream = canvas.captureStream(30);
  let dest = null;
  if (track) {
    dest = audioContext().createMediaStreamDestination();
    dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
  }
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise((r) => { rec.onstop = r; });
  rec.start(250);
  const stopAudio = track ? playTrack(track, 0, total, volume, monitor ? [dest, audioContext().destination] : [dest]) : null;
  const start = performance.now();

  await new Promise((resolve) => {
    const step = () => {
      const t = (performance.now() - start) / 1000;
      if (t >= total) { draw(total - 0.001); resolve(); return; }
      draw(t);
      onProgress?.(t / total);
      requestAnimationFrame(step);
    };
    step();
  });
  await new Promise((r) => setTimeout(r, 150));
  rec.stop();
  await stopped;
  stopAudio?.();
  stream.getTracks().forEach((tr) => tr.stop());

  const type = mime.split(';')[0];
  return { blob: new Blob(chunks, { type }), ext: type === 'video/mp4' ? 'mp4' : 'webm', type };
}
