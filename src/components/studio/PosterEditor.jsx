// Affiches du Studio : modèles à personnaliser avec ses produits et ses propres textes.
// Tous les modèles pour les abonnés Pro ; deux modèles offerts aux autres vendeurs.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Crown, Download, Lock, Package, Printer, Share2, Type, LayoutTemplate, Loader2, Image as ImageIcon } from 'lucide-react';
import { Card, SectionTitle, formatF } from '../vendor/ui';
import { loadFonts, loadImage } from '../../lib/studio/engine';
import {
  PW, POSTERS, POSTER_FORMATS, POSTER_KINDS, posterById, maxItemsFor, drawPoster, renderPoster, printPoster,
} from '../../lib/studio/posters';

const KEY = 'fs_poster_settings';
const DEFAULTS = { template: 'vedette', format: 'story', title: '', subtitle: '', discount: '', dates: '', terms: '', contact: '', items: [] };
const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const basePrice = (p) => Number(p.price) || 0;
const promoPrice = (p) => (Number(p.sale_price) > 0 && Number(p.sale_price) < basePrice(p) ? Number(p.sale_price) : basePrice(p));
const TW = 150;

export default function PosterEditor({ products, store, isPro, onOpenPro }) {
  const [s, setS] = useState(() => ({ ...DEFAULTS, contact: store.whatsapp_number || '', ...readJSON(KEY, {}) }));
  const [images, setImages] = useState({});
  const [fontsReady, setFontsReady] = useState(false);
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState(null);
  const preview = useRef(null);
  const thumbs = useRef({});

  const set = (patch) => setS((v) => ({ ...v, ...patch }));
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(s)); }, [s]);
  useEffect(() => { loadFonts().then(() => setFontsReady(true)); }, []);

  const tpl = posterById(s.template);
  const max = maxItemsFor(tpl.kind);
  const locked = !isPro && !tpl.free;
  const H = POSTER_FORMATS[s.format]?.h || 1920;
  const byId = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products]);
  const chosen = s.items.filter((id) => byId[id]);

  useEffect(() => {
    chosen.forEach((id) => {
      const url = byId[id].image_url || byId[id].images?.[0];
      if (url && !(id in images)) loadImage(url).then((im) => setImages((m) => ({ ...m, [id]: im })));
    });
  }, [chosen, byId, images]);

  const data = useMemo(() => ({
    title: s.title.trim(),
    subtitle: s.subtitle.trim() || undefined,
    discount: s.discount.trim(),
    dates: s.dates.trim(),
    terms: s.terms.trim(),
    contact: s.contact.trim(),
    shop: store.name,
    currency: 'FCFA',
    items: chosen.map((id) => {
      const p = byId[id];
      return { name: p.name, oldPrice: basePrice(p), newPrice: promoPrice(p), img: images[id] || null };
    }),
  }), [s, chosen, byId, images, store.name]);

  // Aperçu et vignettes (redessinés à chaque changement)
  useEffect(() => {
    const c = preview.current;
    if (c) drawPoster(c.getContext('2d'), tpl, data, H, { locked });
    POSTERS.forEach((t) => {
      const el = thumbs.current[t.id];
      if (el) drawPoster(el.getContext('2d'), t, data, 1350, { scale: TW / PW });
    });
  }, [tpl, data, H, locked, fontsReady]);

  const toggle = (id) => {
    if (chosen.includes(id)) return set({ items: chosen.filter((x) => x !== id) });
    if (max === 1) return set({ items: [id, ...chosen.filter((x) => x !== id)] });
    if (chosen.length >= max) return setMessage(`${max} produits maximum sur ce modèle.`);
    setMessage(null);
    set({ items: [...chosen, id] });
  };

  const fileName = () => {
    const slug = store.name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return `affiche-${slug}-${tpl.id}-${s.format}.png`;
  };

  // trial : modèle Pro exporté sans abonnement, avec le bandeau « version d'essai »
  const exportAs = async (mode, trial = false) => {
    if (locked && !trial) return onOpenPro();
    if (tpl.kind !== 'announce' && !chosen.length) return setMessage('Choisissez au moins un produit.');
    setMessage(null);
    setBusy(mode);
    try {
      await loadFonts();
      const format = mode === 'print' ? 'a4' : s.format;
      const blob = await renderPoster(tpl, data, format, { trial: locked });
      if (mode === 'print') printPoster(blob);
      else if (mode === 'share') {
        const file = new File([blob], fileName(), { type: 'image/png' });
        await navigator.share({ files: [file], title: `Promos ${store.name}` }).catch(() => {});
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = fileName();
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      }
    } catch (err) {
      setMessage(err?.message || 'L\'affiche n\'a pas pu être créée.');
    }
    setBusy(null);
  };

  const canShare = typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] });
  const field = (key, label, placeholder, maxLength = 60) => (
    <label className="block text-sm font-semibold">{label}
      <input value={s[key]} maxLength={maxLength} placeholder={placeholder} onChange={(e) => set({ [key]: e.target.value })} className="shop-input mt-1.5" />
    </label>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
      <div className="space-y-6">
        {/* 1. Modèle */}
        <Card className="p-5 sm:p-6">
          <SectionTitle><span className="flex items-center gap-2"><LayoutTemplate size={20} className="text-orange-600" /> 1. Modèle d'affiche</span></SectionTitle>
          {!isPro && (
            <p className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
              <Crown size={16} /> 2 modèles offerts. Les autres s’essaient gratuitement (avec filigrane) et sont inclus dans la formule Pro.
              <button type="button" onClick={onOpenPro} className="font-bold text-orange-700 underline">Passer Pro</button>
            </p>
          )}
          {Object.entries(POSTER_KINDS).map(([kind, label]) => (
            <div key={kind} className="mb-4 last:mb-0">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-muted">{label}</p>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {POSTERS.filter((t) => t.kind === kind).map((t) => {
                  const lock = !isPro && !t.free;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => set({ template: t.id })}
                      aria-pressed={s.template === t.id}
                      className={`relative overflow-hidden rounded-2xl bg-stone-100 transition ${s.template === t.id ? 'ring-4 ring-orange-500 ring-offset-2' : 'ring-1 ring-stone-200 hover:-translate-y-0.5'}`}
                    >
                      <canvas ref={(el) => { thumbs.current[t.id] = el; }} width={TW} height={Math.round((1350 * TW) / PW)} className="block aspect-[4/5] w-full" />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-2 pt-6 text-left text-xs font-bold text-white">{t.name}</span>
                      {lock ? (
                        <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ink/80 text-amber-300"><Lock size={13} /></span>
                      ) : !isPro && (
                        <span className="absolute right-1.5 top-1.5 rounded-full bg-green-600 px-2 py-0.5 text-[10px] font-bold text-white">Offert</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </Card>

        {/* 2. Produits */}
        {max > 0 && (
          <Card className="p-5 sm:p-6">
            <SectionTitle action={<span className="text-sm font-bold text-ink-muted">{Math.min(chosen.length, max)}/{max}</span>}>
              <span className="flex items-center gap-2"><Package size={20} className="text-orange-600" /> 2. {max === 1 ? 'Produit à mettre en avant' : 'Produits de l\'affiche'}</span>
            </SectionTitle>
            <div className="grid max-h-[320px] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
              {products.map((p) => {
                const idx = chosen.slice(0, max).indexOf(p.id);
                const on = idx >= 0;
                return (
                  <button key={p.id} type="button" onClick={() => toggle(p.id)}
                    className={`relative overflow-hidden rounded-2xl border text-left transition ${on ? 'border-orange-500 ring-2 ring-orange-200' : 'border-stone-100 hover:border-stone-300'}`}>
                    <span className="block aspect-square bg-stone-100">{p.image_url && <img src={p.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />}</span>
                    <span className="block truncate px-2 pt-1.5 text-xs font-semibold">{p.name}</span>
                    <span className="block px-2 pb-2 text-xs font-bold text-orange-700">{formatF(promoPrice(p))}</span>
                    {on && <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-orange-600 text-xs font-bold text-white">{max === 1 ? <Check size={14} strokeWidth={3} /> : idx + 1}</span>}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-ink-muted">Les prix promo de vos produits sont utilisés. Modifiez-les dans « Produits » si besoin.</p>
          </Card>
        )}

        {/* 3. Textes */}
        <Card className="p-5 sm:p-6">
          <SectionTitle><span className="flex items-center gap-2"><Type size={20} className="text-orange-600" /> {max > 0 ? '3' : '2'}. Vos textes</span></SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            {field('title', 'Titre', tpl.defaults.title, 40)}
            {field('subtitle', 'Sous-titre', tpl.defaults.subtitle, 60)}
            {tpl.kind === 'announce' && field('discount', 'Réduction', tpl.defaults.discount, 12)}
            {field('dates', 'Dates de l\'offre', 'Ex. Du 20 au 31 décembre', 50)}
            {field('contact', 'Contact', 'Ex. WhatsApp 70 00 00 00', 50)}
            <label className="block text-sm font-semibold">Format
              <select value={s.format} onChange={(e) => set({ format: e.target.value })} className="shop-input mt-1.5">
                {Object.entries(POSTER_FORMATS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold sm:col-span-2">Conditions de l'offre
              <textarea value={s.terms} maxLength={140} rows={2} placeholder="Ex. Dans la limite des stocks disponibles. Livraison gratuite à Ouaga."
                onChange={(e) => set({ terms: e.target.value })} className="shop-input mt-1.5 resize-none" />
            </label>
          </div>
          <p className="mt-2 text-xs text-ink-muted">Laissez un champ vide pour garder le texte proposé par le modèle.</p>
        </Card>
      </div>

      {/* Aperçu */}
      <Card className="p-5 sm:p-6 lg:sticky lg:top-6">
        <SectionTitle><span className="flex items-center gap-2"><ImageIcon size={20} className="text-orange-600" /> Aperçu</span></SectionTitle>
        <div className="grid place-items-center rounded-2xl bg-stone-100 p-3">
          <canvas ref={preview} width={PW} height={H} className="block max-h-[62vh] w-auto max-w-full rounded-lg shadow-card" />
        </div>
        {message && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{message}</p>}

        {locked ? (
          <div className="mt-4 space-y-2">
            <button type="button" onClick={onOpenPro} className="shop-btn w-full bg-amber-400 py-4 text-base text-ink hover:bg-amber-300">
              <Crown size={18} /> Débloquer ce modèle avec Pro
            </button>
            <button type="button" onClick={() => exportAs('png', true)} disabled={!!busy} className="shop-btn-ghost w-full">
              {busy === 'png' ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Télécharger la version d'essai (avec filigrane)
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            <button type="button" onClick={() => exportAs('png')} disabled={!!busy} className="shop-btn-primary w-full py-4 text-base">
              {busy === 'png' ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />} Télécharger l'image
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => exportAs('print')} disabled={!!busy} className="shop-btn-ghost px-3">
                {busy === 'print' ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />} Imprimer A4
              </button>
              {canShare && (
                <button type="button" onClick={() => exportAs('share')} disabled={!!busy} className="shop-btn-ghost px-3">
                  <Share2 size={16} /> Partager
                </button>
              )}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
