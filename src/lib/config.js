// Paiement en ligne (LigdiCash) : désactivé tant que le compte marchand n'est pas actif.
// Pour l'activer : VITE_ONLINE_PAYMENT=true dans Vercel, puis redéployer.
export const ONLINE_PAYMENT = import.meta.env.VITE_ONLINE_PAYMENT === 'true';

// Chaîne WhatsApp des vendeurs (annonces FestiSolde ; les numéros des abonnés restent invisibles).
export const VENDOR_CHANNEL_URL = 'https://whatsapp.com/channel/0029VbDjtToLNSaCQddJql45';
