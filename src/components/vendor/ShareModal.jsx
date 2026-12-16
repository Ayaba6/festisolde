// Partage vendeur : un produit, ou une sélection (« mes promos ») pour les groupes WhatsApp.
import { useMemo, useState } from 'react';
import { Share2, MessageCircle, Copy, Check, Loader2, ImageOff } from 'lucide-react';
import { Modal, formatF } from './ui';
import { markShared } from '../../lib/onboarding';
import {
  productShareText, catalogueShareText, productPrices, productUrl, storeUrl,
  whatsappShareUrl, facebookShareUrl, shareWithImages, canShareFiles,
} from '../../lib/share';

const MAX_CATALOGUE = 10;
const imageOf = (p) => p.image_url || (Array.isArray(p.images) ? p.images[0] : null);

// Sélection de départ : les promos en stock, sinon les derniers articles en stock.
const defaultSelection = (products) => {
  const inStock = products.filter((p) => p.stock_quantity === null || p.stock_quantity === undefined || p.stock_quantity > 0);
  const promos = inStock.filter((p) => productPrices(p).old);
  return (promos.length ? promos : inStock).slice(0, 6).map((p) => p.id);
};

export default function ShareModal({ product, products = [], store, onClose }) {
  const catalogue = !product;
  const [selected, setSelected] = useState(() => (catalogue ? defaultSelection(products) : []));
  const picked = useMemo(
    () => (catalogue ? products.filter((p) => selected.includes(p.id)) : [product]),
    [catalogue, products, selected, product]
  );
  const shared = () => markShared(store?.id);
  const generated = catalogue ? catalogueShareText(picked, store) : productShareText(product, store);
  const [custom, setCustom] = useState(null); // texte modifié à la main
  const text = custom ?? generated;
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const filesOk = useMemo(() => canShareFiles(), []);

  const toggle = (id) => {
    setCustom(null);
    setSelected((list) => (list.includes(id) ? list.filter((x) => x !== id) : list.length >= MAX_CATALOGUE ? list : [...list, id]));
  };

  const shareImages = async () => {
    setBusy(true);
    setNotice('');
    shared();
    const result = await shareWithImages({ text, imageUrls: picked.map(imageOf).filter(Boolean), title: store?.name });
    setBusy(false);
    if (result === 'unsupported') setNotice('Le partage de photos n’est pas possible ici. Utilisez le bouton WhatsApp : la photo apparaîtra dans l’aperçu du lien.');
  };

  const copy = async () => {
    shared();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice('Copie impossible : sélectionnez le texte et copiez-le à la main.');
    }
  };

  const empty = catalogue && picked.length === 0;
  const linkUrl = catalogue ? storeUrl(store) : productUrl(product);

  return (
    <Modal
      title={catalogue ? 'Partager mes promos' : 'Partager ce produit'}
      subtitle={catalogue ? 'Un message prêt pour vos groupes et votre statut WhatsApp.' : product.name}
      onClose={onClose}
      size="max-w-lg"
    >
      <div className="space-y-5 p-6">
        {catalogue ? (
          <div>
            <p className="mb-2 text-sm font-semibold text-ink">
              Articles <span className="font-normal text-ink-muted">({picked.length}/{MAX_CATALOGUE})</span>
            </p>
            <ul className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {products.map((p) => {
                const on = selected.includes(p.id);
                const { current, discount } = productPrices(p);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => toggle(p.id)}
                      aria-pressed={on}
                      className={`flex w-full items-center gap-2.5 rounded-2xl p-2 text-left ring-1 transition ${on ? 'bg-orange-50 ring-orange-400' : 'bg-white ring-stone-200 hover:bg-stone-50'}`}
                    >
                      <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                        {imageOf(p) ? <img src={imageOf(p)} alt="" className="h-full w-full object-cover" /> : <ImageOff size={16} className="m-3.5 text-stone-400" />}
                        {on && <span className="absolute inset-0 flex items-center justify-center bg-orange-600/60 text-white"><Check size={18} /></span>}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-ink">{p.name}</span>
                        <span className="block text-xs text-ink-muted">{formatF(current)}{discount ? ` · -${discount} %` : ''}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-2xl bg-stone-50 p-3">
            <span className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-stone-100">
              {imageOf(product) && <img src={imageOf(product)} alt="" className="h-full w-full object-cover" />}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink">{product.name}</p>
              <p className="text-sm font-bold text-ink">
                {formatF(productPrices(product).current)}
                {productPrices(product).old && <span className="ml-2 font-normal text-stone-400 line-through">{formatF(productPrices(product).old)}</span>}
              </p>
            </div>
          </div>
        )}

        <label className="block">
          <span className="mb-2 flex items-center justify-between text-sm font-semibold text-ink">
            Message
            {custom !== null && (
              <button type="button" onClick={() => setCustom(null)} className="text-xs font-bold text-orange-600 hover:underline">Rétablir</button>
            )}
          </span>
          <textarea className="shop-input h-40 resize-none text-sm" value={text} onChange={(e) => setCustom(e.target.value)} />
        </label>

        {notice && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">{notice}</p>}

        <div className="space-y-2.5">
          {filesOk && (
            <>
              <button type="button" disabled={busy || empty} onClick={shareImages} className="shop-btn-primary w-full py-3.5">
                {busy ? <Loader2 size={18} className="animate-spin" /> : <Share2 size={18} />}
                Partager avec {picked.length > 1 ? 'les photos' : 'la photo'}
              </button>
              <p className="text-center text-xs text-ink-muted">Choisissez WhatsApp, puis « Mon statut » ou un groupe.</p>
            </>
          )}
          <div className="grid grid-cols-3 gap-2">
            <a
              href={empty ? undefined : whatsappShareUrl(text)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={shared}
              aria-disabled={empty}
              className={`shop-btn bg-[#25D366] text-white hover:bg-[#1fb857] ${empty ? 'pointer-events-none opacity-50' : ''}`}
            >
              <MessageCircle size={17} /> WhatsApp
            </a>
            <a href={facebookShareUrl(linkUrl)} onClick={shared} target="_blank" rel="noopener noreferrer" className="shop-btn bg-[#1877F2] text-white hover:bg-[#1465d1]">
              Facebook
            </a>
            <button type="button" disabled={empty} onClick={copy} className="shop-btn-ghost">
              {copied ? <Check size={17} /> : <Copy size={17} />} {copied ? 'Copié' : 'Copier'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
