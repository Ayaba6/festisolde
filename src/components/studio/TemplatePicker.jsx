// Grille des modèles de pub, chaque vignette est animée en direct.
import { useEffect, useRef } from 'react';
import { TEMPLATES, W, drawAt } from '../../lib/studio/engine';

const TW = 180;
const TH = 320;
const SAMPLE = { id: 'sample', name: 'Votre produit', oldPrice: 20000, newPrice: 12000, tag: '', img: null };

export default function TemplatePicker({ value, onChange, items, settings }) {
  const canvases = useRef([]);
  const data = useRef({ items, settings });
  data.current = { items, settings };

  useEffect(() => {
    let raf;
    let last = 0;
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 50) return; // ~20 images/s suffisent pour les vignettes
      last = now;
      const { items: its, settings: st } = data.current;
      const list = its.length ? its.slice(0, 2) : [SAMPLE];
      const s = [{ type: 'intro' }, ...list.map((it, k) => ({ type: 'item', item: it, num: k + 1, count: list.length }))];
      const opts = { ...st, dur: 2.2 };
      const t = (now / 1000) % (s.length * opts.dur);
      canvases.current.forEach((c, i) => {
        if (!c) return;
        const ctx = c.getContext('2d');
        ctx.setTransform(TW / W, 0, 0, TW / W, 0, 0);
        drawAt(ctx, TEMPLATES[i], s, t, 1920, opts);
      });
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
      {TEMPLATES.map((tpl, i) => (
        <button
          key={tpl.id}
          type="button"
          onClick={() => onChange(tpl.id)}
          aria-pressed={value === tpl.id}
          className={`relative overflow-hidden rounded-2xl bg-ink transition ${
            value === tpl.id ? 'ring-4 ring-orange-500 ring-offset-2' : 'ring-1 ring-stone-200 hover:-translate-y-0.5'
          }`}
        >
          <canvas ref={(el) => { canvases.current[i] = el; }} width={TW} height={TH} className="block aspect-[9/16] w-full" />
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-2 pt-6 text-left text-xs font-bold text-white">
            {tpl.name}
          </span>
        </button>
      ))}
    </div>
  );
}
