import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Store, ShoppingBag, Wallet, PartyPopper, ShieldCheck, ExternalLink, Loader2, Clapperboard, Boxes, Bell, LayoutGrid, X, LogOut, Rocket, Handshake } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import AdminOverview from './AdminOverview';
import AdminStores from './AdminStores';
import AdminStoreDetail from './AdminStoreDetail';
import AdminOrders from './AdminOrders';
import AdminWithdrawals from './AdminWithdrawals';
import AdminFestival from './AdminFestival';
import AdminStudio from './AdminStudio';
import AdminStock from './AdminStock';
import AdminCatalog from './AdminCatalog';
import AdminAffiliates from './AdminAffiliates';
import { PageHeader } from '../../components/vendor/ui';

type NavItem = { to: string; label: string; short: string; icon: any; end?: boolean; badge?: string };
const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Pilotage',
    items: [
      { to: '/admin', label: 'Vue d’ensemble', short: 'Accueil', icon: LayoutDashboard, end: true },
      { to: '/admin/boutiques', label: 'Boutiques', short: 'Boutiques', icon: Store },
      { to: '/admin/commandes', label: 'Commandes', short: 'Commandes', icon: ShoppingBag },
      { to: '/admin/retraits', label: 'Retraits', short: 'Retraits', icon: Wallet, badge: 'withdrawals' },
    ],
  },
  {
    title: 'Services payants',
    items: [
      { to: '/admin/forfaits', label: 'Forfaits boutique', short: 'Forfaits', icon: Rocket, badge: 'catalog' },
      { to: '/admin/studio', label: 'Studio pub', short: 'Studio', icon: Clapperboard, badge: 'studio' },
      { to: '/admin/stock', label: 'Stock Pro', short: 'Stock', icon: Boxes, badge: 'stock' },
      { to: '/admin/affilies', label: 'Affiliés', short: 'Affiliés', icon: Handshake, badge: 'affiliates' },
      { to: '/admin/festival', label: 'Festival', short: 'Festival', icon: PartyPopper },
    ],
  },
];
const NAV = NAV_GROUPS.flatMap((g) => g.items);
// Mobile : 4 onglets fixes, le reste dans « Plus »
const MOBILE_MAIN = NAV.slice(0, 4);
const MOBILE_MORE = NAV.slice(4);

const isActive = (item: NavItem, path: string) => (item.end ? path === item.to || path === `${item.to}/` : path.startsWith(item.to));

