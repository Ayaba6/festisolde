// Carnet de clients du vendeur : construit à partir de ses commandes en ligne
// et de ses ventes au comptoir (aucune donnée supplémentaire stockée).
import { customerWaPhone } from './orders';

const DAY = 86400000;
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';

export function buildClients(orders = [], counterSales = []) {
  const map = new Map();
  const add = (src, channel) => {
    if (src.status === 'annulé' || src.status === 'annule') return;
    const key = customerWaPhone(src.customer_phone);
    if (!key) return;
    const at = new Date(src.created_at).getTime() || 0;
    const c = map.get(key) || {
      key, name: '', phone: src.customer_phone, city: '', total: 0, count: 0, online: 0, counter: 0,
      first: at, last: 0, products: {},
    };
    if (at >= c.last) {
      c.last = at;
      if (src.customer_name) c.name = String(src.customer_name).trim();
      if (src.customer_city) c.city = src.customer_city;
      c.phone = src.customer_phone;
    } else if (!c.name && src.customer_name) {
      c.name = String(src.customer_name).trim();
    }
    c.first = Math.min(c.first, at);
    c.total += Number(src.total_amount) || 0;
    c.count += 1;
    c[channel] += 1;
    for (const i of src.items || []) c.products[i.name] = (c.products[i.name] || 0) + (Number(i.quantity) || 0);
    map.set(key, c);
  };
  orders.forEach((o) => add(o, 'online'));
  counterSales.forEach((s) => add(s, 'counter'));
  return [...map.values()]
    .map((c) => ({
      ...c,
      topProducts: Object.entries(c.products).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n),
    }))
    .sort((a, b) => b.last - a.last);
}

export const SEGMENTS = [
  ['tous', 'Tous'],
  ['fideles', 'Fidèles'],
  ['nouveaux', 'Nouveaux'],
  ['inactifs', 'À relancer'],
];

export function inSegment(c, segment, now = Date.now()) {
  switch (segment) {
    case 'fideles': return c.count >= 2;
    case 'nouveaux': return now - c.first <= 30 * DAY;
    case 'inactifs': return now - c.last > 30 * DAY;
    default: return true;
  }
}

export const RELANCE_TEMPLATES = [
  ['arrivage', 'Nouvel arrivage', 'Bonjour {prenom} 👋, ici {boutique}. Nouvel arrivage en boutique ! Venez découvrir les nouveautés : {lien}'],
  ['promo', 'Promo', 'Bonjour {prenom}, ici {boutique}. 🔥 Promos en cours, jusqu’à épuisement du stock : {lien}'],
  ['merci', 'Merci', 'Bonjour {prenom}, ici {boutique}. Merci pour votre confiance ! Pour vous remercier, une petite surprise vous attend à votre prochain achat. {lien}'],
];

export function relanceMessage(template, client, store = {}) {
  const link = store.slug ? `https://festisolde.com/${store.slug}` : 'https://festisolde.com';
  return String(template || '')
    .replace(/\{prenom\}/g, firstName(client?.name) || '')
    .replace(/\{boutique\}/g, store.name || 'votre boutique')
    .replace(/\{lien\}/g, link)
    .replace(/Bonjour  ?,/g, 'Bonjour,')
    .replace(/Bonjour  👋/g, 'Bonjour 👋');
}

export const clientWhatsappUrl = (client, text = '') =>
  `https://wa.me/${client.key}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

// Fichier de contacts (vCard) à importer dans le téléphone, pour une liste de diffusion WhatsApp.
export function toVCard(clients, storeName = '') {
  const esc = (s) => String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, ' ');
  return clients
    .map((c) => [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${esc(c.name || `Client ${c.key.slice(-4)}`)}${storeName ? ` (${esc(storeName)})` : ''}`,
      `TEL;TYPE=CELL:+${c.key}`,
      'END:VCARD',
    ].join('\r\n'))
    .join('\r\n');
}
