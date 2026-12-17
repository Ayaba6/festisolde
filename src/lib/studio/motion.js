// Modèles « motion design » haut de gamme du Studio pub (réservés à la formule Pro).
// Même contrat que templates.js : draw(ctx, slide, p, env), canvas de 1080 px de large.
// Tout est calculé à partir de p (progression de la slide) et t (temps global) :
// le rendu est identique à chaque lecture, ce qui permet l'enregistrement vidéo.

import { U } from './utils';

// ---------- outils ----------
const S = (p, a, b) => U.seg(p, a, b);
const expo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const P = (sl, e) => U.price(sl.item.newPrice, e.st.currency);
const O = (sl, e) => (Number(sl.item.oldPrice) > Number(sl.item.newPrice) ? U.price(sl.item.oldPrice, e.st.currency) : '');
const shop = (e) => e.st.shop || 'Ma Boutique';
const cta = (e) => e.st.cta || 'Commandez sur FestiSolde';
const pad2 = (n) => String(n).padStart(2, '0');
// Prix qui défile de 0 jusqu'au prix final (k : 0 → 1)
const countPrice = (sl, e, k) => U.price(Math.round(Number(sl.item.newPrice) * k), e.st.currency);
const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

// Découpe un texte en lignes (sans dessiner)
function lines(ctx, text, maxW, max = 2) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const out = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; } else line = test;
  }
  if (line) out.push(line);
  if (out.length > max) {
    out.length = max;
    out[max - 1] = `${out[max - 1].replace(/\s*\S*$/, '')}…`;
  }
  return out;
}

// Texte qui glisse dans un masque (apparition « par le bas », sortie « par le haut »)
function slideMask(ctx, W, y, size, offset, fn) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y - size * 1.08, W, size * 1.38);
  ctx.clip();
  ctx.translate(0, offset);
  fn();
  ctx.restore();
}

// Texte avec interlettrage ; reveal (0 → 1) fait apparaître les lettres une à une.
function tracked(ctx, text, x, y, spacing, align = 'left', reveal = 1, rise = 0) {
  const chars = [...String(text)];
  const ws = chars.map((c) => ctx.measureText(c).width);
  const total = ws.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const base = ctx.globalAlpha;
  const n = chars.length;
  ctx.save();
  ctx.textAlign = 'left';
  chars.forEach((c, k) => {
    const lp = U.clamp((reveal * (n + 3) - k) / 3);
    if (lp > 0) {
      ctx.globalAlpha = base * lp;
      ctx.fillText(c, cx, y + rise * (1 - U.easeOut(lp)));
    }
    cx += ws[k] + spacing;
  });
  ctx.restore();
  return total;
}

// Texte disposé en cercle
function circleText(ctx, text, cx, cy, r, rot) {
  const chars = [...text];
  const step = (Math.PI * 2) / chars.length;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  chars.forEach((c, k) => {
    ctx.save();
    ctx.rotate(k * step);
    ctx.fillText(c, 0, -r);
    ctx.restore();
  });
  ctx.restore();
}

// Prix barré dont le trait se dessine progressivement
function strikeAnim(ctx, text, x, y, size, color, th, prog) {
  ctx.fillText(text, x, y);
  if (prog <= 0) return;
  const w = ctx.measureText(text).width;
  const a = ctx.textAlign;
  const x0 = a === 'center' ? x - w / 2 : a === 'right' ? x - w : x;
  const yy = y - size * 0.3;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = th;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0 - 6, yy);
  ctx.lineTo(x0 - 6 + (w + 12) * prog, yy);
  ctx.stroke();
  ctx.restore();
}

// Panneau en verre dépoli
function glass(ctx, x, y, w, h, r, fill = null) {
  ctx.save();
  U.roundRect(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
  } else {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, 'rgba(255,255,255,0.17)');
    g.addColorStop(1, 'rgba(255,255,255,0.05)');
    ctx.fillStyle = g;
  }
  ctx.fill();
  const s = ctx.createLinearGradient(x, y, x + w, y + h);
  s.addColorStop(0, 'rgba(255,255,255,0.6)');
  s.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  s.addColorStop(1, 'rgba(255,255,255,0.35)');
  ctx.strokeStyle = s;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// Grain de pellicule (texture de bruit créée une seule fois)
let noise = null;
function grain(ctx, W, H, t, alpha) {
  if (typeof document === 'undefined') return;
  if (!noise) {
    noise = document.createElement('canvas');
    noise.width = 256;
    noise.height = 256;
    const c = noise.getContext('2d');
    const d = c.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = U.rand(i + 1) * 255;
      d.data[i] = v; d.data[i + 1] = v; d.data[i + 2] = v; d.data[i + 3] = 255;
    }
    c.putImageData(d, 0, 0);
  }
  const f = Math.floor(t * 24);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'overlay';
  ctx.translate(-U.rand(f + 1) * 256, -U.rand(f + 7) * 256);
  ctx.fillStyle = ctx.createPattern(noise, 'repeat');
  ctx.fillRect(0, 0, W + 256, H + 256);
  ctx.restore();
}

