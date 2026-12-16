// Petits outils de dessin et d'animation partagés par tous les modèles du Studio.
export const U = {
  clamp: (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  // Progression locale entre a et b (0 → 1)
  seg: (p, a, b) => U.clamp((p - a) / (b - a)),
  easeOut: (t) => 1 - Math.pow(1 - t, 3),
  easeIn: (t) => t * t * t,
  easeInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  backOut: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  elastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1),

  // Entrée / sortie standard d'une slide
  io(p, inEnd = 0.22, outStart = 0.86) {
    return { i: U.easeOut(U.seg(p, 0, inEnd)), o: U.easeIn(U.seg(p, outStart, 1)), raw: p };
  },

  // Pseudo-aléatoire déterministe (même rendu à chaque image)
  rand(seed) { const x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x); },

  roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },

  // Dessine une image en mode "cover" dans un rectangle, avec zoom optionnel
  cover(ctx, img, x, y, w, h, zoom = 1, ox = 0.5, oy = 0.5) {
    if (!img || !img.width) {
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, '#d9d4e4'); g.addColorStop(1, '#b8b0c9');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      // pictogramme "image" dessiné au trait
      const s = Math.min(w, h) * 0.28, cx = x + w / 2, cy = y + h / 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = s * 0.08; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      U.roundRect(ctx, cx - s, cy - s * 0.8, s * 2, s * 1.6, s * 0.2);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx - s * 0.4, cy - s * 0.25, s * 0.18, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s, cy + s * 0.55); ctx.lineTo(cx - s * 0.2, cy); ctx.lineTo(cx + s * 0.3, cy + s * 0.35);
      ctx.lineTo(cx + s * 0.55, cy + s * 0.15); ctx.lineTo(cx + s, cy + s * 0.55); ctx.stroke();
      ctx.restore();
      return;
    }
    const s = Math.max(w / img.width, h / img.height) * zoom;
    const iw = img.width * s, ih = img.height * s;
    ctx.drawImage(img, x + (w - iw) * ox, y + (h - ih) * oy, iw, ih);
  },

  // Image clippée dans un rectangle arrondi
  coverRounded(ctx, img, x, y, w, h, r, zoom = 1) {
    ctx.save();
    U.roundRect(ctx, x, y, w, h, r);
    ctx.clip();
    U.cover(ctx, img, x, y, w, h, zoom);
    ctx.restore();
  },

  // Ajuste la taille de police pour que le texte tienne dans maxW
  fitFont(ctx, text, maxW, size, family, weight = '') {
    let s = size;
    ctx.font = `${weight} ${s}px ${family}`;
    while (ctx.measureText(text).width > maxW && s > 10) {
      s -= 2;
      ctx.font = `${weight} ${s}px ${family}`;
    }
    return s;
  },

  // Texte sur plusieurs lignes, retourne la hauteur utilisée
  wrap(ctx, text, x, y, maxW, lineH, maxLines = 2) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; }
      else line = test;
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      lines.length = maxLines;
      lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…';
    }
    lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
    return lines.length * lineH;
  },

  // Étoile / explosion pour les badges
  burst(ctx, cx, cy, rOut, rIn, points = 16, rot = 0) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 ? rIn : rOut;
      const a = rot + (i * Math.PI) / points;
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
  },

  // Texte barré (prix d'origine)
  strike(ctx, text, x, y, color, thickness) {
    if (!text) return;
    const w = ctx.measureText(text).width;
    const align = ctx.textAlign;
    let x0 = x;
    if (align === 'center') x0 = x - w / 2;
    else if (align === 'right' || align === 'end') x0 = x - w;
    ctx.fillText(text, x, y);
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = thickness; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0 - 4, y); ctx.lineTo(x0 + w + 4, y); ctx.stroke();
    ctx.restore();
  },

  price(n, cur) {
    const v = Number(n) || 0;
    const nf = (d) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v).replace(/ | /g, ' ');
    const dec = Number.isInteger(v) ? 0 : 2;
    switch (cur) {
      case 'EUR': return nf(dec) + ' €';
      case 'USD': return '$' + nf(dec);
      case 'MAD': return nf(dec) + ' DH';
      case 'GNF': return nf(0) + ' GNF';
      default: return nf(0) + ' F';
    }
  },

  pct(item) {
    const o = Number(item.oldPrice), n = Number(item.newPrice);
    if (!o || n >= o) return 0;
    return Math.round((1 - n / o) * 100);
  },

  // Applique l'opacité / transformation commune
  withAlpha(ctx, a, fn) { ctx.save(); ctx.globalAlpha *= U.clamp(a); fn(); ctx.restore(); },
};

