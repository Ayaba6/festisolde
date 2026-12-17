// Éditeur du Studio pub : choix des produits, style, musique, aperçu animé et export vidéo.
// Ne parle pas à Supabase : la page parente fournit les produits, l'état des droits et onUseVideo().
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check, ChevronUp, ChevronDown, X, Play, Pause, Volume2, VolumeX, Video, Download, Share2,
  Crown, Upload, Loader2, Search, Package, Music2, Palette, SlidersHorizontal, Lock,
} from 'lucide-react';
import { Card, SectionTitle, formatF } from '../vendor/ui';
import TemplatePicker from './TemplatePicker';
import {
  W, FORMATS, MAX_ITEMS, Music, tplById, loadFonts, loadImage, buildSlides, drawAt,
  audioContext, getTrack, playTrack, recordVideo, canRecord,
} from '../../lib/studio/engine';

const SETTINGS_KEY = 'fs_studio_settings';
const SELECTION_KEY = 'fs_studio_selection';
const DEFAULTS = { template: 'flash', format: 'story', dur: 2.5, intro: true, cta: '', music: 'energique', vol: 80, currency: 'FCFA' };

const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const basePrice = (p) => Number(p.price) || 0;
const promoPrice = (p) => (Number(p.sale_price) > 0 && Number(p.sale_price) < basePrice(p) ? Number(p.sale_price) : basePrice(p));

