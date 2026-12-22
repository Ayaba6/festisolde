// Espace affilié : présentation et inscription, puis liens à partager, gains et retraits.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Share2, Wallet, Truck, Copy, Check, MessageCircle, Search, Loader2, MailCheck, Store, LogOut } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { whatsappShareUrl } from '../lib/share';
import { productRefLink, storeRefLink, COMMISSION_STATUS } from '../lib/affiliate';
import { Card, SectionTitle, StatCard, PageLoader, StatusBadge, Field, formatF } from '../components/vendor/ui';

const METHODS = ['Orange Money', 'Moov Money', 'Wave'];
const dateFR = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

export default function Affiliation({ user }) {
  const [status, setStatus] = useState(undefined); // undefined = chargement, null = pas encore affilié
  const [error, setError] = useState('');

  useEffect(() => { document.title = 'Affiliation — FestiSolde'; }, []);

  const load = useCallback(async () => {
    setError('');
    if (!user) return setStatus(null);
    let { data, error: e } = await supabase.rpc('affiliate_status');
    // Inscription faite depuis cette page : l'espace s'ouvre dès la première connexion.
    const m = user.user_metadata;
    if (!e && !data && m?.affiliate) {
      ({ error: e } = await supabase.rpc('affiliate_join', { p_name: m.name, p_phone: m.phone }));
      if (!e) ({ data, error: e } = await supabase.rpc('affiliate_status'));
    }
    if (e) setError(e.message);
    setStatus(data || null);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  if (status === undefined) return <PageLoader />;
  return status ? <Space status={status} reload={load} /> : <Landing user={user} loadError={error} onJoined={load} />;
}

// ---------------------------------------------------------------- Présentation

function Landing({ user, loadError, onJoined }) {
  const [products, setProducts] = useState([]);
  useEffect(() => { supabase.rpc('affiliate_products').then(({ data }) => setProducts((data || []).slice(0, 4))); }, []);

  return (
    <div className="shop-container py-10 md:py-16">
      <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
        <div>
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight md:text-5xl">Partagez un article.<br />Gagnez à chaque vente.</h1>
          <p className="mt-4 max-w-lg text-lg text-ink-muted">Pas de stock, pas d’argent à avancer. Vous partagez votre lien sur WhatsApp, Facebook ou TikTok, le vendeur livre, vous touchez votre commission.</p>

          <ul className="mt-8 space-y-5">
            {[
              [Share2, 'Des articles à promouvoir', 'Chaque vendeur fixe son pourcentage, jusqu’à 50 %. Vous voyez votre gain avant de partager.'],
              [Store, 'Des boutiques à parrainer', '30 % du prix d’un an sur les abonnements que prend la boutique pendant sa première année.'],
              [Truck, 'Payé sur les ventes livrées', 'La commission est gagnée quand la commande est livrée et la commission encaissée. Votre lien compte pendant 30 jours.'],
              [Wallet, 'Retrait dès 2 000 F', 'Sur Orange Money, Moov Money ou Wave.'],
            ].map(([Icon, title, text]) => (
              <li key={title} className="flex gap-4">
                <Icon size={22} className="mt-0.5 shrink-0 text-orange-600" aria-hidden="true" />
                <div><p className="font-bold">{title}</p><p className="text-ink-muted">{text}</p></div>
              </li>
            ))}
          </ul>
          <p className="mt-6 max-w-lg text-sm text-ink-muted">Vos propres achats et votre propre boutique ne donnent pas droit à une commission. Un compte qui triche est suspendu.</p>
        </div>

        <Card className="h-fit p-6 md:p-8"><JoinForm user={user} loadError={loadError} onJoined={onJoined} /></Card>
      </div>

      {products.length > 0 && (
        <div className="mt-14">
          <SectionTitle>Quelques articles à partager</SectionTitle>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {products.map((p) => (
              <Link key={p.id} to={`/produit/${p.id}`} className="block">
                <span className="block aspect-square overflow-hidden rounded-2xl bg-stone-100">{p.image && <img src={p.image} alt="" loading="lazy" className="h-full w-full object-cover" />}</span>
                <span className="mt-2 block truncate font-semibold">{p.name}</span>
                <span className="block text-sm font-bold text-green-700">{formatF(p.gain)} pour vous</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function JoinForm({ user, loadError, onJoined }) {
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const set = (k) => (e) => setF((v) => ({ ...v, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    if (f.phone.replace(/\D/g, '').length < 8) {
      setBusy(false);
      return setError('Indiquez un numéro à 8 chiffres.');
    }
    if (user) {
      const { error: err } = await supabase.rpc('affiliate_join', { p_name: f.name, p_phone: f.phone });
      setBusy(false);
      return err ? setError(err.message) : onJoined();
    }
    // Compte sans boutique : pas de store_name dans les métadonnées.
    const { data, error: err } = await supabase.auth.signUp({
      email: f.email.trim(),
      password: f.password,
      options: { data: { affiliate: true, name: f.name.trim(), phone: f.phone.trim() }, emailRedirectTo: `${window.location.origin}/affiliation` },
    });
    setBusy(false);
    if (err) return setError(err.message.includes('already registered') ? 'Un compte existe déjà avec cette adresse. Connectez-vous.' : err.message);
    if (!data.session) setSentTo(f.email.trim()); // sinon App reçoit la session et cette page se recharge
  };

  if (sentTo) {
    return (
      <div className="text-center">
        <MailCheck size={36} className="mx-auto text-green-700" />
        <h2 className="mt-4 text-xl font-extrabold">Vérifiez vos e-mails</h2>
        <p className="mt-2 text-ink-muted">Cliquez sur le lien envoyé à <b className="text-ink">{sentTo}</b>, puis connectez-vous. Regardez aussi dans les spams.</p>
        <Link to="/auth" className="shop-btn-dark mt-6 w-full py-3.5">Aller à la connexion</Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <h2 className="text-2xl font-extrabold tracking-tight">Devenir affilié</h2>
      <Field label="Nom et prénom"><input className="shop-input" autoComplete="name" required minLength={2} maxLength={60} value={f.name} onChange={set('name')} /></Field>
      <Field label="Numéro Mobile Money"><input className="shop-input" type="tel" autoComplete="tel" required value={f.phone} onChange={set('phone')} placeholder="70 00 00 00" /></Field>
      {!user && (
        <>
          <Field label="Adresse e-mail"><input className="shop-input" type="email" autoComplete="email" required value={f.email} onChange={set('email')} /></Field>
          <Field label="Mot de passe" hint="(8 caractères minimum)"><input className="shop-input" type="password" autoComplete="new-password" required minLength={8} value={f.password} onChange={set('password')} /></Field>
        </>
      )}
      {(error || loadError) && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700" role="alert">{error || loadError}</p>}
      <button type="submit" disabled={busy} className="shop-btn-primary w-full py-3.5">{busy ? <Loader2 size={20} className="animate-spin" /> : 'Commencer à gagner'}</button>
      {!user && (
        <>
          <p className="text-center text-sm text-ink-muted">Déjà un compte, même vendeur ? <Link to="/auth" className="font-bold text-ink underline">Se connecter</Link></p>
          <p className="text-center text-xs text-ink-muted">En créant un compte, vous acceptez nos <Link to="/cgu" className="underline">conditions d’utilisation</Link> et notre <Link to="/privacy" className="underline">politique de confidentialité</Link>.</p>
        </>
      )}
    </form>
  );
}

// ---------------------------------------------------------------- Espace affilié

function Space({ status: s, reload }) {
  const pending = s.payouts.some((p) => p.status === 'en_cours');
  return (
    <div className="shop-container max-w-5xl py-8 md:py-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Bonjour {s.name.split(' ')[0]}</h1>
          <p className="mt-1 text-ink-muted">Votre code : <b className="text-ink">{s.code}</b></p>
        </div>
        <button type="button" onClick={() => supabase.auth.signOut()} className="flex items-center gap-2 text-sm font-semibold text-ink-muted hover:text-ink"><LogOut size={16} /> Déconnexion</button>
      </div>

      {s.blocked && <p className="mb-6 rounded-2xl bg-red-50 p-4 font-semibold text-red-800" role="alert">Votre compte affilié est suspendu. Contactez FestiSolde.</p>}

      <div className="grid gap-3 sm:grid-cols-3 md:gap-4">
        <StatCard label="Disponible" value={formatF(s.balance)} hint="à retirer" icon={Wallet} tone="green" />
        <StatCard label="En attente" value={formatF(s.pending)} hint="livraison ou règlement en cours" icon={Truck} tone="orange" />
        <StatCard label="Boutiques parrainées" value={s.stores} hint={`${formatF(s.earned)} gagnés au total`} icon={Store} tone="blue" />
      </div>

      {!s.blocked && <Payout status={s} reload={reload} />}
      {!s.blocked && <Products code={s.code} />}

      {!s.blocked && (
        <section className="mt-10">
          <SectionTitle>Parrainer une boutique</SectionTitle>
          <Card className="p-5">
            <p className="text-ink-muted">Envoyez ce lien à un commerçant. Vous gagnez {s.rules.store_rate} % du prix d’un an sur ses abonnements pendant sa première année.</p>
            <div className="mt-4"><ShareLink url={storeRefLink(s.code)} text={`Ouvrez votre boutique en ligne gratuitement sur FestiSolde, en 2 minutes :\n${storeRefLink(s.code)}`} /></div>
          </Card>
        </section>
      )}

      <section className="mt-10">
        <SectionTitle>Mes commissions</SectionTitle>
        {s.commissions.length === 0 ? (
          <p className="rounded-2xl bg-stone-50 p-5 text-ink-muted">Rien pour l’instant. Partagez un premier article sur votre statut WhatsApp.</p>
        ) : (
          <Card as="ul" className="divide-y divide-stone-100">
            {s.commissions.map((c) => (
              <li key={c.id} className="flex items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{c.label}</p>
                  <p className="truncate text-sm text-ink-muted">{[c.store, dateFR(c.created_at), `${c.rate} %`].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className={`font-bold ${c.status === 'annule' ? 'text-ink-muted line-through' : ''}`}>{formatF(c.amount)}</p>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${COMMISSION_STATUS[c.status].cls}`}>{COMMISSION_STATUS[c.status].label}</span>
                </div>
              </li>
            ))}
          </Card>
        )}
      </section>

      {s.payouts.length > 0 && (
        <section className="mt-10">
          <SectionTitle>Mes retraits</SectionTitle>
          {pending && <p className="-mt-2 mb-3 text-sm text-ink-muted">Votre demande est en cours de traitement par FestiSolde.</p>}
          <Card as="ul" className="divide-y divide-stone-100">
            {s.payouts.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 p-4">
                <div><p className="font-bold">{formatF(p.amount)}</p><p className="text-sm text-ink-muted">{p.method} · {p.phone} · {dateFR(p.created_at)}</p></div>
                <StatusBadge status={p.status} />
              </li>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}

function Payout({ status: s, reload }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(Math.max(0, s.balance)));
  const [method, setMethod] = useState(METHODS[0]);
  const [phone, setPhone] = useState(s.phone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const min = s.rules.min_payout;

  if (s.balance < min) {
    return <p className="mt-4 text-sm text-ink-muted">Retrait possible à partir de {formatF(min)}.</p>;
  }
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="shop-btn-dark mt-4"><Wallet size={18} /> Retirer mes gains</button>;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error: err } = await supabase.rpc('affiliate_request_payout', { p_amount: Number(amount), p_method: method, p_phone: phone });
    setBusy(false);
    if (err) return setError(err.message);
    setOpen(false);
    reload();
  };

  return (
    <Card as="form" onSubmit={submit} className="mt-4 grid gap-4 p-5 sm:grid-cols-3">
      <Field label="Montant (F CFA)"><input className="shop-input" type="number" inputMode="numeric" step={1} min={min} max={s.balance} required value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <Field label="Moyen de paiement"><select className="shop-input" value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map((m) => <option key={m}>{m}</option>)}</select></Field>
      <Field label="Numéro de réception"><input className="shop-input" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 sm:col-span-3" role="alert">{error}</p>}
      <div className="flex gap-3 sm:col-span-3">
        <button type="button" onClick={() => setOpen(false)} className="shop-btn-ghost">Annuler</button>
        <button type="submit" disabled={busy} className="shop-btn-primary">{busy && <Loader2 size={18} className="animate-spin" />} Demander le retrait</button>
      </div>
    </Card>
  );
}

function Products({ code }) {
  const [query, setQuery] = useState('');
  const [list, setList] = useState(null);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('affiliate_products', { p_search: query || null });
      if (alive) setList(data || []);
    }, query ? 300 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [query]);

  return (
    <section className="mt-10">
      <SectionTitle>Articles à partager</SectionTitle>
      <label className="relative mb-4 block">
        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <input className="shop-input pl-11" type="search" placeholder="Rechercher un article ou une boutique" aria-label="Rechercher un article ou une boutique" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {list === null ? <Loader2 className="animate-spin text-orange-600" /> : list.length === 0 ? (
        <p className="rounded-2xl bg-stone-50 p-5 text-ink-muted">{query ? 'Aucun article trouvé.' : 'Aucun vendeur n’a encore ouvert d’article à l’affiliation. En attendant, parrainez des boutiques.'}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {list.map((p) => (
            <Card key={p.id} className="p-3">
              <Link to={`/produit/${p.id}`} className="flex items-center gap-3">
                <span className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-stone-100">{p.image && <img src={p.image} alt="" loading="lazy" className="h-full w-full object-cover" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{p.name}</span>
                  <span className="block truncate text-sm text-ink-muted">{formatF(p.price)} · {p.store_name}</span>
                </span>
                <span className="shrink-0 text-right"><span className="block font-extrabold text-green-700">{formatF(p.gain)}</span><span className="text-xs text-ink-muted">{p.rate} % pour vous</span></span>
              </Link>
              <div className="mt-3"><ShareLink url={productRefLink(p.id, code)} text={`🛍️ *${p.name}*\n💰 ${formatF(p.price)}\n\n🛒 Commandez ici : ${productRefLink(p.id, code)}`} /></div>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

function ShareLink({ url, text }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { window.prompt('Copiez votre lien :', url); }
  };
  return (
    <div className="flex gap-2">
      <button type="button" onClick={copy} className="shop-btn-ghost flex-1 whitespace-nowrap px-3 py-2.5 text-sm">{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copié' : 'Copier le lien'}</button>
      <a href={whatsappShareUrl(text)} target="_blank" rel="noopener noreferrer" className="shop-btn flex-1 bg-[#25D366] px-3 py-2.5 text-sm text-ink hover:brightness-95"><MessageCircle size={16} /> WhatsApp</a>
    </div>
  );
}
