// Outils communs aux commandes (affichage, factures, export).

// Prix unitaire d'une ligne : nouvelles commandes = unit_price (fixé par le serveur),
// anciennes commandes = copie du produit (sale_price / price).
export const lineUnitPrice = (item) => {
  if (item?.unit_price !== undefined && item?.unit_price !== null) return Number(item.unit_price) || 0;
  const sale = Number(item?.sale_price);
  return sale > 0 ? sale : Number(item?.price) || 0;
};

export const orderReference = (order) => String(order?.id || '').slice(0, 8).toUpperCase();

const STATUS_LABELS = { nouveau: 'Nouveau', en_attente: 'En attente', 'en cours': 'En cours', 'livré': 'Livré', 'annulé': 'Annulé' };
export const statusLabel = (s) => STATUS_LABELS[s] || s || '';

// Export CSV lisible par Excel (séparateur ; et BOM UTF-8 pour les accents).
export function ordersToCsv(orders) {
  const cell = (v) => {
    const s = String(v ?? '');
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['Date', 'Référence', 'Client', 'Téléphone', 'Ville', 'Articles', 'Total (FCFA)', 'Statut', 'Paiement'];
  const rows = orders.map((o) => [
    new Date(o.created_at).toLocaleDateString('fr-FR'),
    orderReference(o),
    o.customer_name,
    o.customer_phone,
    o.customer_city,
    (o.items || []).map((i) => `${i.quantity} x ${i.name}`).join(' | '),
    Math.round(Number(o.total_amount) || 0),
    statusLabel(o.status),
    o.payment_status === 'paye' ? 'Payé en ligne' : 'À la livraison',
  ]);
  return '﻿' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
}

export function downloadCsv(filename, content) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------
// Traitement des commandes par le vendeur : étape suivante + message au client
// ---------------------------------------------------------------------
const SITE = 'https://festisolde.com';

// Numéro WhatsApp du client (8 chiffres burkinabè -> indicatif 226 ajouté).
export const customerWaPhone = (phone) => {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (/^\d{8}$/.test(d)) d = `226${d}`;
  return d.length >= 8 ? d : '';
};

// Étape suivante d'une commande (null quand il n'y a plus rien à faire).
export function nextOrderStep(status) {
  switch (status || 'nouveau') {
    case 'nouveau':
    case 'en_attente':
      return { to: 'en cours', label: 'Confirmer', done: 'Commande confirmée' };
    case 'en cours':
      return { to: 'livré', label: 'Marquer livrée', done: 'Commande livrée' };
    default:
      return null;
  }
}

const fcfa = (v) => `${Math.round(Number(v) || 0).toLocaleString('fr-FR')} FCFA`;
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';

// Message envoyé au client selon le statut de sa commande.
export function customerOrderMessage(order, store = {}) {
  const ref = `#${orderReference(order)}`;
  const hello = `Bonjour${firstName(order.customer_name) ? ` ${firstName(order.customer_name)}` : ''}, ici ${store.name || 'votre vendeur'} sur FestiSolde.`;
  const items = (order.items || []).map((i) => `• ${i.quantity} × ${i.name}`).join('\n');
  const paid = order.payment_status === 'paye';
  const total = `Total : ${fcfa(order.total_amount)}${paid ? ' (déjà payé en ligne)' : ' (à régler à la livraison)'}`;
  const tracking = order.id ? `\n\nSuivre votre commande : ${SITE}/commande/${order.id}` : '';
  const shop = store.slug ? `${SITE}/${store.slug}` : SITE;

  switch (order.status || 'nouveau') {
    case 'en cours':
      return `${hello}\n\n✅ Votre commande ${ref} est confirmée et en préparation :\n${items}\n${total}\n\nNous vous contactons pour la livraison.${tracking}`;
    case 'livré':
      return `${hello}\n\n📦 Votre commande ${ref} est livrée. Merci pour votre confiance !${
        order.id ? `\n\n⭐ Votre avis nous aide beaucoup (10 secondes) : ${SITE}/commande/${order.id}#avis` : ''
      }\n\nDécouvrez nos autres articles : ${shop}`;
    case 'annulé':
      return `${hello}\n\nVotre commande ${ref} a été annulée. N'hésitez pas à nous écrire pour toute question.\n\nNos articles : ${shop}`;
    default:
      return `${hello}\n\nNous avons bien reçu votre commande ${ref} :\n${items}\n${total}\n\nNous revenons vers vous très vite.${tracking}`;
  }
}

export function customerWhatsappUrl(order, store) {
  const phone = customerWaPhone(order?.customer_phone);
  if (!phone) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(customerOrderMessage(order, store))}`;
}
