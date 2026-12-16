// Admin : détail des vidéos créées (modèles les plus utilisés, formats, boutiques, dernières vidéos).
// Chargé à la demande : le moteur de rendu n'alourdit pas le reste de l'admin.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Crown, Palette, Store, Clock, RectangleVertical } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { Modal } from '../vendor/ui';
import { TEMPLATES, FORMATS, W, drawAt, loadFonts } from '../../lib/studio/engine';

const SAMPLE = [{ type: 'item', item: { id: 's', name: 'Votre produit', oldPrice: 20000, newPrice: 12000, tag: '', img: null }, num: 1, count: 1 }];
const tplName = (id) => TEMPLATES.find((t) => t.id === id)?.name || id;
const fmtName = (id) => FORMATS[id]?.label || id;
const when = (d) => new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function TemplateThumb({ id }) {
  const ref = useRef(null);
  useEffect(() => {
    const tpl = TEMPLATES.find((t) => t.id === id);
    const c = ref.current;
    if (!tpl || !c) return;
    const draw = () => {
      const ctx = c.getContext('2d');
      ctx.setTransform(c.width / W, 0, 0, c.width / W, 0, 0);
      drawAt(ctx, tpl, SAMPLE, 1.6, 1920, { dur: 2.5, shop: 'FestiSolde', currency: 'FCFA', cta: '' });
    };
    draw();
    loadFonts().then(draw);
  }, [id]);
  return <canvas ref={ref} width={120} height={214} className="h-[86px] w-12 shrink-0 rounded-lg bg-ink" />;
}

function Bar({ value, max }) {
  return (
    <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-stone-100">
      <span className="block h-full rounded-full bg-orange-500" style={{ width: `${max ? Math.max(4, (value / max) * 100) : 0}%` }} />
    </span>
  );
}

export default function StudioVideosModal({ onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    supabase.rpc('admin_studio_videos').then(({ data: d, error: e }) => {
      if (e) setError(e.code === 'PGRST202'
        ? 'Exécutez la migration 20261217000000_studio_videos.sql dans Supabase pour voir ce détail.'
        : e.message);
      else setData(d);
    });
  }, []);

  const maxTpl = data?.templates?.[0]?.count || 0;
  const maxStore = data?.stores?.[0]?.count || 0;

  return (
    <Modal title="Vidéos créées" subtitle="Ce que les vendeurs fabriquent avec le Studio" onClose={onClose} size="max-w-2xl">
      <div className="space-y-6 p-6">
        {error && <p className="rounded-xl bg-amber-50 p-4 text-sm font-semibold text-amber-900">{error}</p>}
        {!data && !error && <p className="flex items-center justify-center gap-2 py-10 text-ink-muted"><Loader2 size={18} className="animate-spin" /> Chargement…</p>}

        {data && (
          <>
            <div className="grid grid-cols-3 gap-3 text-center">
              {[['Au total', data.total], ['30 derniers jours', data.last_30d], ['Sans filigrane', data.clean]].map(([l, v]) => (
                <div key={l} className="rounded-2xl bg-stone-50 p-3">
                  <p className="text-2xl font-extrabold">{v}</p>
                  <p className="text-xs font-semibold text-ink-muted">{l}</p>
                </div>
              ))}
            </div>
            {data.total > data.tracked && (
              <p className="text-xs text-ink-muted">{data.total - data.tracked} vidéo(s) créée(s) avant la mise en place du suivi ne figurent pas dans le détail.</p>
            )}

            <section>
              <h3 className="mb-3 flex items-center gap-2 font-bold"><Palette size={17} className="text-orange-600" /> Modèles les plus utilisés</h3>
              {data.templates.length === 0 ? (
                <p className="text-sm text-ink-muted">Aucune vidéo pour l'instant.</p>
              ) : (
                <ol className="space-y-2">
                  {data.templates.map((t, i) => (
                    <li key={t.template} className="flex items-center gap-3 rounded-2xl border border-stone-100 p-2.5">
                      <span className="w-5 text-center text-sm font-extrabold text-ink-muted">{i + 1}</span>
                      <TemplateThumb id={t.template} />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center justify-between gap-2 text-sm">
                          <b className="truncate">{tplName(t.template)}</b>
                          <span className="shrink-0 font-bold">{t.count} <span className="font-normal text-ink-muted">vidéo{t.count > 1 ? 's' : ''}</span></span>
                        </p>
                        <Bar value={t.count} max={maxTpl} />
                        <p className="mt-1 text-xs text-ink-muted">{t.last_30d} ces 30 derniers jours</p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {data.formats.length > 0 && (
              <section>
                <h3 className="mb-3 flex items-center gap-2 font-bold"><RectangleVertical size={17} className="text-orange-600" /> Formats</h3>
                <div className="flex flex-wrap gap-2">
                  {data.formats.map((f) => (
                    <span key={f.format} className="rounded-full bg-stone-100 px-3 py-1.5 text-sm"><b>{f.count}</b> · {fmtName(f.format)}</span>
                  ))}
                </div>
              </section>
            )}

            {data.stores.length > 0 && (
              <section>
                <h3 className="mb-3 flex items-center gap-2 font-bold"><Store size={17} className="text-orange-600" /> Boutiques les plus actives</h3>
                <ol className="space-y-2.5">
                  {data.stores.map((s) => (
                    <li key={s.store_id}>
                      <p className="flex items-center justify-between gap-2 text-sm">
                        <Link to={`/admin/boutiques/${s.store_id}`} onClick={onClose} className="truncate font-bold hover:text-orange-700">{s.name}</Link>
                        <span className="shrink-0"><b>{s.count}</b> <span className="text-ink-muted">· dernière le {when(s.last_at)}</span></span>
                      </p>
                      <Bar value={s.count} max={maxStore} />
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {data.recent.length > 0 && (
              <section>
                <h3 className="mb-3 flex items-center gap-2 font-bold"><Clock size={17} className="text-orange-600" /> Dernières vidéos</h3>
                <ul className="divide-y divide-stone-100 text-sm">
                  {data.recent.map((r, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <b className="block truncate">{r.store_name}</b>
                        <span className="text-xs text-ink-muted">{tplName(r.template)} · {fmtName(r.format)}</span>
                      </span>
                      <span className="shrink-0 text-right text-xs text-ink-muted">
                        {r.clean ? <span className="inline-flex items-center gap-1 font-bold text-amber-700"><Crown size={12} /> Sans filigrane</span> : 'Avec filigrane'}
                        <br />{when(r.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
