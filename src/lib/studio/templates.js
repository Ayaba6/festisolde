// Bibliothèque de modèles de pub animés.
// Chaque modèle dessine une slide : draw(ctx, slide, p, env)
//   slide : { type: 'intro' | 'item' | 'outro', item, num, count }
//   p     : progression de la slide (0 → 1)
//   env   : { W, H, t (secondes depuis le début), st (réglages) }
// Le canvas fait toujours 1080 px de large ; H vaut 1920, 1350 ou 1080 selon le format.

import { U } from './utils';
import { MOTION_TEMPLATES } from './motion';

export const TEMPLATES = (function () {
  // ---------- helpers communs ----------
  function layout(H) {
    const tall = H > 1500;
    const img = Math.min(860, H * (tall ? 0.46 : 0.44));
    const imgY = tall ? H * 0.15 : H * 0.09;
    const textY = imgY + img;
    const bottom = tall ? H * 0.1 : 70;
    const rest = H - textY - bottom;
    return { tall, img, imgY, textY, rest, bottom };
  }

  function marquee(ctx, W, y, h, text, t, speed, bg, fg, font) {
    ctx.save();
    ctx.fillStyle = bg;
    ctx.fillRect(-200, y, W + 400, h);
    ctx.fillStyle = fg;
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const unit = ctx.measureText(text).width;
    let x = -((t * speed) % unit) - unit - 200;
    while (x < W + 200) { ctx.fillText(text, x, y + h / 2 + 2); x += unit; }
    ctx.restore();
  }

  function outlined(ctx, text, x, y, fill, stroke, lw) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function glowText(ctx, text, x, y, color, blur) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.shadowBlur = blur / 3;
    ctx.fillStyle = '#fff';
    ctx.globalAlpha *= 0.85;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function confetti(ctx, W, H, t, colors, count = 70) {
    ctx.save();
    for (let k = 0; k < count; k++) {
      const r1 = U.rand(k + 1), r2 = U.rand(k + 101), r3 = U.rand(k + 201);
      const speed = 120 + r2 * 220;
      const y = ((r3 * H + t * speed) % (H + 80)) - 40;
      const x = r1 * W + Math.sin(t * 2 + k) * 30;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * (1 + r2 * 3) + k);
      ctx.fillStyle = colors[k % colors.length];
      if (k % 3 === 0) { ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-12, -6, 24, 12);
      ctx.restore();
    }
    ctx.restore();
  }

  function pill(ctx, text, cx, cy, font, bg, fg, padX = 28, h = 70) {
    ctx.save();
    ctx.font = font;
    const w = ctx.measureText(text).width + padX * 2;
    ctx.fillStyle = bg;
    U.roundRect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 2);
    ctx.restore();
    return w;
  }

  const P = (sl, e) => U.price(sl.item.newPrice, e.st.currency);
  // Prix barré seulement s'il y a vraiment une réduction
  const O = (sl, e) => (Number(sl.item.oldPrice) > Number(sl.item.newPrice) ? U.price(sl.item.oldPrice, e.st.currency) : '');
  const shop = (e) => e.st.shop || 'Ma Boutique';
  const cta = (e) => e.st.cta || 'Commandez sur FestiSolde';

  // Comptage animé du pourcentage
  const countPct = (sl, p, a = 0.15, b = 0.45) => Math.round(U.pct(sl.item) * U.easeOut(U.seg(p, a, b)));

  // ============================================================
  const T = [];

  // 1. FLASH SALE --------------------------------------------------
  T.push({
    id: 'flash', name: 'Flash Sale', free: true, // offert sans abonnement (voir studio_free_templates en base)
    draw(ctx, sl, p, e) {
      const { W, H, t } = e;
      const L = layout(H);
      const { i, o } = U.io(p);
      ctx.fillStyle = '#e8132b';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = '#fff';
      const off = (t * 140) % 160;
      for (let x = -H; x < W + H; x += 160) {
        ctx.beginPath();
        ctx.moveTo(x + off, 0); ctx.lineTo(x + off + 60, 0);
        ctx.lineTo(x + off + 60 - H, H); ctx.lineTo(x + off - H, H);
        ctx.fill();
      }
      ctx.restore();
      const tapeH = L.tall ? 100 : 70;
      const tapeFont = `${L.tall ? 62 : 44}px Anton`;
      marquee(ctx, W, L.tall ? 60 : 0, tapeH, ' ⚡ FLASH SALE ', t, 160, '#ffd400', '#111', tapeFont);
      marquee(ctx, W, H - tapeH - (L.tall ? 60 : 0), tapeH, ' ⚡ PRIX CASSÉS ', t, -160, '#ffd400', '#111', tapeFont);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      if (sl.type === 'intro') {
        const k = U.backOut(U.seg(p, 0, 0.3));
        ctx.save();
        ctx.translate(W / 2, H * 0.44);
        ctx.scale(2.2 - 1.2 * k, 2.2 - 1.2 * k);
        ctx.globalAlpha = U.seg(p, 0, 0.15) * (1 - o);
        ctx.fillStyle = '#fff';
        ctx.font = '260px Anton';
        ctx.fillText('FLASH', 0, 0);
        ctx.fillStyle = '#ffd400';
        ctx.fillText('SALE', 0, 250);
        ctx.restore();
        U.withAlpha(ctx, U.seg(p, 0.3, 0.45) * (1 - o), () => {
          ctx.fillStyle = '#fff';
          U.fitFont(ctx, shop(e).toUpperCase(), 900, 70, 'Anton');
          ctx.fillText(shop(e).toUpperCase(), W / 2, H * 0.44 + 400);
        });
        return;
      }
      if (sl.type === 'outro') {
        const k = U.backOut(i);
        ctx.save();
        ctx.globalAlpha = 1 - o;
        ctx.translate(W / 2, H / 2);
        ctx.scale(k, k);
        ctx.fillStyle = '#ffd400';
        U.burst(ctx, 0, -40, 330, 270, 22, t);
        ctx.fill();
        ctx.fillStyle = '#111';
        ctx.font = '150px Anton';
        ctx.fillText('VITE !', 0, 10);
        ctx.restore();
        U.withAlpha(ctx, U.seg(p, 0.2, 0.35) * (1 - o), () => {
          ctx.fillStyle = '#fff';
          U.fitFont(ctx, cta(e).toUpperCase(), 940, 74, 'Anton');
          ctx.fillText(cta(e).toUpperCase(), W / 2, H / 2 + 400);
        });
        return;
      }
      const size = L.img;
      const x = (W - size) / 2 + (1 - i) * W - o * W;
      const y = L.imgY + 30;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.35)';
      ctx.shadowBlur = 40;
      ctx.fillStyle = '#fff';
      U.roundRect(ctx, x - 14, y - 14, size + 28, size + 28, 36);
      ctx.fill();
      ctx.restore();
      U.coverRounded(ctx, sl.item.img, x, y, size, size, 26, 1.05 - 0.05 * p);

      const pct = U.pct(sl.item);
      if (pct) {
        const k = U.backOut(U.seg(p, 0.18, 0.34)) * (1 - o);
        ctx.save();
        ctx.translate(x + size - 30, y + 30);
        ctx.scale(k, k);
        ctx.rotate(Math.sin(t * 3) * 0.08);
        ctx.fillStyle = '#ffd400';
        U.burst(ctx, 0, 0, 150, 122, 18, t * 0.6);
        ctx.fill();
        ctx.fillStyle = '#e8132b';
        ctx.font = '96px Anton';
        ctx.textBaseline = 'middle';
        ctx.fillText(`-${pct}%`, 0, 6);
        ctx.restore();
      }
      if (sl.item.tag) {
        U.withAlpha(ctx, U.seg(p, 0.3, 0.4) * (1 - o), () =>
          pill(ctx, sl.item.tag.toUpperCase(), x + size / 2, y + size - 10, '40px Anton', '#111', '#ffd400'));
      }
      const ty = L.textY + 40;
      const tx = W / 2 - o * W;
      U.withAlpha(ctx, U.seg(p, 0.2, 0.32), () => {
        ctx.fillStyle = '#fff';
        U.fitFont(ctx, sl.item.name.toUpperCase(), 940, L.tall ? 88 : 66, 'Anton');
        ctx.fillText(sl.item.name.toUpperCase(), tx, ty + L.rest * 0.28);
      });
      U.withAlpha(ctx, U.seg(p, 0.28, 0.4), () => {
        ctx.font = `${L.tall ? 58 : 44}px Anton`;
        ctx.fillStyle = 'rgba(255,255,255,.7)';
        U.strike(ctx, O(sl, e), tx, ty + L.rest * 0.5, '#ffd400', 7);
      });
      const k = U.backOut(U.seg(p, 0.34, 0.5));
      ctx.save();
      ctx.translate(tx, ty + L.rest * 0.82);
      ctx.scale(k, k);
      ctx.fillStyle = '#ffd400';
      U.fitFont(ctx, P(sl, e), 940, L.tall ? 140 : 100, 'Anton');
      ctx.fillText(P(sl, e), 0, 0);
      ctx.restore();
    },
  });

  // 2. NÉON NUIT ---------------------------------------------------
  T.push({
    id: 'neon', name: 'Néon Nuit',
    draw(ctx, sl, p, e) {
      const { W, H, t } = e;
      const L = layout(H);
      const { i, o } = U.io(p);
      const PINK = '#ff2bd6', CYAN = '#23f0ff';
      ctx.fillStyle = '#0a0614';
      ctx.fillRect(0, 0, W, H);
      // grille en perspective
      ctx.save();
      const hz = H * 0.62;
      const g = ctx.createLinearGradient(0, hz, 0, H);
      g.addColorStop(0, 'rgba(255,43,214,0)');
      g.addColorStop(1, 'rgba(255,43,214,.55)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 3;
      for (let k = -12; k <= 12; k++) {
        ctx.beginPath(); ctx.moveTo(W / 2 + k * 40, hz); ctx.lineTo(W / 2 + k * 260, H); ctx.stroke();
      }
      for (let k = 0; k < 10; k++) {
        const f = ((k + (t * 0.8) % 1) / 10);
        const y = hz + (H - hz) * f * f;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      ctx.restore();
      // soleil rétro
      ctx.save();
      const sg = ctx.createLinearGradient(0, hz - 340, 0, hz);
      sg.addColorStop(0, '#ffb84d'); sg.addColorStop(1, PINK);
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(W / 2, hz, 340, Math.PI, 0); ctx.fill();
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const flick = p < 0.3 ? (U.rand(Math.floor(t * 18)) > 0.35 ? 1 : 0.25) : 1;
      if (sl.type === 'intro') {
        U.withAlpha(ctx, flick * (1 - o), () => {
          ctx.font = '300px "Bebas Neue"';
          glowText(ctx, 'SOLDES', W / 2, H * 0.42, PINK, 60);
        });
        U.withAlpha(ctx, U.seg(p, 0.3, 0.45) * (1 - o), () => {
          U.fitFont(ctx, shop(e).toUpperCase(), 900, 100, '"Bebas Neue"');
          glowText(ctx, shop(e).toUpperCase(), W / 2, H * 0.42 + 140, CYAN, 40);
        });
        return;
      }
      if (sl.type === 'outro') {
        U.withAlpha(ctx, flick * (1 - o), () => {
          U.fitFont(ctx, cta(e).toUpperCase(), 940, 150, '"Bebas Neue"');
          glowText(ctx, cta(e).toUpperCase(), W / 2, H * 0.45, CYAN, 50);
          ctx.font = '110px "Bebas Neue"';
          glowText(ctx, shop(e).toUpperCase(), W / 2, H * 0.45 + 150, PINK, 50);
        });
        return;
      }
      const size = L.img;
      const x = (W - size) / 2;
      const y = L.imgY + 20;
      U.withAlpha(ctx, i * (1 - o), () => {
        ctx.save();
        const z = 0.85 + 0.15 * i;
        ctx.translate(W / 2, y + size / 2);
        ctx.scale(z, z);
        ctx.translate(-W / 2, -(y + size / 2));
        U.coverRounded(ctx, sl.item.img, x, y, size, size, 30);
        ctx.shadowColor = CYAN;
        ctx.shadowBlur = 45;
        ctx.strokeStyle = CYAN;
        ctx.lineWidth = 8;
        U.roundRect(ctx, x, y, size, size, 30);
        ctx.stroke();
        ctx.restore();
      });
      const pct = U.pct(sl.item);
      if (pct) {
        U.withAlpha(ctx, U.seg(p, 0.2, 0.3) * flick * (1 - o), () => {
          ctx.save();
          ctx.translate(x + 20, y + 20);
          ctx.rotate(-0.15);
          ctx.fillStyle = '#0a0614';
          ctx.shadowColor = PINK; ctx.shadowBlur = 40;
          ctx.strokeStyle = PINK; ctx.lineWidth = 8;
          ctx.beginPath(); ctx.arc(0, 0, 120, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.font = '110px "Bebas Neue"';
          ctx.textBaseline = 'middle';
          glowText(ctx, `-${countPct(sl, p)}%`, 0, 6, PINK, 30);
          ctx.restore();
        });
      }
      const ty = L.textY + 30;
      U.withAlpha(ctx, U.seg(p, 0.22, 0.35) * (1 - o), () => {
        U.fitFont(ctx, sl.item.name.toUpperCase(), 940, L.tall ? 110 : 80, '"Bebas Neue"');
        glowText(ctx, sl.item.name.toUpperCase(), W / 2, ty + L.rest * 0.28, CYAN, 30);
        ctx.font = `${L.tall ? 70 : 52}px "Bebas Neue"`;
        ctx.fillStyle = 'rgba(255,255,255,.55)';
        U.strike(ctx, O(sl, e), W / 2, ty + L.rest * 0.5, PINK, 6);
      });
      U.withAlpha(ctx, U.seg(p, 0.32, 0.45) * (1 - o), () => {
        U.fitFont(ctx, P(sl, e), 940, L.tall ? 170 : 120, '"Bebas Neue"');
        glowText(ctx, P(sl, e), W / 2, ty + L.rest * 0.84, PINK, 50);
      });
      if (sl.item.tag) {
        U.withAlpha(ctx, U.seg(p, 0.35, 0.45) * (1 - o), () => {
          ctx.font = '54px "Bebas Neue"';
          glowText(ctx, sl.item.tag.toUpperCase(), W / 2, y + size + 2 - 30, '#ffe14d', 25);
        });
      }
    },
  });

  // 3. LUXE MINIMAL ------------------------------------------------
  T.push({
    id: 'luxe', name: 'Luxe Minimal',
    draw(ctx, sl, p, e) {
      const { W, H } = e;
      const L = layout(H);
      const { i, o } = U.io(p, 0.3, 0.85);
      const GOLD = '#a8843f', INK = '#1c1a17';
      ctx.fillStyle = '#f4eee4';
      ctx.fillRect(0, 0, W, H);
      // cadre fin qui se dessine
      ctx.save();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      const per = 2 * (W - 100) + 2 * (H - 100);
      ctx.setLineDash([per * U.easeInOut(U.seg(p, 0, 0.5)), per]);
      ctx.strokeRect(50, 50, W - 100, H - 100);
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const fade = (a, b) => U.seg(p, a, b) * (1 - o);
      if (sl.type === 'intro' || sl.type === 'outro') {
        const intro = sl.type === 'intro';
        U.withAlpha(ctx, fade(0.05, 0.25), () => {
          ctx.fillStyle = GOLD;
          ctx.font = '600 38px Poppins';
          ctx.letterSpacing = '14px';
          ctx.fillText(intro ? 'LA SÉLECTION' : 'À TRÈS VITE', W / 2, H * 0.38);
          ctx.letterSpacing = '0px';
        });
        U.withAlpha(ctx, fade(0.15, 0.4), () => {
          ctx.fillStyle = INK;
          const txt = intro ? 'Soldes' : cta(e);
          U.fitFont(ctx, txt, 900, intro ? 230 : 110, '"Playfair Display"', 'italic 600');
          ctx.fillText(txt, W / 2, H * 0.38 + (intro ? 230 : 160) + (1 - U.easeOut(U.seg(p, 0.15, 0.4))) * 40);
        });
        const lw = 300 * U.easeInOut(U.seg(p, 0.3, 0.55));
        ctx.fillStyle = GOLD;
        ctx.fillRect(W / 2 - lw / 2, H * 0.38 + (intro ? 300 : 230), lw, 3);
        U.withAlpha(ctx, fade(0.4, 0.6), () => {
          ctx.fillStyle = INK;
          ctx.font = '600 44px Poppins';
          ctx.letterSpacing = '8px';
          ctx.fillText(shop(e).toUpperCase(), W / 2, H * 0.38 + (intro ? 390 : 320));
          ctx.letterSpacing = '0px';
        });
        return;
      }
      const iw = 860, ih = L.img;
      const x = (W - iw) / 2, y = L.imgY + 20;
      const reveal = ih * i;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, iw, reveal);
      ctx.clip();
      ctx.globalAlpha = 1 - o;
      U.cover(ctx, sl.item.img, x, y, iw, ih, 1.12 - 0.12 * U.easeOut(p));
      ctx.restore();
      U.withAlpha(ctx, fade(0.25, 0.4), () => {
        ctx.fillStyle = GOLD;
        ctx.font = '600 30px Poppins';
        ctx.letterSpacing = '6px';
        ctx.textAlign = 'left';
        ctx.fillText(`${String(sl.num).padStart(2, '0')} / ${String(sl.count).padStart(2, '0')}`, x, y - 22);
        ctx.letterSpacing = '0px';
        const pct = U.pct(sl.item);
        if (pct) {
          ctx.fillStyle = INK;
          ctx.fillRect(x + iw - 190, y + ih - 80, 190, 80);
          ctx.fillStyle = '#f4eee4';
          ctx.font = '600 44px Poppins';
          ctx.textAlign = 'center';
          ctx.fillText(`-${pct}%`, x + iw - 95, y + ih - 24);
        }
        ctx.textAlign = 'center';
      });
      const ty = L.textY + 20;
      U.withAlpha(ctx, fade(0.3, 0.45), () => {
        ctx.fillStyle = INK;
        U.fitFont(ctx, sl.item.name, 900, L.tall ? 80 : 62, '"Playfair Display"', '600');
        ctx.fillText(sl.item.name, W / 2, ty + L.rest * 0.3);
        if (sl.item.tag) {
          ctx.font = 'italic 600 40px "Playfair Display"';
          ctx.fillStyle = GOLD;
          ctx.fillText(sl.item.tag, W / 2, ty + L.rest * 0.3 + 60);
        }
      });
      U.withAlpha(ctx, fade(0.4, 0.55), () => {
        ctx.font = `400 ${L.tall ? 48 : 38}px Poppins`;
        ctx.fillStyle = '#8b8378';
        const y2 = ty + L.rest * (sl.item.tag ? 0.62 : 0.55);
        U.strike(ctx, O(sl, e), W / 2, y2, '#8b8378', 3);
        ctx.fillStyle = GOLD;
        U.fitFont(ctx, P(sl, e), 900, L.tall ? 110 : 84, '"Playfair Display"', '800');
        ctx.fillText(P(sl, e), W / 2, y2 + (L.tall ? 130 : 95));
      });
    },
  });

  // 4. BLACK FRIDAY ------------------------------------------------
  T.push({
    id: 'black', name: 'Black Friday',
    draw(ctx, sl, p, e) {
      const { W, H, t } = e;
      const L = layout(H);
      const { i, o } = U.io(p);
      const GOLD = '#f5c542';
      ctx.fillStyle = '#050505';
      ctx.fillRect(0, 0, W, H);
      // bandes croisées
      ctx.save();
      ctx.translate(W / 2, H - (L.tall ? 230 : 110));
      ctx.rotate(-0.07);
      ctx.translate(-W / 2, 0);
      marquee(ctx, W, -45, 90, ' BLACK FRIDAY • ', t, 200, GOLD, '#000', '60px Anton');
      ctx.restore();
      ctx.save();
      ctx.translate(W / 2, H - (L.tall ? 230 : 110));
      ctx.rotate(0.06);
      ctx.translate(-W / 2, 0);
      ctx.globalAlpha = 0.9;
      marquee(ctx, W, -45, 90, ' -50% • -30% • -70% • ', t, -200, '#1b1b1b', GOLD, '60px Anton');
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      if (sl.type === 'intro') {
        const a = U.easeOut(U.seg(p, 0, 0.3)), b = U.easeOut(U.seg(p, 0.1, 0.4));
        ctx.save();
        ctx.globalAlpha = 1 - o;
        ctx.font = '280px Anton';
        ctx.fillStyle = '#fff';
        ctx.fillText('BLACK', W / 2 - (1 - a) * W, H * 0.36);
        ctx.fillStyle = GOLD;
        ctx.fillText('FRIDAY', W / 2 + (1 - b) * W, H * 0.36 + 280);
        ctx.restore();
        U.withAlpha(ctx, U.seg(p, 0.4, 0.55) * (1 - o), () => {
          ctx.fillStyle = '#fff';
          ctx.font = '50px Anton';
          ctx.letterSpacing = '10px';
          ctx.fillText(`DEALS CHEZ ${shop(e).toUpperCase()}`, W / 2, H * 0.36 + 400);
          ctx.letterSpacing = '0px';
        });
        return;
      }
      if (sl.type === 'outro') {
        U.withAlpha(ctx, i * (1 - o), () => {
          ctx.fillStyle = GOLD;
          ctx.font = '120px Anton';
          ctx.fillText('DERNIÈRE CHANCE', W / 2, H * 0.4);
          ctx.fillStyle = '#fff';
          U.fitFont(ctx, cta(e).toUpperCase(), 940, 70, 'Anton');
          ctx.fillText(cta(e).toUpperCase(), W / 2, H * 0.4 + 120);
          ctx.font = '50px Anton';
          ctx.fillStyle = GOLD;
          ctx.fillText(shop(e).toUpperCase(), W / 2, H * 0.4 + 210);
        });
        return;
      }
      const size = L.img * 0.95;
      const x = (W - size) / 2;
      const y = L.imgY + (1 - i) * 200 - o * 200;
      U.withAlpha(ctx, i * (1 - o), () => {
        ctx.fillStyle = GOLD;
        ctx.fillRect(x - 10, y - 10, size + 20, size + 20);
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y, size, size); ctx.clip();
        U.cover(ctx, sl.item.img, x, y, size, size, 1.08 - 0.08 * p);
        ctx.restore();
      });
      const pct = U.pct(sl.item);
      if (pct) {
        const k = U.backOut(U.seg(p, 0.2, 0.38));
        ctx.save();
        ctx.globalAlpha = 1 - o;
        ctx.translate(x + 40, y + size - 40);
        ctx.rotate(-0.1);
        ctx.scale(k, k);
        ctx.fillStyle = '#000';
        ctx.fillRect(-30, -170, 430, 200);
        ctx.fillStyle = GOLD;
        ctx.font = '190px Anton';
        ctx.textAlign = 'left';
        ctx.fillText(`-${countPct(sl, p, 0.2, 0.5)}%`, 0, 10);
        ctx.restore();
      }
      const ty = L.textY + 20;
      const shift = (1 - U.easeOut(U.seg(p, 0.25, 0.4))) * 60;
      U.withAlpha(ctx, U.seg(p, 0.25, 0.4) * (1 - o), () => {
        ctx.fillStyle = '#fff';
        U.fitFont(ctx, sl.item.name.toUpperCase(), 940, L.tall ? 84 : 64, 'Anton');
        ctx.fillText(sl.item.name.toUpperCase(), W / 2, ty + L.rest * 0.22 + shift);
        ctx.font = `${L.tall ? 56 : 42}px Anton`;
        ctx.fillStyle = '#777';
        U.strike(ctx, O(sl, e), W / 2, ty + L.rest * 0.4 + shift, '#e33', 6);
      });
      U.withAlpha(ctx, U.seg(p, 0.35, 0.48) * (1 - o), () => {
        ctx.fillStyle = GOLD;
        U.fitFont(ctx, P(sl, e), 940, L.tall ? 140 : 96, 'Anton');
        ctx.fillText(P(sl, e), W / 2, ty + L.rest * (L.tall ? 0.62 : 0.66));
      });
    },
  });

  // 5. POP BD ------------------------------------------------------
  T.push({
    id: 'pop', name: 'Pop BD',
    draw(ctx, sl, p, e) {
      const { W, H, t } = e;
      const L = layout(H);
      const { i, o } = U.io(p);
      ctx.fillStyle = '#ffd400';
      ctx.fillRect(0, 0, W, H);
      // trame de points
      ctx.save();
      ctx.fillStyle = '#ff8a00';
      for (let y = 0; y < H; y += 36) {
        for (let x = (y / 36) % 2 ? 18 : 0; x < W; x += 36) {
          const r = 3 + 6 * (y / H);
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
      // rayons
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.translate(W / 2, H * 0.4);
      ctx.rotate(t * 0.2);
      ctx.fillStyle = '#fff';
      for (let k = 0; k < 16; k++) {
        ctx.rotate(Math.PI / 8);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-80, -2000); ctx.lineTo(80, -2000); ctx.fill();
      }
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const shake = p < 0.35 ? Math.sin(t * 60) * 6 * (1 - p / 0.35) : 0;
      if (sl.type === 'intro' || sl.type === 'outro') {
        const intro = sl.type === 'intro';
        const k = U.elastic(U.seg(p, 0, 0.4)) * (1 - o);
        ctx.save();
        ctx.translate(W / 2 + shake, H * 0.45);
        ctx.scale(k, k);
        ctx.rotate(-0.06);
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 14;
        U.burst(ctx, 0, 0, 470, 360, 14, 0);
        ctx.fill(); ctx.stroke();
        ctx.font = '170px Bangers';
        outlined(ctx, intro ? 'SUPER' : 'VITE !', 0, -90, '#ff2d55', '#111', 16);
        ctx.font = '150px Bangers';
        outlined(ctx, intro ? 'SOLDES !' : 'FONCEZ !', 0, 70, '#1e6bff', '#111', 16);
        ctx.restore();
        U.withAlpha(ctx, U.seg(p, 0.3, 0.45) * (1 - o), () => {
          const txt = intro ? shop(e).toUpperCase() : cta(e).toUpperCase();
          U.fitFont(ctx, txt, 940, 90, 'Bangers');
          outlined(ctx, txt, W / 2, H * 0.45 + 560, '#fff', '#111', 14);
        });
        return;
      }
      const size = L.img;
      const x = (W - size) / 2;
      const y = L.imgY + 20;
      const k = U.elastic(U.seg(p, 0, 0.35)) * (1 - o);
      ctx.save();
      ctx.translate(W / 2 + shake, y + size / 2);
      ctx.scale(k, k);
      ctx.rotate(-0.04);
      ctx.fillStyle = '#111';
      ctx.fillRect(-size / 2 - 4 + 22, -size / 2 - 4 + 22, size + 8, size + 8);
      ctx.fillStyle = '#fff';
      ctx.fillRect(-size / 2 - 16, -size / 2 - 16, size + 32, size + 32);
      ctx.strokeStyle = '#111'; ctx.lineWidth = 10;
      ctx.strokeRect(-size / 2 - 16, -size / 2 - 16, size + 32, size + 32);
      U.cover(ctx, sl.item.img, -size / 2, -size / 2, size, size);
      ctx.restore();
      const pct = U.pct(sl.item);
      if (pct) {
        const kb = U.elastic(U.seg(p, 0.2, 0.5)) * (1 - o);
        ctx.save();
        ctx.translate(x + size - 20, y + 20);
        ctx.scale(kb, kb);
        ctx.rotate(0.12);
        ctx.fillStyle = '#ff2d55';
        ctx.strokeStyle = '#111'; ctx.lineWidth = 10;
        U.burst(ctx, 0, 0, 170, 125, 12, 0);
        ctx.fill(); ctx.stroke();
        ctx.font = '120px Bangers';
        outlined(ctx, `-${pct}%`, 0, 6, '#fff', '#111', 12);
        ctx.restore();
      }
      const ty = L.textY + 40;
      U.withAlpha(ctx, U.seg(p, 0.2, 0.32) * (1 - o), () => {
        U.fitFont(ctx, sl.item.name.toUpperCase(), 940, L.tall ? 100 : 74, 'Bangers');
        outlined(ctx, sl.item.name.toUpperCase(), W / 2, ty + L.rest * 0.2, '#fff', '#111', 14);
        ctx.font = `${L.tall ? 64 : 48}px Bangers`;
        ctx.fillStyle = '#111';
        U.strike(ctx, O(sl, e), W / 2, ty + L.rest * 0.42, '#ff2d55', 8);
      });
      const kp = U.backOut(U.seg(p, 0.32, 0.48)) * (1 - o);
      ctx.save();
      ctx.translate(W / 2, ty + L.rest * 0.7);
      ctx.scale(kp, kp);
      ctx.rotate(-0.04);
      U.fitFont(ctx, P(sl, e), 820, L.tall ? 130 : 92, 'Bangers');
      const pw = ctx.measureText(P(sl, e)).width + 80;
      const ph = L.tall ? 170 : 124;
      ctx.fillStyle = '#ff2d55';
      ctx.strokeStyle = '#111'; ctx.lineWidth = 10;
      ctx.fillRect(-pw / 2, -ph / 2, pw, ph); ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);
      outlined(ctx, P(sl, e), 0, 6, '#fff', '#111', 10);
      ctx.restore();
      if (sl.item.tag) {
        U.withAlpha(ctx, U.seg(p, 0.4, 0.5) * (1 - o), () => {
          ctx.font = '50px Bangers';
          outlined(ctx, sl.item.tag.toUpperCase(), W / 2, y - 30, '#1e6bff', '#fff', 10);
        });
      }
    },
  });

  // 6. PASTEL DOUX -------------------------------------------------
  T.push({
    id: 'pastel', name: 'Pastel Doux',
    draw(ctx, sl, p, e) {
      const { W, H, t } = e;
      const L = layout(H);
      const { i, o } = U.io(p, 0.28, 0.85);
      const a = t * 0.3;
      const g = ctx.createLinearGradient(W / 2 + Math.cos(a) * W, 0, W / 2 - Math.cos(a) * W, H);
      g.addColorStop(0, '#ffd6e8'); g.addColorStop(0.5, '#fff0d9'); g.addColorStop(1, '#d6e6ff');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      for (let k = 0; k < 7; k++) {
        const r = 90 + U.rand(k) * 160;
        const cx = U.rand(k + 10) * W + Math.sin(t * 0.6 + k) * 40;
        const cy = U.rand(k + 20) * H + Math.cos(t * 0.5 + k) * 50;
        ctx.fillStyle = ['rgba(255,255,255,.45)', 'rgba(255,170,200,.3)', 'rgba(170,200,255,.3)'][k % 3];
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const INK = '#3b2a4a', ACC = '#ff5c9a';
      const float = Math.sin(t * 2) * 10;
      if (sl.type === 'intro' || sl.type === 'outro') {
        const intro = sl.type === 'intro';
        const cw = 840, ch = 520;
        const cy = H / 2 - ch / 2 + (1 - i) * 120 + float;
        U.withAlpha(ctx, i * (1 - o), () => {
          ctx.save();
          ctx.shadowColor = 'rgba(120,60,120,.18)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 20;
          ctx.fillStyle = '#fff';
          U.roundRect(ctx, (W - cw) / 2, cy, cw, ch, 60);
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = ACC;
          ctx.font = '600 44px Poppins';
          const sub = intro ? 'c\'est le moment' : 'merci !';
          ctx.fillText(sub, W / 2, cy + 120);
          // petites étincelles dessinées de chaque côté
          const sw = ctx.measureText(sub).width / 2 + 50;
          [-1, 1].forEach((d) => {
            ctx.save();
            ctx.translate(W / 2 + d * sw, cy + 104);
            ctx.rotate(t * 1.5 * d);
            U.burst(ctx, 0, 0, 22, 6, 4, 0);
            ctx.fill();
            ctx.restore();
          });
          ctx.fillStyle = INK;
          const big = intro ? 'Les soldes' : cta(e);
          U.fitFont(ctx, big, cw - 100, intro ? 130 : 76, 'Poppins', '800');
          ctx.fillText(big, W / 2, cy + 270);
          if (intro) { ctx.font = '800 130px Poppins'; ctx.fillText('sont là', W / 2, cy + 400); }
          else { ctx.font = '600 56px Poppins'; ctx.fillStyle = ACC; ctx.fillText(shop(e), W / 2, cy + 390); }
        });
        if (intro) {
          U.withAlpha(ctx, U.seg(p, 0.35, 0.5) * (1 - o), () => {
            pill(ctx, shop(e), W / 2, H / 2 + 340 + float, '700 44px Poppins', INK, '#fff', 36, 86);
          });
        }
        return;
      }
      const cw = Math.min(900, L.img + 80);
      const cx = (W - cw) / 2;
      const cy = L.imgY - 20 + (1 - i) * 200 + float;
      const ch = H - cy - (L.tall ? H * 0.08 : 40) + float * 0;
      U.withAlpha(ctx, i * (1 - o), () => {
        ctx.save();
        ctx.translate(-o * 200, 0);
        ctx.shadowColor = 'rgba(120,60,120,.2)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
        ctx.fillStyle = '#fff';
        U.roundRect(ctx, cx, cy, cw, ch, 56);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        const ip = 30;
        const isz = cw - ip * 2;
        const ih = Math.min(isz, ch * 0.58);
        U.coverRounded(ctx, sl.item.img, cx + ip, cy + ip, isz, ih, 36, 1.06 - 0.06 * p);
        const pct = U.pct(sl.item);
        if (pct) {
          const k = U.backOut(U.seg(p, 0.25, 0.4));
          ctx.save();
          ctx.translate(cx + ip + 40 + 90, cy + ip + 60);
          ctx.scale(k, k);
          const pg = ctx.createLinearGradient(-90, 0, 90, 0);
          pg.addColorStop(0, '#ff5c9a'); pg.addColorStop(1, '#ff9a6b');
          pill(ctx, `-${pct}%`, 0, 0, '800 52px Poppins', pg, '#fff', 30, 84);
          ctx.restore();
        }
        const tyy = cy + ip + ih;
        const rem = ch - ip - ih;
        ctx.fillStyle = INK;
        U.fitFont(ctx, sl.item.name, cw - 80, L.tall ? 64 : 48, 'Poppins', '800');
        ctx.fillText(sl.item.name, W / 2, tyy + rem * 0.28);
        if (sl.item.tag) {
          ctx.fillStyle = ACC;
          ctx.font = '600 34px Poppins';
          ctx.fillText(sl.item.tag, W / 2, tyy + rem * 0.28 + 50);
        }
        U.withAlpha(ctx, U.seg(p, 0.3, 0.45), () => {
          ctx.font = `400 ${L.tall ? 44 : 34}px Poppins`;
          ctx.fillStyle = '#9a8aa8';
          U.strike(ctx, O(sl, e), W / 2, tyy + rem * 0.58, '#9a8aa8', 3);
          ctx.fillStyle = ACC;
          U.fitFont(ctx, P(sl, e), cw - 80, L.tall ? 96 : 70, 'Poppins', '800');
          ctx.fillText(P(sl, e), W / 2, tyy + rem * 0.84);
        });
        ctx.restore();
      });
    },
  });

  // 7. FÊTE & CONFETTIS --------------------------------------------
  T.push({
    id: 'fete', name: 'Fête & Confettis',
    draw(ctx, sl, p, e) {
      const { W, H, t } = e;
      const L = layout(H);
      const { i, o } = U.io(p);
      const g = ctx.createRadialGradient(W / 2, H * 0.4, 50, W / 2, H * 0.4, H * 0.8);
      g.addColorStop(0, '#7b2fd0'); g.addColorStop(1, '#22074f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      confetti(ctx, W, H, t, ['#ffd23d', '#ff3d6e', '#3dd6ff', '#ff9a3d', '#7dff8a'], 80);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      if (sl.type === 'intro' || sl.type === 'outro') {
        const intro = sl.type === 'intro';
        const k = U.backOut(U.seg(p, 0, 0.3)) * (1 - o);
        ctx.save();
        ctx.translate(W / 2, H * 0.42);
        ctx.scale(k, k);
        ctx.rotate(-0.05);
        ctx.font = '150px Pacifico';
        ctx.fillStyle = '#ffd23d';
        ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowOffsetY = 10;
        ctx.fillText(intro ? 'C\'est la fête' : 'À vous de', 0, 0);
        ctx.fillStyle = '#fff';
        ctx.font = '130px Pacifico';
        ctx.fillText(intro ? 'des soldes !' : 'jouer !', 0, 190);
        ctx.restore();
        U.withAlpha(ctx, U.seg(p, 0.3, 0.45) * (1 - o), () => {
          const txt = intro ? shop(e) : cta(e);
          pill(ctx, txt, W / 2, H * 0.42 + 380, '800 52px Poppins', '#ff3d6e', '#fff', 40, 100);
        });
        return;
      }
      const size = L.img * 0.95;
      const swing = Math.sin(t * 2.2) * 0.03 * (1 - o);
      U.withAlpha(ctx, i * (1 - o), () => {
        ctx.save();
        ctx.translate(W / 2, L.imgY - 40);
        ctx.rotate(swing + (1 - i) * 0.4);
        ctx.translate(0, (1 - i) * -200);
        ctx.fillStyle = '#fff';
        U.roundRect(ctx, -size / 2 - 16, 40, size + 32, size + 32, 40);
        ctx.fill();
        U.coverRounded(ctx, sl.item.img, -size / 2, 56, size, size, 28);
        // ficelle
        ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(0, -200); ctx.lineTo(0, 40); ctx.stroke();
        ctx.restore();
      });
      const pct = U.pct(sl.item);
      if (pct) {
        const k = U.backOut(U.seg(p, 0.22, 0.38)) * (1 - o);
        ctx.save();
        ctx.translate(W / 2 + size / 2 - 20, L.imgY + 60);
        ctx.scale(k, k);
        ctx.rotate(0.2 + Math.sin(t * 4) * 0.05);
        ctx.fillStyle = '#ff3d6e';
        ctx.beginPath(); ctx.arc(0, 0, 130, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 8; ctx.setLineDash([16, 12]);
        ctx.beginPath(); ctx.arc(0, 0, 112, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = '800 84px Poppins';
        ctx.textBaseline = 'middle';
        ctx.fillText(`-${pct}%`, 0, 4);
        ctx.restore();
      }
      const ty = L.textY + 50;
      U.withAlpha(ctx, U.seg(p, 0.22, 0.36) * (1 - o), () => {
        ctx.fillStyle = '#fff';
        U.fitFont(ctx, sl.item.name, 940, L.tall ? 84 : 62, 'Pacifico');
        ctx.fillText(sl.item.name, W / 2, ty + L.rest * 0.25);
        ctx.font = `600 ${L.tall ? 46 : 36}px Poppins`;
        ctx.fillStyle = 'rgba(255,255,255,.6)';
        const tag = sl.item.tag ? '  •  ' + sl.item.tag : '';
        U.strike(ctx, O(sl, e), W / 2 - (tag ? ctx.measureText(tag).width / 2 : 0), ty + L.rest * 0.45, '#ff3d6e', 5);
        if (tag) {
          const ow = ctx.measureText(O(sl, e)).width;
          ctx.fillStyle = '#ffd23d';
          ctx.textAlign = 'left';
          ctx.fillText(tag, W / 2 - ctx.measureText(tag).width / 2 + ow / 2, ty + L.rest * 0.45);
          ctx.textAlign = 'center';
        }
      });
      const kp = U.backOut(U.seg(p, 0.32, 0.48)) * (1 - o);
      ctx.save();
      ctx.translate(W / 2, ty + L.rest * 0.72);
      ctx.scale(kp, kp);
      U.fitFont(ctx, P(sl, e), 900, L.tall ? 120 : 86, 'Poppins', '800');
      ctx.fillStyle = '#ffd23d';
      ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowOffsetY = 8;
      ctx.fillText(P(sl, e), 0, 0);
      ctx.restore();
    },
  });

  // 8. PRIX CHOC ---------------------------------------------------
  T.push({
    id: 'choc', name: 'Prix Choc',
    draw(ctx, sl, p, e) {
      const { W, H, t } = e;
      const { i, o } = U.io(p);
      const ORANGE = '#ff4d00';
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      if (sl.type === 'intro' || sl.type === 'outro') {
        const intro = sl.type === 'intro';
        const h = H * U.easeOut(U.seg(p, 0, 0.25));
        ctx.fillStyle = ORANGE;
        ctx.fillRect(0, H - h, W, h);
        const flip = Math.floor(t * 4) % 2;
        U.withAlpha(ctx, U.seg(p, 0.15, 0.3) * (1 - o), () => {
          U.fitFont(ctx, 'CHOC', 960, 330, '"Archivo Black"');
          ctx.fillStyle = flip ? '#111' : '#fff';
          ctx.fillText(intro ? 'PRIX' : 'GO !', W / 2, H * 0.43);
          if (intro) {
            ctx.fillStyle = flip ? '#fff' : '#111';
            ctx.fillText('CHOC', W / 2, H * 0.43 + 300);
          }
        });
        U.withAlpha(ctx, U.seg(p, 0.3, 0.45) * (1 - o), () => {
          ctx.fillStyle = '#fff';
          const txt = (intro ? shop(e) : cta(e)).toUpperCase();
          U.fitFont(ctx, txt, 940, 70, '"Archivo Black"');
          ctx.fillText(txt, W / 2, H * 0.43 + (intro ? 450 : 160));
        });
        return;
      }
      const split = H * 0.52;
      // image en haut
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, split - 60); ctx.lineTo(0, split + 60); ctx.closePath();
      ctx.clip();
      ctx.globalAlpha = 1 - o;
      U.cover(ctx, sl.item.img, 0, -(1 - i) * split, W, split + 60, 1.1 - 0.1 * p);
      ctx.restore();
      // bloc orange en bas
      ctx.save();
      ctx.translate(0, (1 - i) * H * 0.5 + o * H * 0.5);
      ctx.fillStyle = ORANGE;
      ctx.beginPath();
      ctx.moveTo(0, split + 60); ctx.lineTo(W, split - 60); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
      ctx.fill();
      const pct = U.pct(sl.item);
      const top = split + 40;
      const avail = H - top;
      ctx.fillStyle = '#111';
      if (pct) {
        U.fitFont(ctx, `-${pct}%`, 940, Math.min(300, avail * 0.36), '"Archivo Black"');
        ctx.fillText(`-${countPct(sl, p, 0.15, 0.5)}%`, W / 2, top + avail * 0.36);
      }
      ctx.fillStyle = '#fff';
      U.fitFont(ctx, sl.item.name.toUpperCase(), 940, Math.min(70, avail * 0.08), '"Archivo Black"');
      ctx.fillText(sl.item.name.toUpperCase(), W / 2, top + avail * (pct ? 0.52 : 0.35));
      ctx.font = `${Math.min(48, avail * 0.06)}px "Archivo Black"`;
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      U.strike(ctx, O(sl, e), W / 2, top + avail * (pct ? 0.65 : 0.5), '#111', 6);
      const kp = U.backOut(U.seg(p, 0.35, 0.5));
      ctx.translate(W / 2, top + avail * (pct ? 0.83 : 0.72));
      ctx.scale(kp, kp);
      U.fitFont(ctx, P(sl, e), 820, Math.min(110, avail * 0.13), '"Archivo Black"');
      const pw = ctx.measureText(P(sl, e)).width + 70;
      const ph = Math.min(150, avail * 0.18);
      ctx.fillStyle = '#fff';
      U.roundRect(ctx, -pw / 2, -ph * 0.72, pw, ph, 20);
      ctx.fill();
      ctx.fillStyle = ORANGE;
      ctx.fillText(P(sl, e), 0, 0);
      ctx.restore();
      if (sl.item.tag) {
        U.withAlpha(ctx, U.seg(p, 0.3, 0.4) * (1 - o), () => {
          ctx.save();
          ctx.translate(W - 60, 70);
          ctx.textAlign = 'right';
          ctx.font = '44px "Archivo Black"';
          const w = ctx.measureText(sl.item.tag.toUpperCase()).width;
          ctx.fillStyle = '#111';
          ctx.fillRect(-w - 30, -50, w + 60, 76);
          ctx.fillStyle = '#fff';
          ctx.fillText(sl.item.tag.toUpperCase(), 0, 6);
          ctx.restore();
        });
      }
    },
  });

  // Le modèle offert d'abord, puis les modèles motion design, puis les autres.
  return [T[0], ...MOTION_TEMPLATES, ...T.slice(1)];
})();
