// Bilan de la semaine du vendeur : chiffres des 7 derniers jours comparés aux 7 précédents,
// et 3 conseils concrets tirés de ses données.
import { buildClients, inSegment } from './clients';
import { promoActive } from './promo';

const DAY = 86400000;
const valid = (s) => s.status !== 'annulé' && s.status !== 'annule';
const sum = (list, f) => list.reduce((n, x) => n + (Number(f(x)) || 0), 0);

export const pctChange = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : now > 0 ? null : 0);

export function weeklyReport({ orders = [], counterSales = [], analytics = [], products = [], now = Date.now() }) {
  const inRange = (t, from, to) => { const x = new Date(t).getTime(); return x > from && x <= to; };
  const w0 = now - 7 * DAY;
  const w1 = now - 14 * DAY;
  const period = (from, to) => {
    const o = orders.filter((x) => valid(x) && inRange(x.created_at, from, to));
    const c = counterSales.filter((x) => valid(x) && inRange(x.created_at, from, to));
    const views = sum(analytics.filter((a) => inRange(`${a.visit_date}T12:00:00`, from, to)), (a) => a.views_count);
    return { online: sum(o, (x) => x.total_amount), counter: sum(c, (x) => x.total_amount), orders: o.length, counterCount: c.length, views, lines: [...o, ...c] };
  };
  const cur = period(w0, now);
  const prev = period(w1, w0);
  const revenue = cur.online + cur.counter;
  const prevRevenue = prev.online + prev.counter;

  // Meilleure vente de la semaine (en quantité)
  const qty = {};
  for (const s of cur.lines) for (const i of s.items || []) qty[i.name] = (qty[i.name] || 0) + (Number(i.quantity) || 0);
  const [bestName, bestQty] = Object.entries(qty).sort((a, b) => b[1] - a[1])[0] || [];
  const bestProduct = bestName ? products.find((p) => p.name === bestName) : null;

  const tips = [];
  const push = (tip) => tips.push(tip);

  const late = orders.filter((o) => (o.status || 'nouveau') === 'nouveau' && now - new Date(o.created_at).getTime() > DAY);
  if (late.length) push({ tone: 'urgent', text: `${late.length} commande${late.length > 1 ? 's attendent' : ' attend'} depuis plus d’un jour : confirmez vite, le client peut aller ailleurs.`, to: '/revenus', cta: 'Traiter' });

  if (bestProduct && bestProduct.stock_quantity !== null && bestProduct.stock_quantity !== undefined && bestProduct.stock_quantity <= 2) {
    push({ tone: 'stock', text: `« ${bestProduct.name} » est votre meilleure vente et il n’en reste que ${bestProduct.stock_quantity} : pensez à réapprovisionner.`, to: '/products-manage', cta: 'Mettre à jour' });
  }

  const ending = products.filter((p) => promoActive(p, new Date(now)) && p.sale_ends_at && new Date(p.sale_ends_at).getTime() - now < 2 * DAY);
  if (ending.length) push({ tone: 'promo', text: `La promo sur « ${ending[0].name} »${ending.length > 1 ? ` (et ${ending.length - 1} autre${ending.length > 2 ? 's' : ''})` : ''} se termine bientôt : partagez-la une dernière fois.`, to: '/products-manage', cta: 'Partager' });

  const seenNotSold = products
    .filter((p) => (Number(p.views) || 0) >= 30 && !(Number(p.sold_count) > 0) && !(p.stock_quantity !== null && p.stock_quantity !== undefined && p.stock_quantity <= 0))
    .sort((a, b) => (b.views || 0) - (a.views || 0))[0];
  if (seenNotSold) push({ tone: 'price', text: `« ${seenNotSold.name} » a été vu ${seenNotSold.views} fois sans être vendu : une petite promo ou de meilleures photos peuvent déclencher l’achat.`, to: '/products-manage', cta: 'Modifier' });

  const toRelaunch = buildClients(orders, counterSales).filter((c) => inSegment(c, 'inactifs', now)).length;
  if (toRelaunch >= 3) push({ tone: 'clients', text: `${toRelaunch} clients n’ont rien acheté depuis un mois : un message « nouvel arrivage » peut les faire revenir.`, to: '/revenus/clients', cta: 'Relancer' });

  const lastAdded = Math.max(0, ...products.map((p) => new Date(p.created_at).getTime() || 0));
  if (products.length && now - lastAdded > 14 * DAY) push({ tone: 'new', text: 'Aucun nouvel article depuis 2 semaines : les boutiques qui ajoutent souvent des produits vendent plus.', to: '/products-manage', cta: 'Ajouter' });

  const viewsDelta = pctChange(cur.views, prev.views);
  if (viewsDelta !== null && viewsDelta <= -30) push({ tone: 'share', text: `Moins de visites que la semaine dernière (${viewsDelta} %) : partagez vos promos dans vos groupes WhatsApp.`, to: '/products-manage', cta: 'Partager' });

  if (!revenue && !cur.views) push({ tone: 'share', text: 'Pas encore d’activité cette semaine : partagez le lien de votre boutique sur WhatsApp et Facebook.', to: '/products-manage', cta: 'Partager' });

  const revDelta = pctChange(revenue, prevRevenue);
  const headline =
    revenue === 0 ? 'Semaine calme : voici de quoi relancer vos ventes.'
      : revDelta === null ? 'Vos premières ventes de la période, bravo !'
        : revDelta >= 10 ? `Belle semaine : ventes en hausse de ${revDelta} % !`
          : revDelta <= -10 ? `Ventes en baisse de ${Math.abs(revDelta)} % : quelques idées pour rebondir.`
            : 'Semaine stable. Quelques idées pour aller plus loin.';

  return {
    revenue, revDelta,
    online: cur.online, counter: cur.counter,
    orders: cur.orders, ordersDelta: pctChange(cur.orders, prev.orders),
    counterCount: cur.counterCount,
    views: cur.views, viewsDelta,
    best: bestName ? { name: bestName, quantity: bestQty } : null,
    headline,
    tips: tips.slice(0, 3),
  };
}
