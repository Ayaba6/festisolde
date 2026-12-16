// Carnet de clients : qui achète, combien, quand — et relance par WhatsApp.
import { useEffect, useMemo, useState } from 'react';
import { Users, Search, MessageCircle, Phone, Send, Download, Heart, Clock, Check, Store as StoreIcon, Megaphone } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { PageHeader, Card, StatCard, PageLoader, EmptyState, Modal, formatF } from '../../components/vendor/ui';
import { buildClients, SEGMENTS, inSegment, RELANCE_TEMPLATES, relanceMessage, clientWhatsappUrl, toVCard } from '../../lib/clients';

const DAY = 86400000;
const ago = (t) => {
  const days = Math.floor((Date.now() - t) / DAY);
  if (days <= 0) return 'aujourd’hui';
  if (days === 1) return 'hier';
  if (days < 60) return `il y a ${days} j`;
  return `il y a ${Math.round(days / 30)} mois`;
};

// Dernières relances envoyées (gardées sur l'appareil du vendeur).
const relanceKey = (storeId) => `fs_relances_${storeId}`;
const loadRelances = (storeId) => { try { return JSON.parse(localStorage.getItem(relanceKey(storeId)) || '{}'); } catch { return {}; } };

export default function Clients() {
  const [store, setStore] = useState(null);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [segment, setSegment] = useState('tous');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState([]);
  const [relancing, setRelancing] = useState(null); // liste de clients
  const [relances, setRelances] = useState({});

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return setLoading(false);
      const { data: s } = await supabase.from('stores').select('id, name, slug').eq('owner_id', user.id).maybeSingle();
      setStore(s);
      if (s) {
        const cols = 'customer_name, customer_phone, total_amount, status, created_at, items';
        const [{ data: orders }, counterRes] = await Promise.all([
          supabase.from('orders').select(`${cols}, customer_city`).eq('store_id', s.id),
          supabase.from('store_sales').select(cols).eq('store_id', s.id),
        ]);
        setClients(buildClients(orders || [], counterRes.error ? [] : counterRes.data || []));
        setRelances(loadRelances(s.id));
      }
      setLoading(false);
    })();
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients.filter((c) => inSegment(c, segment) && (!q || c.name.toLowerCase().includes(q) || c.key.includes(q.replace(/\D/g, '') || '#')));
  }, [clients, segment, query]);

  const markSent = (key) => {
    setRelances((r) => {
      const next = { ...r, [key]: Date.now() };
      try { localStorage.setItem(relanceKey(store.id), JSON.stringify(next)); } catch { /* stockage indisponible */ }
      return next;
    });
  };

  const exportContacts = (list) => {
    const url = URL.createObjectURL(new Blob([toVCard(list, store?.name)], { type: 'text/vcard;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `clients-${store?.slug || 'festisolde'}.vcf` });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (loading) return <PageLoader label="Chargement de vos clients…" />;
  if (!store) return <EmptyState icon={Users} title="Aucune boutique liée à ce compte" text="Contactez le support FestiSolde." />;

  const toggle = (key) => setSelected((l) => (l.includes(key) ? l.filter((k) => k !== key) : [...l, key]));
  const target = selected.length ? clients.filter((c) => selected.includes(c.key)) : visible;
  const fideles = clients.filter((c) => inSegment(c, 'fideles')).length;
  const inactifs = clients.filter((c) => inSegment(c, 'inactifs')).length;

  return (
    <div>
      <PageHeader
        title="Mes clients"
        subtitle="Vos acheteurs en ligne et au comptoir, pour les faire revenir."
        actions={clients.length > 0 && (
          <>
            <button onClick={() => exportContacts(target)} className="shop-btn-ghost"><Download size={18} /> Exporter les contacts</button>
            <button onClick={() => setRelancing(target)} disabled={!target.length} className="shop-btn-primary">
              <Megaphone size={18} /> Relancer {selected.length ? `(${selected.length})` : segment !== 'tous' ? `(${visible.length})` : 'tous'}
            </button>
          </>
        )}
      />

      {clients.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Pas encore de clients"
          text="Chaque commande en ligne et chaque vente au comptoir avec un numéro ajoute un client ici."
        />
      ) : (
        <>
          <div className="mb-6 grid grid-cols-3 gap-3 md:gap-4">
            <StatCard label="Clients" value={clients.length} icon={Users} />
            <StatCard label="Fidèles" value={fideles} hint="2 achats ou plus" icon={Heart} tone="orange" />
            <StatCard label="À relancer" value={inactifs} hint="Rien depuis 30 j" icon={Clock} tone="blue" />
          </div>

          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-2 overflow-x-auto scrollbar-hide">
              {SEGMENTS.map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => { setSegment(key); setSelected([]); }}
                  className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${segment === key ? 'bg-ink text-white' : 'bg-white text-ink-soft ring-1 ring-stone-200 hover:bg-stone-50'}`}
                >
                  {label} <span className="opacity-60">{clients.filter((c) => inSegment(c, key)).length}</span>
                </button>
              ))}
            </div>
            <div className="relative sm:w-72">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nom ou numéro" aria-label="Rechercher un client" className="shop-input py-2.5 pl-10" />
            </div>
          </div>

          {selected.length > 0 && (
            <p className="mb-3 flex items-center justify-between rounded-2xl bg-orange-50 px-4 py-2.5 text-sm font-semibold text-orange-900">
              {selected.length} client{selected.length > 1 ? 's' : ''} sélectionné{selected.length > 1 ? 's' : ''}
              <button onClick={() => setSelected([])} className="font-bold underline">Tout désélectionner</button>
            </p>
          )}

          <Card as="ul" className="divide-y divide-stone-100">
            {visible.map((c) => {
              const on = selected.includes(c.key);
              return (
                <li key={c.key} className="flex items-center gap-3 p-4">
                  <button
                    type="button"
                    onClick={() => toggle(c.key)}
                    aria-pressed={on}
                    aria-label={`Sélectionner ${c.name || c.phone}`}
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold transition ${on ? 'bg-orange-600 text-white' : 'bg-stone-100 text-ink-soft hover:bg-stone-200'}`}
                  >
                    {on ? <Check size={18} /> : (c.name || '?').charAt(0).toUpperCase()}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="truncate font-semibold text-ink">{c.name || 'Client sans nom'}</span>
                      {c.count >= 2 && <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700">Fidèle</span>}
                      {c.counter > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-bold text-ink-soft"><StoreIcon size={11} /> Comptoir</span>}
                    </p>
                    <p className="text-sm text-ink-muted">
                      {c.count} achat{c.count > 1 ? 's' : ''} · {formatF(c.total)} · dernier {ago(c.last)}
                      {c.city ? ` · ${c.city}` : ''}
                    </p>
                    {c.topProducts.length > 0 && <p className="truncate text-xs text-ink-muted">Achète : {c.topProducts.join(', ')}</p>}
                    {relances[c.key] && <p className="text-xs font-semibold text-green-700">Relancé {ago(relances[c.key])}</p>}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <a href={`tel:+${c.key}`} className="rounded-lg p-2.5 text-ink-muted hover:bg-stone-100 hover:text-ink" aria-label={`Appeler ${c.name || c.phone}`}><Phone size={17} /></a>
                    <a href={clientWhatsappUrl(c)} target="_blank" rel="noopener noreferrer" className="rounded-lg p-2.5 text-[#1fb857] hover:bg-green-50" aria-label={`Écrire à ${c.name || c.phone} sur WhatsApp`}><MessageCircle size={17} /></a>
                  </div>
                </li>
              );
            })}
            {visible.length === 0 && <li className="p-8 text-center text-ink-muted">Aucun client ne correspond.</li>}
          </Card>
          <p className="mt-3 text-center text-xs text-ink-muted">Touchez l’initiale d’un client pour le sélectionner.</p>
        </>
      )}

      {relancing && (
        <RelanceModal
          clients={relancing}
          store={store}
          relances={relances}
          onSent={markSent}
          onExport={() => exportContacts(relancing)}
          onClose={() => setRelancing(null)}
        />
      )}
    </div>
  );
}