// Fuite de lumière chaude qui traverse l'image
function leak(ctx, W, H, t, alpha = 1) {
  const x = W * (-0.3 + ((t * 0.09) % 1) * 1.6);
  const y = H * 0.18;
  const g = ctx.createRadialGradient(x, y, 0, x, y, W * 0.9);
  g.addColorStop(0, `rgba(255,150,60,${0.34 * alpha})`);
  g.addColorStop(0.5, `rgba(255,80,40,${0.1 * alpha})`);
  g.addColorStop(1, 'rgba(255,80,40,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// Reflet anamorphique horizontal (k : 0 → 1 pendant le passage)
function flare(ctx, W, y, k) {
  if (k <= 0 || k >= 1) return;
  const x = -200 + (W + 400) * U.easeInOut(k);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = Math.sin(k * Math.PI);
  const g = ctx.createLinearGradient(x - W * 0.7, 0, x + W * 0.7, 0);
  g.addColorStop(0, 'rgba(90,160,255,0)');
  g.addColorStop(0.5, 'rgba(170,215,255,0.9)');
  g.addColorStop(1, 'rgba(90,160,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y - 2, W, 4);
  const r = ctx.createRadialGradient(x, y, 0, x, y, 130);
  r.addColorStop(0, 'rgba(225,240,255,0.85)');
  r.addColorStop(1, 'rgba(120,180,255,0)');
  ctx.fillStyle = r;
  ctx.fillRect(x - 130, y - 130, 260, 260);
  ctx.restore();
}

// =====================================================================
// 1. TYPO CINÉTIQUE : typographie géante qui claque, citron vert sur noir
// =====================================================================
const kinetic = {
  id: 'kinetic', name: 'Typo Cinétique', isNew: true,
  draw(ctx, sl, p, e) {
    const { W, H, t } = e;
    const LIME = '#d7ff3a';
    const DARK = '#0b0b0c';
    const outro = sl.type === 'outro';
    ctx.fillStyle = DARK;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let k = 1; k < 4; k++) ctx.fillRect(Math.round((W / 4) * k), 0, 1, H);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    if (sl.type !== 'item') {
      if (outro) {
        const h = H * expo(S(p, 0, 0.35));
        ctx.fillStyle = LIME;
        ctx.fillRect(0, H - h, W, h);
      }
      const ink = outro ? DARK : '#fff';
      const words = outro ? ['ÇA', 'PART', 'VITE !'] : ['LES', 'PROMOS', 'SONT LÀ'];
      const size = Math.min(250, H * 0.13);
      const gap = size * 1.04;
      const y0 = H / 2 - gap + size * 0.36;
      words.forEach((w, k) => {
        const a = outro ? 0.18 : 0.04;
        const pin = expo(S(p, a + k * 0.07, a + 0.26 + k * 0.07));
        const pout = U.easeIn(S(p, 0.8 + k * 0.04, 0.92 + k * 0.03));
        U.fitFont(ctx, w, W - 140, size, 'Anton');
        const y = y0 + k * gap;
        slideMask(ctx, W, y, size, (1 - pin) * size * 1.3 - pout * size * 1.3, () => {
          ctx.fillStyle = k === 1 && !outro ? LIME : ink;
          ctx.fillText(w, 70, y);
        });
      });
      const fade = 1 - U.easeIn(S(p, 0.85, 1));
      const ly = y0 + 2 * gap + size * 0.42;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.fillStyle = ink;
      ctx.fillRect(70, ly, (W - 140) * expo(S(p, 0.3, 0.6)), 4);
      const label = (outro ? cta(e) : shop(e)).toUpperCase();
      U.fitFont(ctx, label, W - 140 - label.length * 8, 36, 'Poppins', '600');
      tracked(ctx, label, 70, ly + 70, 8, 'left', S(p, 0.35, 0.65), 18);
      ctx.restore();
      return;
    }

    const it = sl.item;
    const tall = H > 1500;
    const x = 70;
    const w = W - 140;
    const imgY = tall ? H * 0.12 : H * 0.07;
    const imgH = Math.min(w * 1.1, H * 0.48);
    const ty = imgY + imgH;
    const rest = H - ty - (tall ? H * 0.08 : 50);
    const open = expo(S(p, 0.02, 0.3));
    const close = U.easeIn(S(p, 0.84, 0.98));
    const vis = 1 - close;

    // nom géant en contour qui défile en fond
    ctx.save();
    ctx.font = `${Math.round(H * 0.2)}px Anton`;
    const big = `${it.name.toUpperCase()}  •  `;
    const bw = ctx.measureText(big).width;
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 2;
    for (let bx = -((t * 90) % bw); bx < W; bx += bw) ctx.strokeText(big, bx, H - 20);
    ctx.restore();

    // image révélée depuis la ligne centrale + cadre décalé
    const vh = imgH * open * vis;
    const vy = imgY + (imgH - vh) / 2;
    ctx.save();
    ctx.globalAlpha = open * vis;
    ctx.strokeStyle = LIME;
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 18, vy + 18, w, vh);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, vy, w, vh);
    ctx.clip();
    U.cover(ctx, it.img, x, imgY, w, imgH, 1.25 - 0.2 * expo(S(p, 0, 0.9)));
    if (it.tag) {
      const tag = it.tag.toUpperCase();
      ctx.font = '600 32px Poppins';
      const tw = ctx.measureText(tag).width + 40;
      ctx.fillStyle = LIME;
      ctx.fillRect(x, imgY + imgH - 64, tw, 64);
      ctx.fillStyle = DARK;
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, x + 20, imgY + imgH - 30);
    }
    ctx.restore();

    // compteur 01 / 03
    ctx.save();
    ctx.globalAlpha = S(p, 0.1, 0.25) * vis;
    ctx.fillStyle = '#fff';
    ctx.font = '600 28px Poppins';
    tracked(ctx, `${pad2(sl.num)} / ${pad2(sl.count)}`, x, imgY - 26, 6);
    ctx.restore();

    // pastille tournante
    const pct = U.pct(it);
    const kb = U.backOut(S(p, 0.25, 0.42)) * vis;
    if (pct && kb > 0.01) {
      const r = Math.min(110, H * 0.07);
      ctx.save();
      ctx.translate(x + w - r * 0.85, imgY + r * 0.85);
      ctx.scale(kb, kb);
      ctx.fillStyle = LIME;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = DARK;
      ctx.font = `600 ${Math.round(r * 0.2)}px Poppins`;
      circleText(ctx, 'PROMO • PROMO • PROMO • ', 0, 0, r * 0.78, t * 0.8);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      U.fitFont(ctx, `-${pct}%`, r * 1.15, r * 0.62, 'Anton');
      ctx.fillText(`-${pct}%`, 0, 4);
      ctx.restore();
    }

    // nom, ligne par ligne
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const ns = Math.min(96, rest * 0.17);
    const os = Math.min(44, rest * 0.08);
    const ps = Math.min(150, rest * 0.26);
    const old = O(sl, e);
    ctx.font = `${ns}px Anton`;
    const L = lines(ctx, it.name.toUpperCase(), w, 2);
    // bloc de texte centré dans l'espace restant (légèrement remonté)
    const block = ns * 1.3 + (L.length - 1) * ns * 1.04 + (old ? os * 1.8 : 0) + ps * 1.3;
    let y = ty + ns * 1.3 + Math.max(0, rest - block) * 0.4;
    L.forEach((ln, k) => {
      const pin = expo(S(p, 0.12 + k * 0.05, 0.4 + k * 0.05));
      slideMask(ctx, W, y, ns, (1 - pin) * ns * 1.3 - close * ns * 1.3, () => {
        ctx.fillStyle = '#fff';
        ctx.fillText(ln, x, y);
      });
      y += ns * 1.04;
    });
    y -= ns * 1.04;

    if (old) {
      y += os * 1.8;
      ctx.save();
      ctx.globalAlpha = S(p, 0.25, 0.38) * vis;
      ctx.font = `600 ${os}px Poppins`;
      ctx.fillStyle = '#8b8b8b';
      strikeAnim(ctx, old, x, y, os, '#ff4d4d', 5, expo(S(p, 0.35, 0.55)));
      ctx.restore();
    }

    // prix dans un bloc citron qui se déroule
    y += ps * 1.12;
    ctx.save();
    const fs = U.fitFont(ctx, P(sl, e), w - 40, ps, 'Anton');
    const tw = ctx.measureText(P(sl, e)).width;
    const bwid = (tw + 44) * expo(S(p, 0.3, 0.52)) * vis;
    ctx.fillStyle = LIME;
    ctx.beginPath();
    ctx.rect(x - 4, y - fs * 0.9, bwid, fs * 1.08);
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = DARK;
    ctx.fillText(P(sl, e), x + 18, y);
    ctx.restore();
  },
};

