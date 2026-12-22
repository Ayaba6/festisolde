// Admin : retraits des affiliés, commissions dues par les vendeurs, liste des affiliés.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Handshake, Check, X, MessageCircle, Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { cleanPhone } from '../../lib/whatsapp';
import { PageHeader, Card, EmptyState, PageLoader, StatusBadge, formatF } from '../../components/vendor/ui';

const TABS = [['payouts', 'Retraits'], ['dues', 'À encaisser'], ['affiliates', 'Affiliés']];
const dateFR = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

export default function AdminAffiliates() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('payouts');
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    const { data: d, error: e } = await supabase.rpc('admin_affiliates');
    if (e) setError(e.message);
    else setData(d);
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (key, question, rpc, args) => {
    if (!window.confirm(question)) return;
    setBusy(key);
    const { error: e } = await supabase.rpc(rpc, args);
    setBusy(null);
    if (e) window.alert(e.message);
    load();
  };

  if (error) return <EmptyState icon={Handshake} title="Affiliation non disponible" text={`Exécutez la migration 20261229000000_affiliation.sql. (${error})`} />;
  if (!data) return <PageLoader />;

  const waiting = data.payouts.filter((p) => p.status === 'en_cours');
  const total = data.dues.reduce((n, d) => n + Number(d.amount), 0);
  const counts = { payouts: waiting.length, dues: data.dues.length, affiliates: data.affiliates.length };

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Affiliés"
        subtitle={`${formatF(waiting.reduce((n, p) => n + p.amount, 0))} à verser · ${formatF(total)} à encaisser auprès des vendeurs`}
      />

      <div className="mb-6 flex rounded-full bg-white p-1 ring-1 ring-stone-200 sm:w-fit" role="tablist">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`flex-1 whitespace-nowrap rounded-full px-3 py-2 text-sm font-bold sm:flex-none sm:px-4 ${tab === k ? 'bg-ink text-white' : 'text-ink-muted'}`}>
            {l} <span className="opacity-60">{counts[k]}</span>
          </button>
        ))}
      </div>

      {data[tab].length === 0 && <EmptyState icon={Handshake} title="Rien ici pour l’instant" />}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {tab === 'payouts' && data.payouts.map((p) => (
          <Card key={p.id} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="truncate font-bold">{p.name}</p><p className="text-xs text-ink-muted">{p.code} · {dateFR(p.created_at)}</p></div>
              <StatusBadge status={p.status} />
            </div>
            <p className="mt-3 text-2xl font-extrabold">{formatF(p.amount)}</p>
            <p className="text-sm text-ink-muted">{p.method} · <b className="select-all text-ink">{p.phone}</b></p>
            {p.status === 'en_cours' && (
              <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
                <button disabled={busy === p.id} className="shop-btn bg-emerald-700 text-sm text-white"
                  onClick={() => run(p.id, `Avez-vous bien envoyé ${formatF(p.amount)} à ${p.name} (${p.method} ${p.phone}) ?\n\nConfirmer marque le retrait comme payé.`, 'admin_affiliate_payout', { p_id: p.id, p_decision: 'valide' })}>
                  {busy === p.id ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Marquer comme payé
                </button>
                <button disabled={busy === p.id} className="shop-btn text-sm text-red-700 ring-1 ring-red-200" aria-label="Refuser le retrait"
                  onClick={() => run(p.id, `Refuser ce retrait ? ${formatF(p.amount)} seront rendus à ${p.name}.`, 'admin_affiliate_payout', { p_id: p.id, p_decision: 'rejete' })}>
                  <X size={16} />
                </button>
              </div>
            )}
          </Card>
        ))}

        {tab === 'dues' && data.dues.map((d) => {
          const phone = cleanPhone(d.whatsapp_number);
          const msg = `Bonjour ${d.name}, vous avez ${formatF(d.amount)} de commissions d’affiliation à régler à FestiSolde (${d.sales} vente${d.sales > 1 ? 's' : ''} livrée${d.sales > 1 ? 's' : ''}). Merci !`;
          return (
            <Card key={d.store_id} className="p-5">
              <Link to={`/admin/boutiques/${d.store_id}`} className="block truncate font-bold hover:text-orange-700">{d.name}</Link>
              <p className="mt-2 text-2xl font-extrabold">{formatF(d.amount)}</p>
              <p className={`text-sm ${d.overdue ? 'font-bold text-red-700' : 'text-ink-muted'}`}>{d.sales} vente{d.sales > 1 ? 's' : ''} · dû depuis le {dateFR(d.since)}{d.overdue ? ' · en retard' : ''}</p>
              <div className="mt-4 flex gap-2">
                <button disabled={busy === d.store_id} className="shop-btn flex-1 bg-emerald-700 text-sm text-white"
                  onClick={() => run(d.store_id, `Avez-vous bien reçu ${formatF(d.amount)} de ${d.name} ?\n\nLes affiliés pourront retirer cet argent.`, 'admin_affiliate_collect', { p_store: d.store_id, p_amount: Number(d.amount) })}>
                  {busy === d.store_id ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Reçu
                </button>
                {phone && <a href={`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer" className="shop-btn bg-[#25d366] text-sm text-ink"><MessageCircle size={16} /> Relancer</a>}
              </div>
            </Card>
          );
        })}

        {tab === 'affiliates' && data.affiliates.map((a) => (
          <Card key={a.user_id} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="truncate font-bold">{a.name}</p><p className="text-sm text-ink-muted">{a.code} · {a.phone} · depuis le {dateFR(a.created_at)}</p></div>
              {a.blocked && <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700">Suspendu</span>}
            </div>
            <p className="mt-3 text-sm">{a.sales} vente{a.sales > 1 ? 's' : ''} · {a.stores} boutique{a.stores > 1 ? 's' : ''} · gagné {formatF(a.earned)} · solde <b>{formatF(a.balance)}</b></p>
            <button disabled={busy === a.user_id} className="mt-3 text-sm font-bold text-ink-muted underline hover:text-ink"
              onClick={() => run(a.user_id, a.blocked ? `Réactiver ${a.name} ?` : `Suspendre ${a.name} ? Ses liens ne rapportent plus et ses retraits sont bloqués.`, 'admin_affiliate_block', { p_user: a.user_id, p_blocked: !a.blocked })}>
              {a.blocked ? 'Réactiver' : 'Suspendre'}
            </button>
          </Card>
        ))}
      </div>
    </div>
  );
}