function Badge({ n, className = '' }: { n?: number; className?: string }) {
  if (!n) return null;
  return (
    <span className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1.5 text-[11px] font-bold leading-none text-white ${className}`}>
      {n > 99 ? '99+' : n}
    </span>
  );
}

// Poste de pilotage de l'administrateur : coque (menu) + pages.
export default function AdminDashboard() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [badges, setBadges] = useState<Record<string, number>>({});
  const [email, setEmail] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    if (!window.confirm('Se déconnecter de l’administration ?')) return;
    setSigningOut(true);
    await supabase.auth.signOut();
    navigate('/auth', { replace: true });
  };

  useEffect(() => {
    // Le rôle admin est vérifié en base (table admins) ; la RLS protège les données de toute façon.
    supabase.rpc('is_admin').then(({ data }) => setAllowed(!!data));
    supabase.auth.getUser().then(({ data }) => setEmail(data?.user?.email || ''));
  }, []);

  useEffect(() => { setMoreOpen(false); window.scrollTo(0, 0); }, [pathname]);

  useEffect(() => {
    if (!allowed) return;
    const count = (table: string, status: string) =>
      supabase.from(table).select('id', { count: 'exact', head: true }).eq('status', status).then(({ count: c, error }) => (error ? 0 : c || 0));
    const refresh = () =>
      Promise.all([
        count('withdrawal_requests', 'en_cours'),
        count('studio_requests', 'en_attente'),
        count('stock_requests', 'en_attente'),
        count('catalog_requests', 'en_attente'),
        count('affiliate_payouts', 'en_cours'),
      ]).then(([withdrawals, studio, stock, catalog, affiliates]) => setBadges({ withdrawals, studio, stock, catalog, affiliates }));
    refresh();
    // Nouvelle demande : les compteurs se mettent à jour tout seuls.
    const channel = supabase
      .channel('admin_badges')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'withdrawal_requests' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_requests' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stock_requests' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'catalog_requests' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'affiliate_payouts' }, refresh)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [allowed]);

  if (allowed === null) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-cream">
        <Loader2 className="animate-spin text-orange-600" size={28} />
      </div>
    );
  }
  if (!allowed) return <Unauthorized />;

  const pending = (badges.withdrawals || 0) + (badges.studio || 0) + (badges.stock || 0) + (badges.catalog || 0) + (badges.affiliates || 0);
  const moreBadge = MOBILE_MORE.reduce((n, i) => n + (i.badge ? badges[i.badge] || 0 : 0), 0);
  const current = NAV.find((i) => isActive(i, pathname));
  const moreActive = MOBILE_MORE.some((i) => isActive(i, pathname));

  const link = ({ isActive: on }: { isActive: boolean }) =>
    `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition ${
      on ? 'bg-white text-ink shadow-sm' : 'text-stone-400 hover:bg-white/5 hover:text-white'
    }`;

  return (
    <div className="flex min-h-screen w-full bg-[#f6f5f3] text-ink">
      {/* Menu latéral (ordinateur) */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-ink p-4 text-white lg:flex">
        <Link to="/admin" className="mb-6 flex items-center gap-3 px-2 pt-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500 text-ink">
            <ShieldCheck size={20} />
          </span>
          <span>
            <span className="block font-extrabold leading-tight">FestiSolde</span>
            <span className="block text-xs font-semibold text-stone-400">Administration</span>
          </span>
        </Link>

        {pending > 0 && (
          <Link to="/admin" className="mb-5 flex items-center gap-3 rounded-2xl bg-orange-500/15 px-3 py-3 text-sm font-semibold text-orange-200 ring-1 ring-orange-500/30 hover:bg-orange-500/25">
            <Bell size={17} className="shrink-0 text-orange-400" />
            <span className="flex-1">{pending} demande{pending > 1 ? 's' : ''} en attente</span>
          </Link>
        )}

        <nav className="flex-1 space-y-6 overflow-y-auto" aria-label="Administration">
          {NAV_GROUPS.map((g) => (
            <div key={g.title}>
              <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-stone-500">{g.title}</p>
              <div className="space-y-1">
                {g.items.map(({ to, label, icon: Icon, end, badge }) => (
                  <NavLink key={to} to={to} end={end} className={link}>
                    <Icon size={19} /> <span className="flex-1">{label}</span>
                    <Badge n={badge ? badges[badge] : 0} />
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-4 border-t border-white/10 pt-4">
          {email && <p className="truncate px-3 pb-2 text-xs text-stone-500" title={email}>{email}</p>}
          <Link to="/" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-stone-400 hover:bg-white/5 hover:text-white">
            <ExternalLink size={16} /> Voir le site
          </Link>
          <button type="button" onClick={signOut} disabled={signingOut} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-stone-400 transition hover:bg-red-500/10 hover:text-red-300">
            {signingOut ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />} Déconnexion
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barre du haut (mobile) */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 bg-ink px-4 text-white lg:hidden">
          <Link to="/admin" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-500 text-ink" aria-label="Vue d’ensemble">
            <ShieldCheck size={17} />
          </Link>
          <span className="min-w-0 flex-1 truncate font-extrabold">{current?.label || 'Administration'}</span>
          {pending > 0 && (
            <Link to="/admin" className="flex items-center gap-1.5 rounded-full bg-orange-500/20 px-3 py-1.5 text-xs font-bold text-orange-200" aria-label={`${pending} demandes en attente`}>
              <Bell size={14} /> {pending}
            </Link>
          )}
          <Link to="/" className="rounded-full p-2 text-stone-300" aria-label="Voir le site">
            <ExternalLink size={18} />
          </Link>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
          <Routes>
            <Route index element={<AdminOverview badges={badges} />} />
            <Route path="boutiques" element={<AdminStores />} />
            <Route path="boutiques/:storeId" element={<AdminStoreDetail />} />
            <Route path="commandes" element={<AdminOrders />} />
            <Route path="retraits" element={<AdminWithdrawals />} />
            <Route path="studio" element={<AdminStudio />} />
            <Route path="stock" element={<AdminStock />} />
            <Route path="affilies" element={<AdminAffiliates />} />
            <Route path="forfaits" element={<AdminCatalog />} />
            <Route path="festival" element={<><PageHeader eyebrow="Administration" title="Festival" subtitle="Stands, paiements et relances" /><AdminFestival /></>} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>

        {/* Navigation du bas (mobile) : 4 onglets + « Plus » */}
        <nav
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-stone-200 bg-white/95 backdrop-blur-md lg:hidden"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          aria-label="Administration"
        >
          {MOBILE_MAIN.map(({ to, short, icon: Icon, end, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive: on }) =>
                `relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${on && !moreOpen ? 'text-orange-600' : 'text-ink-muted'}`
              }
            >
              <Icon size={21} />
              {short}
              <Badge n={badge ? badges[badge] : 0} className="absolute left-1/2 top-1 ml-1.5 h-4 min-w-4 px-1 text-[10px]" />
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            className={`relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${moreOpen || moreActive ? 'text-orange-600' : 'text-ink-muted'}`}
          >
            {moreOpen ? <X size={21} /> : <LayoutGrid size={21} />}
            Plus
            {!moreOpen && <Badge n={moreBadge} className="absolute left-1/2 top-1 ml-1.5 h-4 min-w-4 px-1 text-[10px]" />}
          </button>
        </nav>

        {moreOpen && (
          <div className="fixed inset-0 z-30 lg:hidden" role="dialog" aria-modal="true" aria-label="Plus de rubriques">
            <button type="button" className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" aria-label="Fermer" onClick={() => setMoreOpen(false)} />
            <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white px-4 pt-3 shadow-2xl" style={{ paddingBottom: 'calc(5rem + env(safe-area-inset-bottom))' }}>
              <span className="mx-auto mb-4 block h-1 w-10 rounded-full bg-stone-200" />
              <p className="px-1 pb-2 text-xs font-bold uppercase tracking-[0.14em] text-ink-muted">Services payants</p>
              <div className="grid grid-cols-2 gap-2">
                {MOBILE_MORE.map(({ to, label, icon: Icon, badge }) => (
                  <NavLink
                    key={to}
                    to={to}
                    className={({ isActive: on }) =>
                      `relative flex flex-col items-center gap-2 rounded-2xl p-4 text-center text-sm font-bold ${on ? 'bg-orange-50 text-orange-700 ring-1 ring-orange-200' : 'bg-stone-50 text-ink'}`
                    }
                  >
                    <Icon size={24} />
                    {label}
                    <Badge n={badge ? badges[badge] : 0} className="absolute right-2 top-2" />
                  </NavLink>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Link to="/" className="flex items-center justify-center gap-2 rounded-2xl bg-stone-50 p-3 text-sm font-semibold text-ink-soft">
                  <ExternalLink size={16} /> Voir le site
                </Link>
                <button type="button" onClick={signOut} disabled={signingOut} className="flex items-center justify-center gap-2 rounded-2xl bg-red-50 p-3 text-sm font-semibold text-red-700">
                  {signingOut ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />} Déconnexion
                </button>
              </div>
              {email && <p className="mt-2 truncate text-center text-xs text-ink-muted">Connecté : {email}</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Unauthorized() {
  return (
    <div className="flex h-screen w-full flex-col items-center justify-center bg-ink p-6 text-center text-white">
      <ShieldCheck size={44} className="mb-4 text-orange-400" />
      <h1 className="text-xl font-extrabold">Accès réservé</h1>
      <p className="mt-2 text-sm text-stone-400">Cette zone est réservée à l’administrateur de FestiSolde.</p>
      <Link to="/" className="shop-btn mt-8 bg-white text-ink">Retour au site</Link>
    </div>
  );
}