function RelanceModal({ clients, store, relances, onSent, onExport, onClose }) {
  const [template, setTemplate] = useState(RELANCE_TEMPLATES[0][2]);
  const [sentNow, setSentNow] = useState([]);
  const next = clients.find((c) => !sentNow.includes(c.key));
  const done = sentNow.length;

  const send = (c) => {
    window.open(clientWhatsappUrl(c, relanceMessage(template, c, store)), '_blank', 'noopener');
    setSentNow((l) => (l.includes(c.key) ? l : [...l, c.key]));
    onSent(c.key);
  };

  return (
    <Modal title="Relancer mes clients" subtitle={`${clients.length} client${clients.length > 1 ? 's' : ''} · message personnalisé avec leur prénom`} onClose={onClose} size="max-w-lg">
      <div className="space-y-5 p-6">
        <div className="flex flex-wrap gap-2">
          {RELANCE_TEMPLATES.map(([id, label, text]) => (
            <button
              key={id}
              type="button"
              aria-pressed={template === text}
              onClick={() => setTemplate(text)}
              className={`rounded-full px-3.5 py-2 text-sm font-semibold transition ${template === text ? 'bg-ink text-white' : 'bg-white text-ink-soft ring-1 ring-stone-200 hover:bg-stone-50'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-ink">Message</span>
          <textarea className="shop-input h-28 resize-none text-sm" value={template} onChange={(e) => setTemplate(e.target.value)} />
          <span className="mt-1 block text-xs text-ink-muted">{'{prenom}'}, {'{boutique}'} et {'{lien}'} sont remplacés automatiquement.</span>
        </label>
        {clients[0] && (
          <div className="rounded-2xl bg-[#e7fce3] p-3 text-sm text-ink">
            <p className="mb-1 text-xs font-bold text-green-800">Aperçu pour {clients[0].name || 'le premier client'}</p>
            <p className="whitespace-pre-line">{relanceMessage(template, clients[0], store)}</p>
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-semibold text-ink">Envoyés : {done}/{clients.length}</span>
            {next && <span className="text-ink-muted">Un appui par client</span>}
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full bg-[#25D366] transition-all" style={{ width: `${(done / clients.length) * 100}%` }} />
          </div>
        </div>

        {next ? (
          <button onClick={() => send(next)} className="shop-btn w-full bg-[#25D366] py-3.5 text-white hover:bg-[#1fb857]">
            <Send size={18} /> Envoyer à {next.name || next.phone}
          </button>
        ) : (
          <p className="rounded-2xl bg-green-50 py-3 text-center font-bold text-green-800">Tous vos clients ont été relancés ✓</p>
        )}

        <ul className="max-h-48 divide-y divide-stone-100 overflow-y-auto rounded-2xl border border-stone-100">
          {clients.map((c) => {
            const sent = sentNow.includes(c.key);
            return (
              <li key={c.key} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-semibold text-ink">{c.name || c.phone}</span>
                  {relances[c.key] && !sent && <span className="ml-2 text-xs text-ink-muted">déjà relancé</span>}
                </span>
                {sent ? (
                  <span className="flex items-center gap-1 text-xs font-bold text-green-700"><Check size={14} /> Envoyé</span>
                ) : (
                  <button onClick={() => send(c)} className="rounded-lg px-2 py-1 text-xs font-bold text-[#1fb857] hover:bg-green-50">Envoyer</button>
                )}
              </li>
            );
          })}
        </ul>

        <p className="rounded-2xl bg-stone-50 px-4 py-3 text-xs text-ink-muted">
          WhatsApp ne permet pas l’envoi groupé automatique depuis un site. Pour écrire à tous d’un coup :{' '}
          <button onClick={onExport} className="font-bold text-orange-600 underline">exportez les contacts</button>, importez-les dans votre téléphone,
          puis créez une « liste de diffusion » dans WhatsApp.
        </p>
      </div>
    </Modal>
  );
}
