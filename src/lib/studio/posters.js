// Affiches (images fixes) du Studio pub : modèles, mise en page et export PNG / impression A4.
// Toutes les mesures sont en « unités » sur une largeur de 1080 ; l'export multiplie par `scale`.
import { U } from './utils';

export const PW = 1080;
export const POSTER_FORMATS = {
  story: { h: 1920, label: 'Statut / Story 9:16' },
  portrait: { h: 1350, label: 'Publication 4:5' },
  square: { h: 1080, label: 'Carré 1:1' },
  a4: { h: 1527, label: 'A4 à imprimer', scale: 2.3 },
};

// ---------------------------------------------------------------------
// Aides de dessin
// ---------------------------------------------------------------------
const pctOf = (it) => (Number(it.oldPrice) > Number(it.newPrice) && Number(it.newPrice) >= 0
  ? Math.round((1 - Number(it.newPrice) / Number(it.oldPrice)) * 100) : 0);
const money = (n, d) => U.price(n, d.currency);

function setFont(c, size, family, weight = '') { c.font = `${weight} ${size}px ${family}`; }

// Découpe un titre en lignes et réduit la taille jusqu'à ce que tout tienne
function fitLines(c, text, maxW, size, family, weight = '', maxLines = 2) {
  let s = size;
  for (;;) {
    setFont(c, s, family, weight);
    const lines = [];
    let line = '';
    for (const w of String(text).split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${w}` : w;
      if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    if ((lines.length <= maxLines && lines.every((l) => c.measureText(l).width <= maxW)) || s <= 18) return { lines, size: s };
    s -= 3;
  }
}

// Titre centré sur plusieurs lignes ; renvoie la position du bas
function bigTitle(c, text, cx, top, maxW, size, family, weight, color, maxLines = 2, lh = 0.98) {
  const { lines, size: s } = fitLines(c, text, maxW, size, family, weight, maxLines);
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  lines.forEach((l, i) => c.fillText(l, cx, top + s * 0.82 + i * s * lh));
  return top + s * 0.82 + (lines.length - 1) * s * lh + s * 0.18;
}

// Texte sur une ligne, réduit si trop large
function line(c, text, x, y, maxW, size, family, weight, color, align = 'center') {
  if (!text) return;
  U.fitFont(c, String(text), maxW, size, family, weight);
  c.fillStyle = color;
  c.textAlign = align;
  c.fillText(String(text), x, y);
}

// Ancien prix barré
function struck(c, text, x, y, size, color, align = 'center', family = 'Poppins', weight = '600') {
  setFont(c, size, family, weight);
  c.fillStyle = color;
  c.textAlign = align;
  c.fillText(text, x, y);
  const w = c.measureText(text).width;
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  c.strokeStyle = color;
  c.lineWidth = Math.max(2, size * 0.09);
  c.beginPath();
  c.moveTo(x0 - 4, y - size * 0.32);
  c.lineTo(x0 + w + 4, y - size * 0.32);
  c.stroke();
}

function pill(c, text, cx, cy, size, bg, fg, family = 'Poppins', weight = '700', padX = 0.9) {
  if (!text) return 0;
  setFont(c, size, family, weight);
  const w = Math.min(PW - 80, c.measureText(text).width + size * padX * 2);
  const h = size * 1.9;
  c.fillStyle = bg;
  U.roundRect(c, cx - w / 2, cy - h / 2, w, h, h / 2);
  c.fill();
  line(c, text, cx, cy + size * 0.36, w - size * padX * 2, size, family, weight, fg);
  return h;
}

// Petit badge de réduction en étoile
function burstBadge(c, cx, cy, r, text, bg, fg, family = 'Anton') {
  c.fillStyle = bg;
  U.burst(c, cx, cy, r, r * 0.82, 18, 0.1);
  c.fill();
  line(c, text, cx, cy + r * 0.2, r * 1.45, r * 0.62, family, '', fg);
}

function roundedImage(c, img, x, y, w, h, r) {
  c.save();
  U.roundRect(c, x, y, w, h, r);
  c.clip();
  U.cover(c, img, x, y, w, h);
  c.restore();
}

// Conditions (texte libre du vendeur), 2 lignes max
function terms(c, d, cx, y, maxW, size, color) {
  if (!d.terms) return 0;
  setFont(c, size, 'Poppins', '400');
  c.fillStyle = color;
  c.textAlign = 'center';
  return U.wrap(c, d.terms, cx, y, maxW, size * 1.3, 2);
}

// Bandeau du bas : nom de la boutique + contact
function footer(c, d, H, h, bg, fg, accent, family = '"Archivo Black"') {
  if (bg) { c.fillStyle = bg; c.fillRect(0, H - h, PW, h); }
  const cy = H - h / 2 + h * 0.11;
  if (d.contact) {
    line(c, d.shop.toUpperCase(), 54, cy, PW * 0.44, h * 0.3, family, '', fg, 'left');
    line(c, d.contact, PW - 54, cy, PW * 0.48, h * 0.27, 'Poppins', '700', accent, 'right');
  } else {
    line(c, d.shop.toUpperCase(), PW / 2, cy, PW - 108, h * 0.32, family, '', fg);
  }
}

// Répartition des produits en grille (choisit le nombre de colonnes le plus lisible)
function gridCells(n, x, y, w, h, gap) {
  if (!n) return [];
  let best = null;
  for (let cols = 1; cols <= Math.min(3, n); cols++) {
    const rows = Math.ceil(n / cols);
    const cw = (w - gap * (cols - 1)) / cols;
    const ch = (h - gap * (rows - 1)) / rows;
    const score = Math.min(cw, ch * 0.85);
    if (!best || score > best.score) best = { cols, rows, cw, ch, score };
  }
  const { cols, rows, cw } = best;
  const ch = Math.min(best.ch, cw * 1.55);
  const totalH = rows * ch + (rows - 1) * gap;
  const y0 = y + (h - totalH) / 2;
  const cells = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols);
    const inRow = r === rows - 1 ? n - r * cols : cols;
    const rowW = inRow * cw + (inRow - 1) * gap;
    const cIdx = i - r * cols;
    cells.push({ x: x + (w - rowW) / 2 + cIdx * (cw + gap), y: y0 + r * (ch + gap), w: cw, h: ch });
  }
  return cells;
}

// Carte produit commune aux catalogues ; `o` porte les couleurs du modèle
function productCard(c, it, cell, d, o) {
  const { x, y, w, h } = cell;
  const r = Math.min(28, w * 0.07);
  if (o.shadow) { c.save(); c.shadowColor = 'rgba(0,0,0,.18)'; c.shadowBlur = 24; c.shadowOffsetY = 8; }
  c.fillStyle = o.card;
  U.roundRect(c, x, y, w, h, r);
  c.fill();
  if (o.shadow) c.restore();

  const fs = Math.min(w * 0.1, h * 0.075, 64);
  const textH = fs * (it.oldPrice > it.newPrice ? 3.7 : 2.9);
  const pad = Math.min(14, w * 0.04);
  const ph = h - textH - pad;
  roundedImage(c, it.img, x + pad, y + pad, w - pad * 2, ph, r * 0.7);

  const pct = pctOf(it);
  if (pct > 0) burstBadge(c, x + pad + fs * 1.5, y + pad + fs * 1.5, fs * 1.45, `-${pct}%`, o.badge, o.badgeText);

  const cx = x + w / 2;
  let ty = y + pad + ph + fs * 1.15;
  line(c, it.name, cx, ty, w - pad * 3, fs * 0.82, 'Poppins', '600', o.name);
  ty += fs * 1.35;
  line(c, money(it.newPrice, d), cx, ty + fs * 0.1, w - pad * 3, fs * 1.25, o.priceFont || 'Anton', '', o.price);
  if (it.oldPrice > it.newPrice) struck(c, money(it.oldPrice, d), cx, ty + fs * 1.15, fs * 0.66, o.old);
}

// ---------------------------------------------------------------------
// Modèles
// kind : single (1 produit), grid (2 à 6 produits), announce (texte seul)
// free : utilisable sans abonnement Pro
// ---------------------------------------------------------------------
const single = (d) => d.items[0] || { name: 'Votre produit', oldPrice: 20000, newPrice: 12000, img: null };

export const POSTERS = [
  {
    id: 'vedette',
    name: 'Vedette rouge',
    kind: 'single',
    free: true,
    defaults: { title: 'PROMO DU JOUR', subtitle: 'Prix cassé, quantité limitée' },
    draw(c, d, H) {
      const g = c.createRadialGradient(PW / 2, H * 0.4, 50, PW / 2, H * 0.45, H * 0.8);
      g.addColorStop(0, '#ef4444'); g.addColorStop(0.55, '#b91c1c'); g.addColorStop(1, '#5f0f0f');
      c.fillStyle = g; c.fillRect(0, 0, PW, H);
      // rayons
      c.save(); c.globalAlpha = 0.07; c.fillStyle = '#fff';
      for (let i = 0; i < 24; i += 2) {
        const a0 = (i / 24) * Math.PI * 2, a1 = ((i + 1) / 24) * Math.PI * 2;
        c.beginPath(); c.moveTo(PW / 2, H * 0.45);
        c.arc(PW / 2, H * 0.45, H * 1.2, a0, a1); c.closePath(); c.fill();
      }
      c.restore();

      const it = single(d);
      const footH = Math.max(100, H * 0.07);
      let y = bigTitle(c, d.title, PW / 2, H * 0.035, PW - 120, Math.min(150, H * 0.085), 'Anton', '', '#fff', 2);
      if (d.subtitle) { y += H * 0.012; line(c, d.subtitle, PW / 2, y + 40, PW - 140, Math.min(44, H * 0.026), 'Poppins', '700', '#fde68a'); y += 52; }
      if (d.dates) { y += 18; y += pill(c, d.dates, PW / 2, y + 30, Math.min(30, H * 0.018), '#fde047', '#7f1d1d'); }

      const priceH = Math.min(250, H * 0.16);
      const termsH = d.terms ? 80 : 10;
      const avail = H - footH - priceH - termsH - y - 40;
      const side = Math.max(200, Math.min(PW - 160, avail));
      const px = (PW - side) / 2, py = y + 24;
      c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 40; c.shadowOffsetY = 14;
      c.fillStyle = '#fff'; U.roundRect(c, px - 14, py - 14, side + 28, side + 28, 40); c.fill(); c.restore();
      roundedImage(c, it.img, px, py, side, side, 30);
      const pct = pctOf(it);
      if (pct > 0) burstBadge(c, px + side - 10, py + 20, Math.min(120, side * 0.2), `-${pct}%`, '#fde047', '#b91c1c');

      let ty = py + side + 14 + priceH * 0.3;
      line(c, it.name.toUpperCase(), PW / 2, ty, PW - 140, Math.min(54, priceH * 0.22), '"Archivo Black"', '', '#fff');
      ty += priceH * 0.5;
      const ps = Math.min(120, priceH * 0.46);
      if (it.oldPrice > it.newPrice) {
        struck(c, money(it.oldPrice, d), PW / 2 - 30, ty, ps * 0.42, 'rgba(255,255,255,.75)', 'right');
        line(c, money(it.newPrice, d), PW / 2, ty + ps * 0.05, PW / 2 - 70, ps, 'Anton', '', '#fde047', 'left');
      } else {
        line(c, money(it.newPrice, d), PW / 2, ty, PW - 140, ps, 'Anton', '', '#fde047');
      }
      terms(c, d, PW / 2, H - footH - termsH + 30, PW - 160, 24, 'rgba(255,255,255,.85)');
      footer(c, d, H, footH, '#450a0a', '#fff', '#fde047');
    },
  },
  {
    id: 'elegance',
    name: 'Élégance',
    kind: 'single',
    defaults: { title: 'Offre exclusive', subtitle: 'Une pièce choisie pour vous' },
    draw(c, d, H) {
      c.fillStyle = '#f7f1e8'; c.fillRect(0, 0, PW, H);
      c.strokeStyle = '#b08d57'; c.lineWidth = 3; c.strokeRect(34, 34, PW - 68, H - 68);
      c.lineWidth = 1; c.strokeRect(46, 46, PW - 92, H - 92);

      const it = single(d);
      if ('letterSpacing' in c) c.letterSpacing = '8px';
      line(c, d.shop.toUpperCase(), PW / 2, 118, PW - 200, 24, 'Poppins', '600', '#8a6d45');
      if ('letterSpacing' in c) c.letterSpacing = '0px';
      let y = bigTitle(c, d.title, PW / 2, 150, PW - 200, Math.min(96, H * 0.06), '"Playfair Display"', 'italic 600', '#2b2118', 2, 1.1);
      if (d.subtitle) { line(c, d.subtitle, PW / 2, y + 44, PW - 220, Math.min(32, H * 0.02), 'Poppins', '400', '#6b5a45'); y += 50; }

      const bottomH = Math.min(330, H * 0.24) + (d.terms ? 60 : 0) + (d.dates ? 50 : 0);
      const avail = H - y - bottomH - 90;
      const aw = Math.max(220, Math.min(PW * 0.62, avail * 0.8));
      const ah = Math.min(avail, aw * 1.25);
      const ax = (PW - aw) / 2, ay = y + 50;
      const arch = (x, yy, w, h) => {
        c.beginPath(); c.moveTo(x, yy + h); c.lineTo(x, yy + w / 2);
        c.arc(x + w / 2, yy + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w, yy + h); c.closePath();
      };
      c.strokeStyle = '#b08d57'; c.lineWidth = 2; arch(ax - 16, ay - 16, aw + 32, ah + 32); c.stroke();
      c.save(); arch(ax, ay, aw, ah); c.clip(); U.cover(c, it.img, ax, ay, aw, ah); c.restore();
      const pct = pctOf(it);
      if (pct > 0) {
        const r = Math.min(80, aw * 0.15);
        c.fillStyle = '#2b2118'; c.beginPath(); c.arc(ax + aw, ay + aw * 0.3, r, 0, Math.PI * 2); c.fill();
        line(c, `-${pct}%`, ax + aw, ay + aw * 0.3 + r * 0.2, r * 1.6, r * 0.62, '"Playfair Display"', '800', '#e9d5a7');
      }

      let ty = ay + ah + 32 + Math.min(70, H * 0.045);
      line(c, it.name, PW / 2, ty, PW - 220, Math.min(60, H * 0.036), '"Playfair Display"', '800', '#2b2118');
      ty += Math.min(100, H * 0.065);
      line(c, money(it.newPrice, d), PW / 2, ty, PW - 220, Math.min(84, H * 0.05), '"Playfair Display"', '800', '#8a6d45');
      if (it.oldPrice > it.newPrice) { ty += Math.min(50, H * 0.032); struck(c, `au lieu de ${money(it.oldPrice, d)}`, PW / 2, ty, Math.min(28, H * 0.018), '#9a8b78', 'center', 'Poppins', '400'); }
      if (d.dates) { ty += 56; line(c, d.dates, PW / 2, ty, PW - 220, 28, '"Playfair Display"', 'italic 600', '#2b2118'); }
      if (d.terms) terms(c, d, PW / 2, H - 150, PW - 240, 22, '#6b5a45');
      if (d.contact) line(c, d.contact, PW / 2, H - 80, PW - 200, 28, 'Poppins', '600', '#8a6d45');
    },
  },
  {
    id: 'neon',
    name: 'Néon',
    kind: 'single',
    defaults: { title: 'BON PLAN', subtitle: 'À saisir avant rupture' },
    draw(c, d, H) {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0b0420'); g.addColorStop(1, '#2a0b4d');
      c.fillStyle = g; c.fillRect(0, 0, PW, H);
      // sol quadrillé
      c.save(); c.strokeStyle = 'rgba(255,43,214,.28)'; c.lineWidth = 2;
      const hz = H * 0.72;
      for (let i = -12; i <= 12; i++) { c.beginPath(); c.moveTo(PW / 2 + i * 30, hz); c.lineTo(PW / 2 + i * 260, H); c.stroke(); }
      for (let k = 0; k < 9; k++) { const yy = hz + (H - hz) * Math.pow(k / 8, 1.8); c.beginPath(); c.moveTo(0, yy); c.lineTo(PW, yy); c.stroke(); }
      c.restore();

      const glow = (col, blur, fn) => { c.save(); c.shadowColor = col; c.shadowBlur = blur; fn(); c.restore(); };
      const it = single(d);
      const footH = Math.max(100, H * 0.07);
      let y = 0;
      glow('#ff2bd6', 40, () => { y = bigTitle(c, d.title, PW / 2, H * 0.04, PW - 120, Math.min(190, H * 0.1), '"Bebas Neue"', '', '#fff', 2, 0.9); });
      if (d.subtitle) { glow('#22d3ee', 18, () => line(c, d.subtitle, PW / 2, y + 44, PW - 160, Math.min(40, H * 0.024), 'Poppins', '600', '#a5f3fc')); y += 56; }

      const priceH = Math.min(260, H * 0.17);
      const termsH = (d.terms ? 70 : 0) + (d.dates ? 70 : 0);
      const avail = H - footH - priceH - termsH - y - 60;
      const side = Math.max(200, Math.min(PW - 200, avail));
      const px = (PW - side) / 2, py = y + 36;
      glow('#22d3ee', 50, () => { c.strokeStyle = '#22d3ee'; c.lineWidth = 6; U.roundRect(c, px - 10, py - 10, side + 20, side + 20, 34); c.stroke(); });
      roundedImage(c, it.img, px, py, side, side, 26);
      const pct = pctOf(it);
      if (pct > 0) glow('#ff2bd6', 30, () => pill(c, `-${pct}%`, px + side - 40, py + 10, Math.min(46, side * 0.08), '#ff2bd6', '#fff', '"Bebas Neue"', ''));

      let ty = py + side + 10 + priceH * 0.32;
      line(c, it.name.toUpperCase(), PW / 2, ty, PW - 160, Math.min(56, priceH * 0.22), '"Bebas Neue"', '', '#fff');
      ty += priceH * 0.55;
      glow('#22d3ee', 30, () => line(c, money(it.newPrice, d), PW / 2, ty, PW - 160, Math.min(140, priceH * 0.55), '"Bebas Neue"', '', '#67e8f9'));
      if (it.oldPrice > it.newPrice) struck(c, money(it.oldPrice, d), PW / 2, ty + priceH * 0.28, Math.min(34, priceH * 0.14), '#f0abfc');
      let by = H - footH - termsH + 20;
      if (d.dates) { pill(c, d.dates, PW / 2, by + 20, 26, 'rgba(255,43,214,.25)', '#fff'); by += 70; }
      terms(c, d, PW / 2, by + 10, PW - 160, 22, 'rgba(255,255,255,.75)');
      footer(c, d, H, footH, 'rgba(0,0,0,.45)', '#fff', '#67e8f9', '"Bebas Neue"');
    },
  },
  {
    id: 'prospectus',
    name: 'Prospectus',
    kind: 'grid',
    free: true,
    defaults: { title: 'SUPER PROMOS', subtitle: 'Les prix les plus bas de la ville' },
    draw(c, d, H) {
      c.fillStyle = '#ffd60a'; c.fillRect(0, 0, PW, H);
      const headH = Math.min(330, H * 0.19);
      c.fillStyle = '#e11d2a';
      c.beginPath(); c.moveTo(0, 0); c.lineTo(PW, 0); c.lineTo(PW, headH);
      for (let x = PW; x >= 0; x -= 40) c.lineTo(x - 20, headH + ((x / 40) % 2 ? 0 : 22));
      c.lineTo(0, headH); c.closePath(); c.fill();
      const y = bigTitle(c, d.title, PW / 2, headH * 0.1, PW - 100, headH * 0.5, 'Anton', '', '#fff', 1);
      if (d.subtitle) line(c, d.subtitle, PW / 2, Math.min(headH - 22, y + headH * 0.22), PW - 120, headH * 0.13, 'Poppins', '700', '#ffd60a');

      const footH = Math.max(96, H * 0.065);
      let top = headH + 40;
      if (d.dates) { pill(c, d.dates, PW / 2, top + 16, Math.min(28, H * 0.018), '#111', '#ffd60a'); top += 56; }
      const termsH = d.terms ? 72 : 16;
      const cells = gridCells(d.items.length, 44, top + 10, PW - 88, H - top - footH - termsH - 30, 22);
      d.items.forEach((it, i) => productCard(c, it, cells[i], d, {
        card: '#fff', name: '#111', price: '#e11d2a', old: '#777', badge: '#e11d2a', badgeText: '#fff', shadow: true,
      }));
      terms(c, d, PW / 2, H - footH - termsH + 34, PW - 120, 22, '#3f2d00');
      footer(c, d, H, footH, '#e11d2a', '#fff', '#ffd60a');
    },
  },
  {
    id: 'catalogue',
    name: 'Catalogue chic',
    kind: 'grid',
    defaults: { title: 'Nos prix doux', subtitle: 'Sélection de la semaine' },
    draw(c, d, H) {
      c.fillStyle = '#fafaf9'; c.fillRect(0, 0, PW, H);
      c.fillStyle = '#f97316'; c.fillRect(60, 64, 90, 10);
      const { lines, size } = fitLines(c, d.title, PW - 120, Math.min(104, H * 0.065), 'Poppins', '800', 2);
      c.fillStyle = '#111'; c.textAlign = 'left';
      lines.forEach((l, i) => c.fillText(l, 60, 100 + size * 0.85 + i * size));
      let y = 100 + size * 0.85 + (lines.length - 1) * size;
      if (d.subtitle) { y += 54; line(c, d.subtitle, 60, y, PW - 120, Math.min(34, H * 0.022), 'Poppins', '600', '#f97316', 'left'); }
      if (d.dates) { y += 48; line(c, d.dates, 60, y, PW - 120, 26, 'Poppins', '400', '#57534e', 'left'); }

      const footH = Math.max(96, H * 0.065);
      const termsH = d.terms ? 72 : 16;
      const top = y + 40;
      const cells = gridCells(d.items.length, 50, top, PW - 100, H - top - footH - termsH - 30, 26);
      d.items.forEach((it, i) => productCard(c, it, cells[i], d, {
        card: '#fff', name: '#292524', price: '#ea580c', old: '#a8a29e', badge: '#111', badgeText: '#fff', shadow: true, priceFont: '"Archivo Black"',
      }));
      terms(c, d, PW / 2, H - footH - termsH + 34, PW - 120, 22, '#57534e');
      footer(c, d, H, footH, '#111', '#fff', '#fb923c', 'Poppins');
    },
  },
  {
    id: 'marche',
    name: 'Marché festif',
    kind: 'grid',
    defaults: { title: 'GRANDE FOIRE AUX PRIX', subtitle: 'Venez nombreux !' },
    draw(c, d, H) {
      c.fillStyle = '#14532d'; c.fillRect(0, 0, PW, H);
      const headH = Math.min(340, H * 0.2);
      // motif façon pagne
      const cols = ['#f97316', '#facc15', '#16a34a', '#dc2626'];
      const s = 54;
      for (let yy = 0; yy < headH; yy += s) {
        for (let x = 0; x < PW; x += s) {
          const k = (x / s + yy / s) % 4;
          c.fillStyle = cols[k];
          c.beginPath(); c.moveTo(x, yy + s); c.lineTo(x + s / 2, yy); c.lineTo(x + s, yy + s); c.closePath(); c.fill();
          c.fillStyle = '#14532d'; c.beginPath(); c.arc(x + s / 2, yy + s * 0.62, s * 0.13, 0, Math.PI * 2); c.fill();
        }
      }
      c.fillStyle = 'rgba(20,83,45,.86)';
      U.roundRect(c, 50, headH * 0.14, PW - 100, headH * 0.72, 30); c.fill();
      const y = bigTitle(c, d.title, PW / 2, headH * 0.2, PW - 160, headH * 0.26, '"Archivo Black"', '', '#facc15', 2, 1.05);
      if (d.subtitle) line(c, d.subtitle, PW / 2, Math.min(headH * 0.8, y + 40), PW - 180, headH * 0.1, 'Poppins', '700', '#fff');

      const footH = Math.max(96, H * 0.065);
      let top = headH + 34;
      if (d.dates) { pill(c, d.dates, PW / 2, top + 14, Math.min(28, H * 0.018), '#facc15', '#14532d'); top += 54; }
      const termsH = d.terms ? 72 : 16;
      const cells = gridCells(d.items.length, 44, top + 10, PW - 88, H - top - footH - termsH - 30, 22);
      d.items.forEach((it, i) => productCard(c, it, cells[i], d, {
        card: '#fff7ed', name: '#1c1917', price: '#15803d', old: '#78716c', badge: '#f97316', badgeText: '#fff',
      }));
      terms(c, d, PW / 2, H - footH - termsH + 34, PW - 120, 22, 'rgba(255,255,255,.85)');
      footer(c, d, H, footH, '#f97316', '#fff', '#14532d');
    },
  },
  {
    id: 'soldes',
    name: 'Soldes géantes',
    kind: 'announce',
    defaults: { title: 'SOLDES', subtitle: 'Sur toute la boutique', discount: '-50%' },
    draw(c, d, H) {
      const g = c.createLinearGradient(0, 0, PW, H);
      g.addColorStop(0, '#f97316'); g.addColorStop(1, '#dc2626');
      c.fillStyle = g; c.fillRect(0, 0, PW, H);
      c.save(); c.globalAlpha = 0.09; c.fillStyle = '#fff';
      for (let x = -H; x < PW; x += 90) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 45, 0); c.lineTo(x + 45 + H, H); c.lineTo(x + H, H); c.closePath(); c.fill(); }
      c.restore();

      const footH = Math.max(100, H * 0.07);
      let y = bigTitle(c, d.title, PW / 2, H * 0.05, PW - 100, Math.min(260, H * 0.15), 'Anton', '', '#fff', 2, 0.95);
      const r = Math.min(330, (H - y - footH) * 0.3, PW * 0.32);
      const cy = y + r + Math.min(60, H * 0.03);
      c.save(); c.shadowColor = 'rgba(0,0,0,.25)'; c.shadowBlur = 40;
      c.fillStyle = '#fde047'; U.burst(c, PW / 2, cy, r, r * 0.86, 22, 0); c.fill(); c.restore();
      line(c, d.discount, PW / 2, cy + r * 0.24, r * 1.5, r * 0.7, 'Anton', '', '#dc2626');
      y = cy + r + 30;
      if (d.subtitle) { y = bigTitle(c, d.subtitle, PW / 2, y + 10, PW - 140, Math.min(70, H * 0.042), 'Poppins', '800', '#fff', 2, 1.1); }
      if (d.dates) { y += 30; pill(c, d.dates, PW / 2, y + 30, Math.min(34, H * 0.022), '#fff', '#dc2626'); y += 70; }
      terms(c, d, PW / 2, Math.max(y + 40, H - footH - 70), PW - 160, 24, 'rgba(255,255,255,.9)');
      footer(c, d, H, footH, 'rgba(0,0,0,.3)', '#fff', '#fde047');
    },
  },
  {
    id: 'liquidation',
    name: 'Liquidation',
    kind: 'announce',
    defaults: { title: 'LIQUIDATION TOTALE', subtitle: 'Tout doit disparaître', discount: '-70%' },
    draw(c, d, H) {
      c.fillStyle = '#111'; c.fillRect(0, 0, PW, H);
      const band = Math.min(90, H * 0.055);
      const stripes = (yy) => {
        c.save(); c.beginPath(); c.rect(0, yy, PW, band); c.clip();
        c.fillStyle = '#facc15'; c.fillRect(0, yy, PW, band);
        c.fillStyle = '#111';
        for (let x = -band; x < PW + band; x += band * 1.2) { c.beginPath(); c.moveTo(x, yy + band); c.lineTo(x + band * 0.6, yy + band); c.lineTo(x + band * 1.2, yy); c.lineTo(x + band * 0.6, yy); c.closePath(); c.fill(); }
        c.restore();
      };
      const footH = Math.max(100, H * 0.07);
      stripes(0); stripes(H - footH - band);

      let y = band + H * 0.04;
      y = bigTitle(c, d.title, PW / 2, y, PW - 100, Math.min(200, H * 0.12), 'Anton', '', '#facc15', 3, 0.95);
      const ds = Math.min(380, (H - y - footH - band) * 0.42);
      y += ds * 0.95;
      line(c, d.discount, PW / 2, y, PW - 100, ds, '"Bebas Neue"', '', '#fff');
      if (d.subtitle) { y += 20; y = bigTitle(c, d.subtitle.toUpperCase(), PW / 2, y, PW - 140, Math.min(64, H * 0.04), '"Archivo Black"', '', '#facc15', 2, 1.1); }
      if (d.dates) { y += 26; pill(c, d.dates, PW / 2, y + 26, Math.min(32, H * 0.02), '#facc15', '#111'); y += 60; }
      terms(c, d, PW / 2, Math.max(y + 40, H - footH - band - 60), PW - 160, 24, 'rgba(255,255,255,.8)');
      footer(c, d, H, footH, '#111', '#fff', '#facc15');
    },
  },
];

export const posterById = (id) => POSTERS.find((p) => p.id === id) || POSTERS[0];
export const POSTER_KINDS = { single: 'Produit vedette', grid: 'Catalogue', announce: 'Annonce' };
export const maxItemsFor = (kind) => (kind === 'single' ? 1 : kind === 'grid' ? 6 : 0);

// Bandeau « aperçu » sur les modèles verrouillés
function drawLocked(c, H, text = 'APERÇU · STUDIO PRO', strong = false) {
  c.save();
  c.translate(PW / 2, H / 2);
  c.rotate(-0.5);
  c.font = '700 58px Poppins';
  c.textAlign = 'center';
  c.fillStyle = strong ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.35)';
  c.strokeStyle = strong ? 'rgba(0,0,0,.4)' : 'rgba(0,0,0,.25)';
  c.lineWidth = 2;
  for (let k = -4; k <= 4; k++) {
    c.strokeText(text, 0, k * 230);
    c.fillText(text, 0, k * 230);
  }
  c.restore();
}

// Dessine l'affiche sur un contexte déjà dimensionné à PW × H (multiplié par scale)
// locked : bandeau « aperçu » ; trial : bandeau « version d'essai » (export sans formule Pro)
export function drawPoster(ctx, tpl, data, H, { scale = 1, locked = false, trial = false } = {}) {
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.textBaseline = 'alphabetic';
  const d = {
    ...data,
    title: data.title || tpl.defaults.title,
    subtitle: data.subtitle ?? tpl.defaults.subtitle,
    discount: data.discount || tpl.defaults.discount || '',
    shop: data.shop || 'Ma Boutique',
    items: tpl.kind === 'announce' ? [] : data.items.slice(0, maxItemsFor(tpl.kind)),
  };
  if (tpl.kind === 'grid' && !d.items.length) {
    d.items = [1, 2, 3, 4].map((k) => ({ name: `Produit ${k}`, oldPrice: 10000 * k, newPrice: 7000 * k, img: null }));
  }
  try {
    tpl.draw(ctx, d, H);
  } catch (err) {
    console.error(err);
  }
  if (trial) drawLocked(ctx, H, 'VERSION D’ESSAI · FESTISOLDE', true);
  else if (locked) drawLocked(ctx, H);
  ctx.restore();
}

// Rendu final hors écran ; renvoie un Blob PNG
export function renderPoster(tpl, data, format, { trial = false } = {}) {
  const f = POSTER_FORMATS[format] || POSTER_FORMATS.story;
  const scale = f.scale || 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PW * scale);
  canvas.height = Math.round(f.h * scale);
  drawPoster(canvas.getContext('2d'), tpl, data, f.h, { scale, trial });
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Image impossible à créer.'))), 'image/png'));
}

// Impression A4 via un cadre invisible
export function printPoster(blob) {
  const url = URL.createObjectURL(blob);
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(`<!doctype html><html><head><title>Affiche</title><style>@page{size:A4;margin:0}html,body{margin:0}img{width:100%;height:100vh;object-fit:contain;display:block}</style></head><body><img src="${url}"></body></html>`);
  doc.close();
  const img = doc.querySelector('img');
  const go = () => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60000);
  };
  if (img.complete) go(); else img.onload = go;
}