// =====================================================================
// 2. AURORA GLASS : dégradés vivants et carte en verre dépoli
// =====================================================================
const BLOBS = [['#7c3aed', 0.2, 0.22], ['#ec4899', 0.85, 0.35], ['#06b6d4', 0.25, 0.8], ['#f97316', 0.8, 0.78]];

const aurora = {
  id: 'aurora', name: 'Aurora Glass', isNew: true,
  draw(ctx, sl, p, e) {
    const { W, H, t } = e;
    ctx.fillStyle = '#08061c';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    BLOBS.forEach(([c, bx, by], k) => {
      const x = W * (bx + 0.2 * Math.sin(t * 0.45 + k * 1.7));
      const y = H * (by + 0.12 * Math.cos(t * 0.38 + k * 2.3));
      const r = Math.max(W, H) * 0.55;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(c, 0.5));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    });
    ctx.restore();
    // bulles de lumière qui montent
    for (let k = 0; k < 26; k++) {
      const r1 = U.rand(k + 3), r2 = U.rand(k + 77), r3 = U.rand(k + 151);
      const y = H + 60 - ((r2 * (H + 120) + t * (30 + r3 * 50)) % (H + 120));
      const x = r1 * W + Math.sin(t * 0.8 + k) * 24;
      ctx.fillStyle = `rgba(255,255,255,${0.05 + r3 * 0.1})`;
      ctx.beginPath();
      ctx.arc(x, y, 5 + r2 * 20, 0, Math.PI * 2);
      ctx.fill();
    }

    const ci = expo(S(p, 0, 0.32));
    const co = U.easeIn(S(p, 0.85, 1));
    const grad = (x0, x1) => {
      const g = ctx.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, '#f9a8d4');
      g.addColorStop(0.5, '#fb923c');
      g.addColorStop(1, '#fde047');
      return g;
    };
    ctx.textBaseline = 'alphabetic';

    if (sl.type !== 'item') {
      const intro = sl.type === 'intro';
      const cy = H * 0.46;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      const lead = intro ? 'La sélection' : 'Ne ratez pas';
      U.fitFont(ctx, lead, W - 200, 96, '"Playfair Display"', 'italic 600');
      ctx.globalAlpha = (1 - co) * S(p, 0.05, 0.25);
      ctx.fillText(lead, W / 2, cy - 170 + (1 - expo(S(p, 0.05, 0.3))) * 40);
      ctx.globalAlpha = 1 - co;
      const big = intro ? 'PROMO' : 'LES PROMOS';
      const s = U.fitFont(ctx, big, W - 140 - 12 * big.length, 240, 'Poppins', '800');
      ctx.fillStyle = grad(70, W - 70);
      tracked(ctx, big, W / 2, cy + s * 0.35, 12, 'center', S(p, 0.12, 0.45), 60);
      // pilule de verre (boutique ou appel à l'action)
      const label = intro ? shop(e) : cta(e);
      U.fitFont(ctx, label, W - 260, 40, 'Poppins', '600');
      const lw = ctx.measureText(label).width + 90;
      const pulse = intro ? 1 : 1 + 0.03 * Math.sin(t * 5);
      ctx.translate(W / 2, cy + s * 0.35 + 150);
      ctx.scale(pulse, pulse);
      ctx.globalAlpha = (1 - co) * expo(S(p, 0.3, 0.55));
      glass(ctx, -lw / 2, -50, lw, 100, 50, intro ? null : grad(-lw / 2, lw / 2));
      ctx.fillStyle = intro ? '#fff' : '#1a0b2e';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 4);
      ctx.restore();
      return;
    }

    const it = sl.item;
    const tall = H > 1500;
    const cx0 = 70;
    const cw = W - 140;
    const cTop = tall ? H * 0.09 : 50;
    const ch = H - cTop - (tall ? H * 0.09 : 50);
    const pad = 30;
    const ix = cx0 + pad;
    const iw = cw - pad * 2;
    const iy = cTop + pad;
    const ih = Math.min(iw * 1.25, ch - pad - 370);

    ctx.save();
    ctx.globalAlpha = ci * (1 - co);
    const mid = cTop + ch / 2;
    ctx.translate(W / 2, mid + (1 - ci) * 140 - co * 80 + Math.sin(t * 1.6) * 8);
    const sc = 0.94 + 0.06 * ci;
    ctx.scale(sc, sc);
    ctx.translate(-W / 2, -mid);
    glass(ctx, cx0, cTop, cw, ch, 48);
    U.coverRounded(ctx, it.img, ix, iy, iw, ih, 34, 1.15 - 0.1 * p);

    // reflet qui balaie la carte
    const sp = S(p, 0.3, 0.7);
    if (sp > 0 && sp < 1) {
      ctx.save();
      U.roundRect(ctx, cx0, cTop, cw, ch, 48);
      ctx.clip();
      ctx.translate(cx0 - 300 + (cw + 600) * U.easeInOut(sp), mid);
      ctx.rotate(0.35);
      const g = ctx.createLinearGradient(-120, 0, 120, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.28)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-120, -ch, 240, ch * 2);
      ctx.restore();
    }

    const pct = U.pct(it);
    if (pct) {
      const k = U.backOut(S(p, 0.25, 0.42));
      if (k > 0.01) {
        ctx.save();
        ctx.font = '800 46px Poppins';
        const txt = `-${pct}%`;
        const w2 = ctx.measureText(txt).width + 56;
        ctx.translate(ix + iw - w2 / 2 - 20, iy + 60);
        ctx.scale(k, k);
        ctx.fillStyle = grad(-w2 / 2, w2 / 2);
        U.roundRect(ctx, -w2 / 2, -40, w2, 80, 40);
        ctx.fill();
        ctx.fillStyle = '#1a0b2e';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, 0, 3);
        ctx.restore();
      }
    }
    if (it.tag) {
      ctx.save();
      ctx.globalAlpha *= S(p, 0.3, 0.45);
      ctx.font = '600 30px Poppins';
      const tw = ctx.measureText(it.tag).width + 48;
      glass(ctx, ix + 20, iy + 26, tw, 64, 32, 'rgba(8,6,28,0.45)');
      ctx.fillStyle = '#fff';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.tag, ix + 44, iy + 60);
      ctx.restore();
    }

    const tx = ix + 6;
    const ty = iy + ih;
    const rest = cTop + ch - ty - pad;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const ns = Math.min(62, rest * 0.16);
    ctx.font = `800 ${ns}px Poppins`;
    const L = lines(ctx, it.name, iw - 12, 2);
    let y = ty + ns * 1.55;
    L.forEach((ln, k) => {
      const a = expo(S(p, 0.15 + k * 0.05, 0.4 + k * 0.05));
      ctx.save();
      ctx.globalAlpha *= a;
      ctx.fillStyle = '#fff';
      ctx.fillText(ln, tx, y + (1 - a) * 30);
      ctx.restore();
      y += ns * 1.15;
    });
    y -= ns * 1.15;
    const old = O(sl, e);
    if (old) {
      const os = Math.min(40, rest * 0.1);
      y += os * 1.7;
      ctx.save();
      ctx.globalAlpha *= S(p, 0.25, 0.4);
      ctx.font = `600 ${os}px Poppins`;
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      strikeAnim(ctx, old, tx, y, os, '#f472b6', 4, expo(S(p, 0.35, 0.55)));
      ctx.restore();
    }
    const ps = Math.min(124, rest * 0.3);
    y += ps * 1.1;
    ctx.save();
    ctx.globalAlpha *= S(p, 0.25, 0.4);
    U.fitFont(ctx, P(sl, e), iw - 12, ps, 'Poppins', '800');
    ctx.fillStyle = grad(tx, tx + ctx.measureText(P(sl, e)).width);
    ctx.fillText(countPrice(sl, e, expo(S(p, 0.28, 0.6))), tx, y);
    ctx.restore();
    ctx.restore();
  },
};