export default function StudioEditor({ products, storeName, status, onUseVideo, onOpenPro }) {
  const [settings, setSettings] = useState(() => ({ ...DEFAULTS, ...readJSON(SETTINGS_KEY, {}) }));
  const [selection, setSelection] = useState(() => readJSON(SELECTION_KEY, []));
  const [images, setImages] = useState({});
  const [query, setQuery] = useState('');
  const [playing, setPlaying] = useState(true);
  const [sound, setSound] = useState(false);
  const [wantClean, setWantClean] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [customMusic, setCustomMusic] = useState(null); // { name, buffer }
  const [message, setMessage] = useState(null);

  const canvasRef = useRef(null);
  const live = useRef({});
  const clock = useRef({ t0: performance.now(), pausedAt: 0, lastT: 0 });
  const stopAudio = useRef(null);
  const exportingRef = useRef(false);

  const set = (patch) => setSettings((s) => ({ ...s, ...patch }));
  useEffect(() => { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }, [settings]);
  useEffect(() => { localStorage.setItem(SELECTION_KEY, JSON.stringify(selection)); }, [selection]);
  useEffect(() => { loadFonts(); }, []);

  // Produits encore présents dans la boutique
  const byId = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products]);
  const chosen = selection.filter((s) => byId[s.id]);

  // Chargement des photos des produits choisis
  useEffect(() => {
    chosen.forEach(({ id }) => {
      const url = byId[id]?.image_url || byId[id]?.images?.[0];
      if (url && !(id in images)) {
        loadImage(url).then((im) => setImages((m) => ({ ...m, [id]: im })));
      }
    });
  }, [chosen, byId, images]);

  const items = useMemo(() => chosen.map((s) => {
    const p = byId[s.id];
    const promo = s.promo !== '' && s.promo != null ? Number(s.promo) : promoPrice(p);
    return { id: p.id, name: p.name, oldPrice: basePrice(p), newPrice: promo, tag: s.tag || '', img: images[p.id] || null };
  }), [chosen, byId, images]);

  const st = useMemo(() => ({ ...settings, shop: storeName || 'Ma Boutique' }), [settings, storeName]);
  const H = FORMATS[settings.format]?.h || 1920;
  const slides = useMemo(() => buildSlides(items, st), [items, st]);
  const total = slides.length * settings.dur;
  // Sans abonnement : seul le modèle offert est utilisable ; les autres demandent Pro ou 1 crédit.
  const tpl = tplById(settings.template);
  const premium = !tpl.free;
  const isLocked = (t) => !t.free && !status.pro && !(status.credits > 0);
  const locked = isLocked(tpl);
  const clean = status.pro || (status.credits > 0 && (wantClean || premium));

  live.current = { slides, st, H, tpl, watermark: clean ? false : locked ? 'trial' : true, playing, total };

  const currentT = () => {
    const c = clock.current;
    const raw = live.current.playing ? (performance.now() - c.t0) / 1000 : c.pausedAt;
    return live.current.total ? raw % live.current.total : 0;
  };
  const restart = () => { clock.current.t0 = performance.now(); clock.current.pausedAt = 0; };

  // ---------- musique de l'aperçu ----------
  const syncAudio = useRef(() => {});
  syncAudio.current = () => {
    stopAudio.current?.();
    stopAudio.current = null;
    if (!sound || !playing || exportingRef.current || !items.length) return;
    const token = {};
    syncAudio.token = token;
    getTrack(settings.music, customMusic?.buffer).then((buf) => {
      if (!buf || syncAudio.token !== token) return;
      stopAudio.current = playTrack(buf, currentT(), live.current.total, settings.vol / 100, [audioContext().destination]);
    });
  };
  useEffect(() => { syncAudio.current(); }, [sound, playing, settings.music, settings.vol, customMusic, total, settings.template]);
  useEffect(() => () => stopAudio.current?.(), []);
  useEffect(() => { getTrack(settings.music); }, [settings.music]); // prépare la boucle à l'avance

  // Remet l'aperçu au début quand la vidéo change
  useEffect(() => { restart(); setResult(null); }, [total, settings.template, settings.format]);

  // ---------- boucle d'animation ----------
  useEffect(() => {
    let raf;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (exportingRef.current) return;
      const L = live.current;
      const c = canvasRef.current;
      if (!c || !L.slides.length) return;
      const t = currentT();
      if (L.playing && t < clock.current.lastT - 0.5) syncAudio.current(); // la boucle recommence
      clock.current.lastT = t;
      drawAt(c.getContext('2d'), L.tpl, L.slides, t, L.H, L.st, L.watermark);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const togglePlay = () => {
    const c = clock.current;
    if (playing) c.pausedAt = (performance.now() - c.t0) / 1000;
    else c.t0 = performance.now() - c.pausedAt * 1000;
    setPlaying(!playing);
  };

  // ---------- sélection ----------
  const isChosen = (id) => chosen.some((s) => s.id === id);
  const toggle = (id) => {
    if (isChosen(id)) setSelection((l) => l.filter((s) => s.id !== id));
    else if (chosen.length >= MAX_ITEMS) setMessage(`${MAX_ITEMS} produits maximum par vidéo.`);
    else setSelection((l) => [...l.filter((s) => byId[s.id]), { id, promo: '', tag: '' }]);
  };
  const patchSel = (id, patch) => setSelection((l) => l.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const move = (i, d) => setSelection((l) => {
    const a = l.filter((s) => byId[s.id]);
    const j = i + d;
    if (j < 0 || j >= a.length) return a;
    [a[i], a[j]] = [a[j], a[i]];
    return a;
  });

  const filtered = products.filter((p) => p.name?.toLowerCase().includes(query.trim().toLowerCase()));

  // ---------- musique perso ----------
  const onMusicFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 20e6) return setMessage('Fichier trop lourd (20 Mo maximum).');
    try {
      const buffer = await audioContext().decodeAudioData(await f.arrayBuffer());
      setCustomMusic({ name: f.name, buffer });
      set({ music: 'custom' });
      setSound(true);
    } catch {
      setMessage('Impossible de lire ce fichier audio (essayez un MP3).');
    }
  };

  // ---------- export ----------
  const exportVideo = async () => {
    if (!items.length) return setMessage('Choisissez au moins un produit.');
    if (!canRecord()) return setMessage('Votre navigateur ne permet pas de créer la vidéo. Essayez Chrome.');
    if (settings.music === 'custom' && !customMusic) return setMessage('Choisissez votre fichier audio ou une autre musique.');
    if (settings.music !== 'none') audioContext(); // pendant le clic, sinon le son est bloqué
    setMessage(null);
    setResult(null);
    setExporting(true);
    exportingRef.current = true;
    stopAudio.current?.();
    try {
      await loadFonts();
      // Le serveur décide : sans filigrane seulement si Pro actif ou crédit disponible
      const used = await onUseVideo(clean, settings.template, settings.format);
      const allowed = used.clean;
      const trial = !allowed && (used.trial ?? locked);
      const track = await getTrack(settings.music, customMusic?.buffer);
      const L = live.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      const out = await recordVideo({
        canvas,
        total: L.total,
        draw: (t) => drawAt(ctx, L.tpl, L.slides, t, L.H, L.st, allowed ? false : trial ? 'trial' : true),
        track,
        volume: settings.vol / 100,
        monitor: sound,
        onProgress: (x) => setProgress(Math.round(x * 100)),
      });
      const slug = (storeName || 'boutique').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const name = `festisolde-${slug}-${L.tpl.id}.${out.ext}`;
      const file = new File([out.blob], name, { type: out.type });
      setResult({ url: URL.createObjectURL(out.blob), name, ext: out.ext, size: out.blob.size, file, clean: allowed, trial });
    } catch (err) {
      setMessage(err?.message === 'unsupported'
        ? 'Votre navigateur ne permet pas de créer la vidéo. Essayez Chrome.'
        : err?.message || 'La vidéo n\'a pas pu être créée.');
    } finally {
      exportingRef.current = false;
      setExporting(false);
      setProgress(0);
      restart();
      syncAudio.current();
    }
  };

  const share = () => navigator.share({ files: [result.file], title: `Promos ${storeName}` }).catch(() => {});
  const canShare = result && navigator.canShare?.({ files: [result.file] });

  // ---------- rendu ----------
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
      <div className="space-y-6">
        {/* 1. Produits */}
        <Card className="p-5 sm:p-6">
          <SectionTitle action={<span className="text-sm font-bold text-ink-muted">{chosen.length}/{MAX_ITEMS}</span>}>
            <span className="flex items-center gap-2"><Package size={20} className="text-orange-600" /> 1. Produits de la vidéo</span>
          </SectionTitle>

          {chosen.length > 0 && (
            <ol className="mb-5 space-y-2">
              {chosen.map((s, i) => {
                const p = byId[s.id];
                return (
                  <li key={s.id} className="flex items-center gap-3 rounded-2xl border border-stone-100 bg-stone-50 p-2.5">
                    <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-stone-200">
                      {p.image_url && <img src={p.image_url} alt="" className="h-full w-full object-cover" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{p.name}</p>
                      <div className="mt-1 flex flex-wrap gap-2">
                        <label className="flex items-center gap-1 text-xs text-ink-muted">
                          Prix promo
                          <input
                            type="number" min="0" inputMode="numeric"
                            value={s.promo}
                            placeholder={String(promoPrice(p))}
                            onChange={(e) => patchSel(s.id, { promo: e.target.value })}
                            className="w-24 rounded-lg border border-stone-200 bg-white px-2 py-1 text-sm text-ink"
                          />
                        </label>
                        <input
                          value={s.tag}
                          maxLength={28}
                          placeholder="Petit texte (ex. Stock limité)"
                          onChange={(e) => patchSel(s.id, { tag: e.target.value })}
                          className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-sm"
                        />
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">Prix normal : {formatF(basePrice(p))}</p>
                    </div>
                    <div className="flex shrink-0 flex-col">
                      <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded-lg p-1 text-ink-muted hover:bg-white disabled:opacity-30" aria-label="Monter"><ChevronUp size={18} /></button>
                      <button type="button" onClick={() => move(i, 1)} disabled={i === chosen.length - 1} className="rounded-lg p-1 text-ink-muted hover:bg-white disabled:opacity-30" aria-label="Descendre"><ChevronDown size={18} /></button>
                    </div>
                    <button type="button" onClick={() => toggle(s.id)} className="shrink-0 rounded-lg p-1.5 text-ink-muted hover:bg-red-50 hover:text-red-600" aria-label="Retirer">
                      <X size={18} />
                    </button>
                  </li>
                );
              })}
            </ol>
          )}

          {products.length > 6 && (
            <div className="relative mb-3">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un produit" className="shop-input pl-10" />
            </div>
          )}
          <div className="grid max-h-[340px] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
            {filtered.map((p) => {
              const on = isChosen(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggle(p.id)}
                  className={`relative overflow-hidden rounded-2xl border text-left transition ${on ? 'border-orange-500 ring-2 ring-orange-200' : 'border-stone-100 hover:border-stone-300'}`}
                >
                  <span className="block aspect-square bg-stone-100">
                    {p.image_url && <img src={p.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />}
                  </span>
                  <span className="block truncate px-2 pt-1.5 text-xs font-semibold">{p.name}</span>
                  <span className="block px-2 pb-2 text-xs font-bold text-orange-700">{formatF(promoPrice(p))}</span>
                  {on && (
                    <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-orange-600 text-white">
                      <Check size={14} strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        {/* 2. Style */}
        <Card className="p-5 sm:p-6">
          <SectionTitle><span className="flex items-center gap-2"><Palette size={20} className="text-orange-600" /> 2. Style de la pub</span></SectionTitle>
          {!status.pro && (
            <p className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
              <Crown size={16} /> {status.credits > 0
                ? 'Les modèles Pro utilisent 1 crédit (vidéo sans filigrane).'
                : '1 modèle offert. Les modèles Pro s’essaient gratuitement (avec filigrane) et sont inclus dans la formule Pro.'}
              <button type="button" onClick={onOpenPro} className="font-bold text-orange-700 underline">Passer Pro</button>
            </p>
          )}
          <TemplatePicker value={settings.template} onChange={(template) => set({ template })} items={items} settings={st}
            isLocked={isLocked} showFree={!status.pro} />

          <h3 className="mb-3 mt-6 flex items-center gap-2 font-bold"><SlidersHorizontal size={17} className="text-orange-600" /> Réglages</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold">Format
              <select value={settings.format} onChange={(e) => set({ format: e.target.value })} className="shop-input mt-1.5">
                {Object.entries(FORMATS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold">Message final
              <input value={settings.cta} maxLength={40} onChange={(e) => set({ cta: e.target.value })} placeholder="Commandez sur FestiSolde" className="shop-input mt-1.5" />
            </label>
            <label className="block text-sm font-semibold">Durée par produit : {settings.dur} s
              <input type="range" min="1.5" max="5" step="0.5" value={settings.dur} onChange={(e) => set({ dur: Number(e.target.value) })} className="mt-3 w-full accent-orange-600" />
            </label>
            <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold">
              <input type="checkbox" checked={settings.intro} onChange={(e) => set({ intro: e.target.checked })} className="h-4 w-4 accent-orange-600" />
              Slide d'intro « Soldes »
            </label>
          </div>

          <h3 className="mb-3 mt-6 flex items-center gap-2 font-bold"><Music2 size={17} className="text-orange-600" /> Musique de fond</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold">Ambiance
              <select
                value={settings.music}
                onChange={(e) => { set({ music: e.target.value }); if (e.target.value !== 'none') setSound(true); }}
                className="shop-input mt-1.5"
              >
                <option value="none">Pas de musique</option>
                {Music.styles.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                <option value="custom" disabled={!customMusic}>{customMusic ? `Ma musique : ${customMusic.name}` : 'Ma musique (importer ci-dessous)'}</option>
              </select>
            </label>
            <label className="block text-sm font-semibold">Volume : {settings.vol} %
              <input type="range" min="0" max="100" step="5" value={settings.vol} onChange={(e) => set({ vol: Number(e.target.value) })} className="mt-3 w-full accent-orange-600" />
            </label>
          </div>
          <label className="shop-btn-ghost mt-3 cursor-pointer px-4 py-2 text-xs">
            <Upload size={15} /> Importer ma propre musique
            <input type="file" accept="audio/*" hidden onChange={onMusicFile} />
          </label>
          <p className="mt-2 text-xs text-ink-muted">Les ambiances sont créées par FestiSolde : publiez-les partout sans souci de droits d'auteur. Pour votre propre musique, assurez-vous d'avoir le droit de la diffuser.</p>
        </Card>
      </div>

      {/* 3. Aperçu */}
      <Card className="p-5 sm:p-6 lg:sticky lg:top-6">
        <SectionTitle><span className="flex items-center gap-2"><Video size={20} className="text-orange-600" /> 3. Aperçu</span></SectionTitle>
        <div className="relative grid place-items-center overflow-hidden rounded-2xl bg-ink p-3">
          {items.length ? (
            <canvas ref={canvasRef} width={W} height={H} className="block max-h-[60vh] w-auto max-w-full rounded-lg" />
          ) : (
            <div className="flex aspect-[9/16] max-h-[60vh] w-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-stone-400">
              <Package size={30} /> Choisissez des produits pour voir l'aperçu.
            </div>
          )}
          {locked && !exporting && (
            <button type="button" onClick={onOpenPro}
              className="absolute inset-x-3 bottom-3 flex items-center justify-center gap-2 rounded-xl bg-ink/85 px-3 py-2.5 text-sm font-bold text-amber-300 backdrop-blur">
              <Lock size={15} /> Modèle Pro « {tpl.name} » : débloquez-le
            </button>
          )}
          {exporting && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink/60 font-bold text-white">
              <span className="h-4 w-4 animate-pulse rounded-full bg-red-500" />
              Enregistrement… {progress} %
              <span className="h-2 w-2/3 overflow-hidden rounded-full bg-white/25"><span className="block h-full bg-white transition-all" style={{ width: `${progress}%` }} /></span>
            </div>
          )}
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button type="button" onClick={togglePlay} className="shop-btn-ghost px-4 py-2">{playing ? <Pause size={16} /> : <Play size={16} />} {playing ? 'Pause' : 'Lecture'}</button>
          <button type="button" onClick={() => { if (!sound) audioContext(); setSound(!sound); }} className="shop-btn-ghost px-4 py-2">{sound ? <Volume2 size={16} /> : <VolumeX size={16} />} Son</button>
          <span className="ml-auto text-xs text-ink-muted">{items.length ? `${total.toFixed(1)} s` : ''}</span>
        </div>

        {/* Filigrane */}
        <div className="mt-4 rounded-2xl bg-amber-50 p-3 text-sm">
          {status.pro ? (
            <p className="flex items-center gap-2 font-semibold text-amber-900"><Crown size={16} /> Formule Pro jusqu'au {new Date(status.pro_until).toLocaleDateString('fr-FR')} : sans filigrane</p>
          ) : status.credits > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 font-semibold text-amber-900">
                <input type="checkbox" checked={wantClean || premium} disabled={premium} onChange={(e) => setWantClean(e.target.checked)} className="h-4 w-4 accent-orange-600" />
                Sans filigrane (1 crédit · il en reste {status.credits}){premium && ' · obligatoire pour ce modèle'}
              </label>
              <button type="button" onClick={onOpenPro} className="text-xs font-bold text-orange-700 underline">Acheter</button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-amber-900">Version gratuite : la vidéo aura un filigrane.</span>
              <button type="button" onClick={onOpenPro} className="flex items-center gap-1 font-bold text-orange-700"><Crown size={15} /> Retirer le filigrane</button>
            </div>
          )}
        </div>

        {message && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{message}</p>}

        {locked ? (
          <div className="mt-4 space-y-2">
            <button type="button" onClick={onOpenPro} className="shop-btn w-full bg-amber-400 py-4 text-base text-ink hover:bg-amber-300">
              <Crown size={18} /> Débloquer ce modèle avec Pro
            </button>
            <button type="button" onClick={exportVideo} disabled={exporting || !items.length} className="shop-btn-ghost w-full disabled:opacity-50">
              {exporting ? <Loader2 size={16} className="animate-spin" /> : <Video size={16} />} Essayer gratuitement (avec filigrane)
            </button>
          </div>
        ) : (
          <button type="button" onClick={exportVideo} disabled={exporting || !items.length} className="shop-btn-primary mt-4 w-full py-4 text-base disabled:opacity-50">
            {exporting ? <Loader2 size={18} className="animate-spin" /> : <Video size={18} />} Créer la vidéo
          </button>
        )}
        <p className="mt-2 text-center text-xs text-ink-muted">La vidéo est créée sur votre appareil. Gardez cette page ouverte pendant l'enregistrement.</p>

        {result && (
          <div className="mt-4 space-y-2">
            <a href={result.url} download={result.name} className="shop-btn w-full bg-emerald-600 py-4 text-white hover:bg-emerald-700">
              <Download size={18} /> Télécharger ({result.ext.toUpperCase()}, {(result.size / 1e6).toFixed(1)} Mo)
            </a>
            {canShare && (
              <button type="button" onClick={share} className="shop-btn-ghost w-full"><Share2 size={16} /> Partager</button>
            )}
            {result.trial ? (
              <p className="rounded-xl bg-amber-50 p-3 text-center text-sm text-amber-900">
                Version d'essai. Elle vous plaît ?{' '}
                <button type="button" onClick={onOpenPro} className="font-bold text-orange-700 underline">Passez Pro pour l'avoir sans filigrane</button>
              </p>
            ) : !result.clean && <p className="text-center text-xs text-ink-muted">Vidéo avec filigrane.</p>}
          </div>
        )}
      </Card>
    </div>
  );
}
