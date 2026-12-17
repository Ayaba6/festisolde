// Studio pub : le vendeur crée ses vidéos promo et ses affiches à partir de ses produits.
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Crown, Package, Video, Image as ImageIcon, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { PageHeader, PageLoader, EmptyState } from '../../components/vendor/ui';
import StudioEditor from '../../components/studio/StudioEditor';
import PosterEditor from '../../components/studio/PosterEditor';
import StudioProModal from '../../components/studio/StudioProModal';
import { WelcomeGift, LaunchOffer } from '../../components/studio/StudioOffers';

export default function Studio() {
  const [store, setStore] = useState(null);
  const [products, setProducts] = useState(null);
  const [status, setStatus] = useState({ credits: 0, pro: false, pending: [] });
  const [showPro, setShowPro] = useState(false);
  const [tab, setTab] = useState(() => localStorage.getItem('fs_studio_tab') || 'video');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [gift, setGift] = useState(false);
  const [params, setParams] = useSearchParams();

  const refreshStatus = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('studio_status');
    if (!e && data) {
      setStatus(data);
      if (data.welcome) setGift(true); // cadeau attribué à l'instant
    }
  }, []);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: s } = await supabase.from('stores').select('id, name, logo_url, whatsapp_number').eq('owner_id', user.id).maybeSingle();
      setStore(s);
      if (!s) { setProducts([]); return; }
      const { data: p, error: e } = await supabase
        .from('products')
        .select('id, name, price, sale_price, image_url, images')
        .eq('store_id', s.id)
        .order('created_at', { ascending: false });
      if (e) setError(e.message);
      setProducts(p || []);
      refreshStatus();
    })();
  }, [refreshStatus]);

  // Retour de LigdiCash : on vérifie le paiement auprès du serveur avant d'annoncer quoi que ce soit.
  useEffect(() => {
    const pid = params.get('pid');
    if (!pid) return;
    const cancelled = params.get('annule') === '1';
    setParams({}, { replace: true });
    (async () => {
      const { data } = await supabase.functions.invoke('ligdicash-verify', { body: { payment_id: pid } });
      if (data?.status === 'completed') {
        setNotice({ ok: true, text: data.studio?.plan === 'pro'
          ? 'Paiement reçu : votre formule Pro est active. Vidéos et affiches sans filigrane !'
          : 'Paiement reçu : vos vidéos sans filigrane sont disponibles.' });
      } else if (cancelled || data?.status === 'notcompleted') {
        setNotice({ ok: false, text: 'Le paiement n’a pas abouti. Vous pouvez réessayer depuis le bouton Pro.' });
      } else {
        setNotice({ ok: false, text: 'Paiement en cours de confirmation. Vos droits s’activeront dans quelques minutes.' });
      }
      refreshStatus();
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Validation par l'admin : les droits se mettent à jour quand le vendeur revient sur l'onglet
  useEffect(() => {
    const onFocus = () => refreshStatus();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshStatus]);

  const consumeVideo = async (clean, template, format) => {
    let { data, error: e } = await supabase.rpc('studio_use_video', { p_clean: clean, p_template: template, p_format: format });
    // Base pas encore mise à jour (migration studio_videos non exécutée) : ancienne version de la fonction
    if (e?.code === 'PGRST202') ({ data, error: e } = await supabase.rpc('studio_use_video', { p_clean: clean }));
    if (e) throw new Error(/Pro/.test(e.message || '') ? e.message : 'Connexion impossible : vérifiez votre internet et réessayez.');
    setStatus((s) => ({ ...s, credits: data.credits, pro: data.pro }));
    return data;
  };

  const request = async (plan, quantity) => {
    const { data, error: e } = await supabase.rpc('studio_request', { p_plan: plan, p_quantity: quantity });
    if (e) throw new Error(e.message);
    refreshStatus();
    return data;
  };

  // Paiement en ligne d'une demande : redirection vers la page LigdiCash.
  const payOnline = async (requestId) => {
    const { data, error: e } = await supabase.functions.invoke('studio-pay', { body: { request_id: requestId } });
    if (e || !data?.payment_url) {
      let message = data?.error;
      try { message = message || (await e?.context?.json())?.error; } catch { /* réponse illisible */ }
      throw new Error(message || 'Le paiement en ligne est indisponible. Finalisez sur WhatsApp.');
    }
    window.location.href = data.payment_url;
  };

  if (!products) return <PageLoader label="Ouverture du Studio…" />;

  const chip = status.pro ? 'Pro' : status.credits ? `${status.credits} crédit${status.credits > 1 ? 's' : ''}` : 'Gratuit';

  return (
    <div>
      <PageHeader
        eyebrow="Booster mes ventes"
        title="Studio pub"
        subtitle="Créez en 1 minute vidéos et affiches promo pour WhatsApp, TikTok, Facebook ou à imprimer."
        actions={
          <button type="button" onClick={() => setShowPro(true)} className={`shop-btn px-5 py-2.5 ${status.pro || status.credits ? 'bg-amber-400 text-ink hover:bg-amber-300' : 'bg-amber-50 text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100'}`}>
            <Crown size={16} /> {chip}
          </button>
        }
      />
      {error && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {gift && <WelcomeGift onClose={() => setGift(false)} />}
      <LaunchOffer status={status} onOpenPro={() => setShowPro(true)} />
      {notice && (
        <div role="status" className={`mb-4 flex items-start gap-2 rounded-xl p-3 text-sm font-semibold ${notice.ok ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-900'}`}>
          {notice.ok ? <CheckCircle2 size={18} className="shrink-0" /> : <AlertCircle size={18} className="shrink-0" />}
          <span className="flex-1">{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Fermer"><X size={16} /></button>
        </div>
      )}

      <div className="mb-6 flex rounded-full bg-white p-1 ring-1 ring-stone-200 sm:w-fit" role="tablist">
        {[['video', 'Vidéos', Video], ['affiches', 'Affiches', ImageIcon]].map(([k, l, Icon]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k}
            onClick={() => { setTab(k); localStorage.setItem('fs_studio_tab', k); }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold sm:flex-none ${tab === k ? 'bg-ink text-white' : 'text-ink-muted'}`}>
            <Icon size={16} /> {l}
          </button>
        ))}
      </div>

      {store && tab === 'affiches' ? (
        <PosterEditor products={products} store={store} isPro={!!status.pro} onOpenPro={() => setShowPro(true)} />
      ) : !store || products.length === 0 ? (
        <EmptyState
          icon={Package}
          title={store ? 'Aucun produit pour l\'instant' : 'Créez d\'abord votre boutique'}
          text="Le Studio utilise les photos et les prix de vos produits pour fabriquer la vidéo."
          action={<Link to="/products-manage" className="shop-btn-primary">Ajouter un produit</Link>}
        />
      ) : (
        <StudioEditor
          products={products}
          storeName={store.name}
          status={status}
          onUseVideo={consumeVideo}
          onOpenPro={() => setShowPro(true)}
        />
      )}

      {showPro && (
        <StudioProModal status={status} storeName={store?.name} onClose={() => setShowPro(false)} onRequest={request} onPay={payOnline} />
      )}
    </div>
  );
}
