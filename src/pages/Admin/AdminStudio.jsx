// Studio pub : validation des demandes (après réception du dépôt Mobile Money) et chiffres.
import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clapperboard, Check, X, Loader2, Crown, Video, Wallet, ChevronRight } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { PageHeader, Card, EmptyState, PageLoader, StatusBadge, StatCard, formatF } from '../../components/vendor/ui';

const StudioVideosModal = lazy(() => import('../../components/studio/StudioVideosModal'));

const TABS = [['en_attente', 'À valider'], ['valide', 'Validées'], ['rejete', 'Refusées']];

const describe = (r) => (r.plan === 'pro'
  ? `Formule Pro · ${30 * r.quantity} jours`
  : `${r.quantity} vidéo${r.quantity > 1 ? 's' : ''} sans filigrane`);

export default function AdminStudio() {
  const [rows, setRows] = useState(null);
  const [stats, setStats] = useState(null);
  const [tab, setTab] = useState('en_attente');
  const [busy, setBusy] = useState(null);
  const [showVideos, setShowVideos] = useState(false);

  const load = useCallback(async () => {
    const [{ data }, { data: s }] = await Promise.all([
      supabase.from('studio_requests').select('*, stores(id, name, whatsapp_number)').order('created_at', { ascending: false }).limit(300),
      supabase.rpc('admin_studio_stats'),
    ]);
    setRows(data || []);
    setStats(s);
  }, []);

  useEffect(() => {
    load();
    const channel = supabase
      .channel('admin_studio_page')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_requests' }, load)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load]);

  const decide = async (r, decision) => {
    const msg = decision === 'valide'
      ? `Avez-vous bien reçu ${formatF(r.amount)} de ${r.stores?.name} ?\n\nValider active : ${describe(r)}.`
      : `Refuser la demande de ${r.stores?.name} (${formatF(r.amount)}) ?`;
    if (!window.confirm(msg)) return;
    setBusy(r.id);
    const { error } = await supabase.rpc('admin_studio_decide', { p_id: r.id, p_decision: decision });
    setBusy(null);
    if (error) return window.alert(error.message);
    load();
  };

  const notify = (r) => {
    const phone = String(r.stores?.whatsapp_number || '').replace(/\D/g, '');
    const text = `Bonjour ${r.stores?.name} ! Votre paiement est bien reçu : ${describe(r).toLowerCase()} est activé(e) sur le Studio pub FestiSolde. ` +
      'Ouvrez « Studio pub » dans votre espace vendeur pour créer vos vidéos sans filigrane.';
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  };

  if (!rows) return <PageLoader />;
  const shown = rows.filter((r) => r.status === tab);

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Studio pub"
        subtitle={stats?.pending ? `${stats.pending} demande${stats.pending > 1 ? 's' : ''} à valider` : 'Aucune demande en attente'}
      />

      {stats && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Ce mois-ci" value={formatF(stats.revenue_month)} icon={Wallet} tone="green" />
          <StatCard label="Total encaissé" value={formatF(stats.revenue_total)} icon={Wallet} />
          <StatCard label="Abonnés Pro actifs" value={stats.pro_active} icon={Crown} tone="orange" />
          <button type="button" onClick={() => setShowVideos(true)} className="group rounded-3xl text-left transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-orange-500">
            <StatCard label="Vidéos créées" value={stats.videos_made} icon={Video} tone="blue" hint={<span className="inline-flex items-center gap-0.5 font-semibold text-sky-700 group-hover:underline">Voir le détail <ChevronRight size={14} /></span>} />
          </button>
        </div>
      )}

      <div className="mb-6 flex rounded-full bg-white p-1 ring-1 ring-stone-200 sm:w-fit" role="tablist">
        {TABS.map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`flex-1 rounded-full px-4 py-2 text-sm font-bold sm:flex-none ${tab === k ? 'bg-ink text-white' : 'text-ink-muted'}`}
          >
            {l} <span className="opacity-60">{rows.filter((r) => r.status === k).length}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={Clapperboard} title="Rien ici" text={tab === 'en_attente' ? 'Aucune demande à valider.' : 'Aucune demande dans cette liste.'} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((r) => (
            <Card key={r.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link to={`/admin/boutiques/${r.stores?.id}`} className="block truncate font-bold hover:text-orange-700">{r.stores?.name || 'Boutique supprimée'}</Link>
                  <p className="text-xs text-ink-muted">
                    {new Date(r.created_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    {' · Réf. '}{String(r.id).slice(0, 8).toUpperCase()}
                  </p>
                </div>
                <StatusBadge status={r.status} />
                {r.paid_online && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700">Payé en ligne</span>}
              </div>

              <div className="mt-4 rounded-2xl bg-orange-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-orange-800">À recevoir</p>
                <p className="text-2xl font-extrabold text-orange-900">{formatF(r.amount)}</p>
                <p className="flex items-center gap-1.5 text-sm text-orange-900/80">{r.plan === 'pro' && <Crown size={14} />} {describe(r)}</p>
              </div>

              {r.status === 'en_attente' && (
                <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
                  <button onClick={() => decide(r, 'valide')} disabled={busy === r.id} className="shop-btn bg-emerald-600 text-sm text-white">
                    {busy === r.id ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Paiement reçu : activer
                  </button>
                  <button onClick={() => decide(r, 'rejete')} disabled={busy === r.id} className="shop-btn text-sm text-red-700 ring-1 ring-red-200" aria-label="Refuser la demande">
                    <X size={16} />
                  </button>
                </div>
              )}
              {r.status === 'valide' && r.stores?.whatsapp_number && (
                <a href={notify(r)} target="_blank" rel="noopener noreferrer" className="mt-4 block text-center text-sm font-bold text-green-700 underline">
                  Prévenir le vendeur sur WhatsApp
                </a>
              )}
            </Card>
          ))}
        </div>
      )}

      {showVideos && (
        <Suspense fallback={null}>
          <StudioVideosModal onClose={() => setShowVideos(false)} />
        </Suspense>
      )}
    </div>
  );
}