// =====================================================================
// 3. GRILLE SUISSE : graphisme éditorial, grille, volets et rouge vif
// =====================================================================
const swiss = {
  id: 'swiss', name: 'Grille Suisse', isNew: true,
  draw(ctx, sl, p, e) {
    const { W, H, t } = e;
    const INK = '#121212';
    const RED = '#ff3b1f';
    const BG = '#f1eee8';
    const tall = H > 1500;
    const m = 70;
    const colW = (W - 2 * m) / 4;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    const grow = sl.type === 'intro' ? expo(S(p, 0, 0.4)) : 1;
    ctx.fillStyle = 'rgba(18,18,18,0.12)';
    for (let k = 0; k <= 4; k++) ctx.fillRect(Math.round(m + colW * k), 0, 1.5, H * U.clamp(grow * 1.4 - k * 0.1));

    const top = tall ? 110 : 60;
    const close = U.easeIn(S(p, 0.84, 0.98));
    const vis = 1 - close;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // étiquettes du haut
    ctx.save();
    ctx.globalAlpha = S(p, 0.05, 0.2) * vis;
    ctx.fillStyle = INK;
    ctx.font = '600 24px Poppins';
    const item = sl.type === 'item';
    tracked(ctx, (item && sl.item.tag ? sl.item.tag : 'FestiSolde').toUpperCase(), m, top, 5);
    tracked(ctx, item ? `${pad2(sl.num)} / ${pad2(sl.count)}` : 'ÉDITION PROMO', W - m, top, 5, 'right');
    ctx.restore();

    if (sl.type === 'intro') {
      const size = Math.min(300, H * 0.15);
      ['GRANDES', 'SOLDES'].forEach((w, k) => {
        const y = top + 60 + size * 0.95 + k * size;
        U.fitFont(ctx, w, W - 2 * m, size, 'Anton');
        const pin = expo(S(p, 0.1 + k * 0.08, 0.38 + k * 0.08));
        slideMask(ctx, W, y, size, (1 - pin) * size * 1.3 - close * size * 1.3, () => {
          ctx.fillStyle = k ? RED : INK;
          ctx.fillText(w, m, y);
        });
      });
      const by = H * 0.58;
      const bw = (W - m) * expo(S(p, 0.3, 0.6)) * vis;
      ctx.save();
      ctx.beginPath();
      ctx.rect(m, by, bw, H - by - (tall ? H * 0.1 : 60));
      ctx.fillStyle = RED;
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = '#fff';
      const name = shop(e).toUpperCase();
      U.fitFont(ctx, name, W - 2 * m - 60, 96, '"Archivo Black"');
      ctx.fillText(name, m + 40, by + 140);
      ctx.font = '600 26px Poppins';
      tracked(ctx, 'LA SÉLECTION DU MOMENT', m + 40, by + 200, 6);
      ctx.restore();
      return;
    }

    if (sl.type === 'outro') {
      ctx.fillStyle = RED;
      ctx.fillRect(0, 0, W * expo(S(p, 0, 0.35)), H);
      // taille choisie pour que le mot le plus long tienne sur une ligne
      const longest = cta(e).toUpperCase().split(/\s+/).reduce((a, w) => (w.length > a.length ? w : a), '');
      const size = U.fitFont(ctx, longest, W - 2 * m, Math.min(150, H * 0.08), '"Archivo Black"');
      const L = lines(ctx, cta(e).toUpperCase(), W - 2 * m, 3);
      let y = H * 0.4;
      L.forEach((ln, k) => {
        const pin = expo(S(p, 0.25 + k * 0.06, 0.5 + k * 0.06));
        slideMask(ctx, W, y, size, (1 - pin) * size * 1.3 - close * size * 1.3, () => {
          ctx.fillStyle = '#fff';
          ctx.fillText(ln, m, y);
        });
        y += size * 1.1;
      });
      ctx.save();
      ctx.globalAlpha = S(p, 0.45, 0.6) * vis;
      ctx.fillStyle = INK;
      ctx.font = '600 30px Poppins';
      tracked(ctx, shop(e).toUpperCase(), m, y + 40, 6);
      ctx.restore();
      return;
    }

    const it = sl.item;
    const ix = m + colW;
    const iw = W - m - ix;
    const iy = top + 40;
    const ih = Math.min(iw * 1.4, H * 0.52);

    // image révélée par 5 volets verticaux
    ctx.save();
    ctx.beginPath();
    const N = 5;
    const sw = iw / N;
    for (let k = 0; k < N; k++) {
      const a = expo(S(p, 0.03 + k * 0.035, 0.3 + k * 0.035));
      const b = U.easeIn(S(p, 0.8 + k * 0.025, 0.9 + k * 0.02));
      const y0 = iy + ih * b;
      const y1 = iy + ih * a;
      if (y1 > y0) ctx.rect(ix + k * sw - 0.5, y0, sw + 1, y1 - y0);
    }
    ctx.clip();
    U.cover(ctx, it.img, ix, iy, iw, ih, 1.15 - 0.12 * expo(S(p, 0, 0.9)));
    ctx.restore();

    // numéro géant dans la première colonne
    const num = pad2(sl.num);
    const nsz = U.fitFont(ctx, num, colW - 20, 230, 'Anton');
    const ny = iy + nsz * 0.78;
    slideMask(ctx, W, ny, nsz, (1 - expo(S(p, 0.1, 0.35))) * nsz * 1.3 - close * nsz * 1.3, () => {
      ctx.fillStyle = RED;
      ctx.fillText(num, m, ny);
    });

    // pastille tournante
    const pct = U.pct(it);
    const kb = U.backOut(S(p, 0.28, 0.45)) * vis;
    if (pct && kb > 0.01) {
      const r = Math.min(colW * 0.46, 110);
      ctx.save();
      ctx.translate(m + colW / 2, iy + ih * 0.62);
      ctx.rotate((1 - kb) * -1.2);
      ctx.scale(kb, kb);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = BG;
      ctx.font = `600 ${Math.round(r * 0.19)}px Poppins`;
      circleText(ctx, 'SOLDES • SOLDES • SOLDES • ', 0, 0, r * 0.8, t * 0.7);
      ctx.fillStyle = RED;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      U.fitFont(ctx, `-${pct}%`, r * 1.2, r * 0.6, 'Anton');
      ctx.fillText(`-${pct}%`, 0, 4);
      ctx.restore();
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const ty = iy + ih;
    const rest = H - ty - (tall ? H * 0.08 : 50);
    const ns = Math.min(78, rest * 0.16);
    ctx.font = `${ns}px "Archivo Black"`;
    const L = lines(ctx, it.name.toUpperCase(), W - 2 * m, 2);
    let y = ty + ns * 1.45;
    L.forEach((ln, k) => {
      const pin = expo(S(p, 0.14 + k * 0.05, 0.42 + k * 0.05));
      slideMask(ctx, W, y, ns, (1 - pin) * ns * 1.3 - close * ns * 1.3, () => {
        ctx.fillStyle = INK;
        ctx.fillText(ln, m, y);
      });
      y += ns * 1.08;
    });
    y -= ns * 1.08;
    const old = O(sl, e);
    if (old) {
      const os = Math.min(38, rest * 0.08);
      y += os * 1.7;
      ctx.save();
      ctx.globalAlpha = 0.55 * S(p, 0.25, 0.4) * vis;
      ctx.font = `600 ${os}px Poppins`;
      ctx.fillStyle = INK;
      strikeAnim(ctx, old, m, y, os, RED, 4, expo(S(p, 0.35, 0.55)));
      ctx.restore();
    }
    const ps = Math.min(130, rest * 0.25);
    y += ps * 1.15;
    ctx.save();
    const fs = U.fitFont(ctx, P(sl, e), W - 2 * m - 60, ps, 'Anton');
    const bw = (ctx.measureText(P(sl, e)).width + 60) * expo(S(p, 0.3, 0.5)) * vis;
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.rect(m, y - fs * 0.92, bw, fs * 1.12);
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = '#fff';
    ctx.fillText(P(sl, e), m + 30, y);
    ctx.restore();
  },
};

// =====================================================================
// 4. ORBITE : produit en orbite, anneaux, planètes et ouverture circulaire
// =====================================================================
const orbit = {
  id: 'orbit', name: 'Orbite', isNew: true,
  draw(ctx, sl, p, e) {
    const { W, H, t } = e;
    const GOLD = '#ffc857';
    const CORAL = '#ff5e5b';
    const tall = H > 1500;
    const item = sl.type === 'item';
    const cx = W / 2;
    const cy = item ? H * (tall ? 0.34 : 0.33) : H * 0.45;

    const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.85);
    bg.addColorStop(0, '#1d0a36');
    bg.addColorStop(1, '#05010b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    for (let k = 0; k < 70; k++) {
      const a = 0.15 + 0.6 * Math.abs(Math.sin(t * 1.5 + k * 1.3)) * U.rand(k + 9);
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.fillRect(U.rand(k + 1) * W, U.rand(k + 31) * H, 2.5, 2.5);
    }

    // ouverture et fermeture en cercle
    const open = expo(S(p, 0, 0.4));
    const close = U.easeIn(S(p, 0.84, 1));
    const R = Math.hypot(W, H) * open * (1 - close);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0.1, R), 0, Math.PI * 2);
    ctx.clip();
    const inner = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.8);
    inner.addColorStop(0, '#3a1670');
    inner.addColorStop(1, '#0c041d');
    ctx.fillStyle = inner;
    ctx.fillRect(0, 0, W, H);

    const planets = (rad) => {
      for (let k = 0; k < 3; k++) {
        const a = t * (0.7 + k * 0.15) + k * 2.1;
        ctx.save();
        ctx.fillStyle = k === 1 ? CORAL : GOLD;
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 24;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, 9 - k * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    if (!item) {
      const intro = sl.type === 'intro';
      for (let k = 0; k < 3; k++) {
        const g = expo(S(p, 0.05 + k * 0.08, 0.5 + k * 0.08));
        ctx.strokeStyle = `rgba(255,200,87,${0.5 - k * 0.12})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(0.1, (180 + k * 110) * g), 0, Math.PI * 2);
        ctx.stroke();
      }
      planets(290);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = GOLD;
      ctx.font = '600 28px Poppins';
      tracked(ctx, intro ? 'LES OFFRES DU MOMENT' : 'À TRÈS VITE', cx, cy - 70, 10, 'center', S(p, 0.15, 0.4));
      const title = intro ? shop(e) : cta(e);
      ctx.fillStyle = '#fff';
      const s = U.fitFont(ctx, title, W - 220, intro ? 110 : 76, 'Poppins', '800');
      tracked(ctx, title, cx, cy + s * 0.35, 2, 'center', S(p, 0.22, 0.55), 30);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      U.fitFont(ctx, intro ? 'Des prix qui décollent… vers le bas' : shop(e), W - 260, 44, '"Playfair Display"', 'italic 600');
      ctx.globalAlpha = S(p, 0.4, 0.6);
      ctx.fillText(intro ? 'Des prix qui décollent… vers le bas' : shop(e), cx, cy + s * 0.35 + 90);
      ctx.restore();
    } else {
      const it = sl.item;
      const r = Math.min(W * 0.31, H * (tall ? 0.18 : 0.21));
      // anneaux
      ctx.save();
      ctx.strokeStyle = 'rgba(255,200,87,0.4)';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 14]);
      ctx.lineDashOffset = -t * 40;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(cx, cy, r + 92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      // texte en orbite
      ctx.save();
      ctx.fillStyle = GOLD;
      ctx.font = '600 24px Poppins';
      const unit = 'OFFRE SPÉCIALE • ';
      const rep = Math.max(1, Math.round((2 * Math.PI * (r + 62)) / (ctx.measureText(unit).width * 1.35)));
      ctx.globalAlpha = S(p, 0.15, 0.35);
      circleText(ctx, unit.repeat(rep), cx, cy, r + 62, -t * 0.25);
      ctx.restore();
      planets(r + 92);
      // image ronde + anneau doré qui se trace
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      U.cover(ctx, it.img, cx - r, cy - r, 2 * r, 2 * r, 1.18 - 0.12 * p);
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, r + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * expo(S(p, 0.1, 0.5)));
      ctx.stroke();
      ctx.restore();

      const pct = U.pct(it);
      const kb = U.elastic(S(p, 0.3, 0.6));
      if (pct && kb > 0.01) {
        const br = Math.min(95, r * 0.32);
        ctx.save();
        ctx.translate(cx + r * 0.74, cy - r * 0.74);
        ctx.scale(kb, kb);
        ctx.fillStyle = CORAL;
        ctx.beginPath();
        ctx.arc(0, 0, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        U.fitFont(ctx, `-${pct}%`, br * 1.5, br * 0.7, 'Anton');
        ctx.fillText(`-${pct}%`, 0, 4);
        ctx.restore();
      }
      if (it.tag) {
        ctx.save();
        ctx.globalAlpha = S(p, 0.3, 0.45);
        ctx.font = '600 30px Poppins';
        const tw = ctx.measureText(it.tag).width + 50;
        ctx.fillStyle = CORAL;
        U.roundRect(ctx, cx - tw / 2, cy + r - 26, tw, 60, 30);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(it.tag, cx, cy + r + 6);
        ctx.restore();
      }

      // textes
      const ty = cy + r + 110;
      const rest = H - ty - (tall ? H * 0.08 : 50);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const ns = Math.min(58, rest * 0.17);
      ctx.font = `600 ${ns}px Poppins`;
      const L = lines(ctx, it.name, W - 160, 2);
      let y = ty + ns;
      L.forEach((ln, k) => {
        const a = expo(S(p, 0.2 + k * 0.05, 0.45 + k * 0.05));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = '#fff';
        ctx.fillText(ln, cx, y + (1 - a) * 30);
        ctx.restore();
        y += ns * 1.2;
      });
      y -= ns * 1.2;
      const old = O(sl, e);
      if (old) {
        const os = Math.min(38, rest * 0.1);
        y += os * 1.6;
        ctx.save();
        ctx.globalAlpha = S(p, 0.28, 0.42);
        ctx.font = `400 ${os}px Poppins`;
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        strikeAnim(ctx, old, cx, y, os, CORAL, 4, expo(S(p, 0.38, 0.55)));
        ctx.restore();
      }
      const ps = Math.min(150, rest * 0.32);
      y += ps * 1.05;
      ctx.save();
      ctx.globalAlpha = S(p, 0.25, 0.4);
      U.fitFont(ctx, P(sl, e), W - 160, ps, 'Anton');
      ctx.fillStyle = GOLD;
      ctx.shadowColor = 'rgba(255,200,87,0.6)';
      ctx.shadowBlur = 30;
      ctx.fillText(countPrice(sl, e, expo(S(p, 0.3, 0.62))), cx, y);
      ctx.restore();
      ctx.restore();
    }

    // bord lumineux pendant l'ouverture / la fermeture
    if (open < 0.999 || close > 0.001) {
      ctx.save();
      ctx.strokeStyle = CORAL;
      ctx.lineWidth = 6;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0.1, R), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  },
};

// =====================================================================
// 5. CINÉMA : plein écran, bandes noires, lumière chaude et grain
// =====================================================================
const cinema = {
  id: 'cinema', name: 'Cinéma', isNew: true,
  draw(ctx, sl, p, e) {
    const { W, H, t } = e;
    const GOLD = '#e9c46a';
    const tall = H > 1500;
    const bar = H * (tall ? 0.07 : 0.055);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    const fadeIn = U.easeInOut(S(p, 0, 0.18));
    const fadeOut = 1 - U.easeIn(S(p, 0.86, 1));
    ctx.textBaseline = 'alphabetic';

    if (sl.type === 'item') {
      const it = sl.item;
      const dir = sl.num % 2 ? 1 : -1;
      ctx.save();
      ctx.globalAlpha = fadeIn * fadeOut;
      U.cover(ctx, it.img, 0, 0, W, H, 1.2 - 0.12 * p, 0.5 + 0.1 * dir * (p - 0.5), 0.45);
      ctx.restore();
      const g = ctx.createLinearGradient(0, H * 0.35, 0, H);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.6)');
      g.addColorStop(1, 'rgba(0,0,0,0.95)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      leak(ctx, W, H, t, fadeIn * fadeOut);

      const x = 80;
      const baseY = H - bar - (tall ? 150 : 70);
      const ps = Math.min(76, H * 0.045);
      ctx.save();
      ctx.globalAlpha = fadeOut;
      ctx.textAlign = 'left';
      // prix
      ctx.font = `600 ${ps}px Poppins`;
      ctx.fillStyle = '#fff';
      const pw = tracked(ctx, P(sl, e), x, baseY, 4, 'left', S(p, 0.32, 0.55), 20);
      let px = x + pw + 30;
      const old = O(sl, e);
      if (old) {
        ctx.save();
        ctx.globalAlpha = fadeOut * S(p, 0.42, 0.55);
        ctx.font = `400 ${ps * 0.55}px Poppins`;
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        strikeAnim(ctx, old, px, baseY, ps * 0.55, GOLD, 3, expo(S(p, 0.45, 0.62)));
        px += ctx.measureText(old).width + 30;
        ctx.restore();
      }
      const pct = U.pct(it);
      if (pct && px < W - 200) {
        ctx.save();
        ctx.globalAlpha = fadeOut * S(p, 0.5, 0.62);
        ctx.font = `600 ${ps * 0.48}px Poppins`;
        const txt = `−${pct} %`;
        const bw = ctx.measureText(txt).width + 36;
        const bh = ps * 0.8;
        const by = baseY - ps * 0.62;
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 2;
        ctx.strokeRect(px, by, bw, bh);
        ctx.fillStyle = GOLD;
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, px + 18, by + bh / 2 + 2);
        ctx.restore();
      }
      // filet doré
      const lineY = baseY - ps - 26;
      ctx.fillStyle = GOLD;
      ctx.fillRect(x, lineY, 160 * expo(S(p, 0.25, 0.45)), 3);
      // nom en italique, lettre par lettre
      const ns = Math.min(100, H * 0.055);
      ctx.font = `italic 600 ${ns}px "Playfair Display"`;
      const L = lines(ctx, it.name, W - 160, 2);
      let ny = lineY - 40 - (L.length - 1) * ns * 1.08;
      const labelY = ny - ns * 1.05;
      ctx.fillStyle = '#fff';
      L.forEach((ln, k) => {
        tracked(ctx, ln, x, ny, 1, 'left', S(p, 0.12 + k * 0.08, 0.42 + k * 0.08), 16);
        ny += ns * 1.08;
      });
      ctx.fillStyle = GOLD;
      ctx.font = '600 26px Poppins';
      tracked(ctx, (it.tag || `N° ${pad2(sl.num)}`).toUpperCase(), x, labelY, 10, 'left', S(p, 0.08, 0.3));
      ctx.restore();
      flare(ctx, W, lineY - 60, S(p, 0.15, 0.5));
    } else {
      const intro = sl.type === 'intro';
      leak(ctx, W, H, t, fadeIn * fadeOut);
      const cy = H / 2;
      ctx.save();
      ctx.globalAlpha = fadeOut;
      ctx.fillStyle = GOLD;
      ctx.font = '600 28px Poppins';
      tracked(ctx, intro ? 'FESTISOLDE PRÉSENTE' : 'DISPONIBLE MAINTENANT', W / 2, cy - 130, 12, 'center', S(p, 0.05, 0.3));
      const title = intro ? shop(e) : cta(e);
      ctx.fillStyle = '#fff';
      const s = U.fitFont(ctx, title, W - 220, intro ? 140 : 90, '"Playfair Display"', intro ? '800' : 'italic 600');
      tracked(ctx, title, W / 2, cy + s * 0.3, 2, 'center', S(p, 0.15, 0.5), 24);
      ctx.fillStyle = GOLD;
      const lw = 240 * expo(S(p, 0.35, 0.6));
      ctx.fillRect(W / 2 - lw / 2, cy + s * 0.3 + 50, lw, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      const sub = intro ? 'Les meilleures offres, en un clin d’œil' : shop(e);
      U.fitFont(ctx, sub, W - 260, 30, 'Poppins', '400');
      tracked(ctx, sub, W / 2, cy + s * 0.3 + 110, 3, 'center', S(p, 0.4, 0.65));
      ctx.restore();
      flare(ctx, W, cy - 10, S(p, 0.2, 0.6));
    }

    grain(ctx, W, H, t, 0.07);
    const bk = sl.type === 'intro' ? expo(S(p, 0, 0.3)) : 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, bar * bk);
    ctx.fillRect(0, H - bar * bk, W, bar * bk);
  },
};

export const MOTION_TEMPLATES = [kinetic, aurora, swiss, orbit, cinema];
