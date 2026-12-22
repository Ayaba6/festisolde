import { useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { Loader2, Camera, Trash2, Star, ImagePlus, ChevronDown, CheckCircle2 } from 'lucide-react';
import imageCompression from 'browser-image-compression';
import { Modal, Field } from '../../components/vendor/ui';
import { optionsToText } from '../../lib/productOptions';
import { removeProductImages } from '../../lib/storage';
import { isLimitError } from '../../lib/catalog';
import { parseRate, affiliateGain } from '../../lib/affiliate';
import { PROMO_PRESETS, presetEnd, dateInputValue, fromDateInput, promoEndLabel } from '../../lib/promo';

const CATEGORIES = ['Vêtements', 'Chaussures', 'Accessoires', 'Beauté', 'Électronique', 'Maison', 'Packeo', 'Grossistes', 'Liquidation', 'Autre'];
const MAX_PHOTOS = 5;
const LAST_CATEGORY_KEY = 'fs_last_category';

// Une photo = soit une URL déjà en ligne, soit un fichier à envoyer.
// `copy` : photo d'un autre produit (duplication) qu'on recopie pour que chaque produit ait ses fichiers.
type Photo = { preview: string; url?: string; file?: Blob; copy?: boolean };

const productPhotos = (p: any): string[] => {
  if (!p) return [];
  const list: string[] = Array.isArray(p.images) && p.images.length ? p.images : p.image_url ? [p.image_url] : [];
  return list.filter(Boolean);
};

const lastCategory = () => {
  try { return localStorage.getItem(LAST_CATEGORY_KEY) || ''; } catch { return ''; }
};

const blankForm = (category = '') => ({
  name: '',
  description: '',
  category,
  price: '' as any,
  sale_price: '' as any,
  sale_ends_at: '' as string,
  stock_quantity: 1 as any,
  colors: '',
  sizes: '',
  affiliate_rate: '' as any,
});

const formFrom = (p: any) => ({
  name: p.name || '',
  description: p.description || '',
  category: p.category || '',
  price: p.price ?? '',
  sale_price: p.sale_price ?? '',
  sale_ends_at: p.sale_ends_at && new Date(p.sale_ends_at) > new Date() ? p.sale_ends_at : '',
  stock_quantity: p.stock_quantity ?? 1,
  colors: optionsToText(p.colors),
  sizes: optionsToText(p.sizes),
  affiliate_rate: p.affiliate_rate ?? '',
});

export default function AddProductModal({ storeId, productToEdit, duplicateFrom, onClose, onRefresh, onLimit }: any) {
  const source = productToEdit || duplicateFrom;
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [published, setPublished] = useState<string[]>([]);
  const [productType, setProductType] = useState(source?.product_type || 'simple');
  const [photos, setPhotos] = useState<Photo[]>(() =>
    productPhotos(source).map((url) => ({ preview: url, url, copy: !!duplicateFrom && !productToEdit }))
  );
  const [formData, setFormData] = useState(() => (source ? formFrom(source) : blankForm(lastCategory())));
  // Nouveau produit : on ne montre que l'essentiel (photo, nom, prix, catégorie).
  const [showMore, setShowMore] = useState(!!source);
  const set = (k: keyof typeof formData) => (e: any) => setFormData((f) => ({ ...f, [k]: e.target.value }));

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, MAX_PHOTOS - photos.length);
    e.target.value = '';
    if (!files.length) return;
    setProcessing(true);
    setError('');
    try {
      const results = await Promise.all(
        files.map(async (file) => {
          const compressed = await imageCompression(file, { maxSizeMB: 0.8, maxWidthOrHeight: 1200, useWebWorker: true });
          return { file: compressed, preview: URL.createObjectURL(compressed) };
        })
      );
      setPhotos((prev) => [...prev, ...results]);
    } catch (err) {
      console.error(err);
      setError('Une photo n’a pas pu être traitée. Essayez avec une autre image.');
    } finally {
      setProcessing(false);
    }
  };

  const makeCover = (i: number) => setPhotos((prev) => [prev[i], ...prev.filter((_, idx) => idx !== i)]);
  const removePhoto = (i: number) => setPhotos((prev) => prev.filter((_, idx) => idx !== i));

  const uploadBlob = async (userId: string, blob: Blob) => {
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error: uploadError } = await supabase.storage.from('product-images').upload(path, blob, { contentType: blob.type || 'image/jpeg' });
    if (uploadError) throw uploadError;
    return supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
  };

  const save = async (again: boolean) => {
    setError('');
    const price = parseFloat(String(formData.price)) || 0;
    const salePrice = formData.sale_price === '' || formData.sale_price === null ? null : parseFloat(String(formData.sale_price));
    if (photos.length === 0) return setError('Ajoutez au moins une photo.');
    if (!formData.name.trim()) return setError('Donnez un nom au produit.');
    if (price <= 0) return setError('Indiquez le prix.');
    if (!formData.category) return setError('Choisissez une catégorie.');
    if (salePrice !== null && salePrice >= price) return setError('Le prix promo doit être inférieur au prix normal.');
    if (salePrice !== null && formData.sale_ends_at && new Date(formData.sale_ends_at) <= new Date()) return setError('La date de fin de promo est déjà passée.');

    const affiliateRate = parseRate(formData.affiliate_rate);
    if (affiliateRate === undefined) return setError('Le pourcentage d’affiliation doit être un nombre entier de 1 à 50.');

    setProcessing(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Session expirée, reconnectez-vous.');

      // On garde l'ordre choisi (la 1re photo est la photo principale).
      const finalImages: string[] = [];
      for (const photo of photos) {
        if (photo.url && !photo.copy) { finalImages.push(photo.url); continue; }
        let blob = photo.file;
        if (!blob && photo.url) {
          const res = await fetch(photo.url);
          if (!res.ok) throw new Error('Une photo du produit d’origine est introuvable. Retirez-la et réessayez.');
          blob = await res.blob();
        }
        finalImages.push(await uploadBlob(user.id, blob!));
      }

      const productData: any = {
        store_id: storeId,
        name: formData.name.trim(),
        description: formData.description.trim() || null,
        category: formData.category,
        price,
        sale_price: salePrice,
        stock_quantity: parseInt(String(formData.stock_quantity)) || 0,
        colors: formData.colors.trim() || null,
        sizes: formData.sizes.trim() || null,
        image_url: finalImages[0] || null,
        images: finalImages,
        product_type: productType,
      };
      // Fin de promo : envoyée seulement si elle sert (la colonne vient de la migration « promos programmées »).
      if (formData.sale_ends_at || productToEdit?.sale_ends_at) {
        productData.sale_ends_at = salePrice === null ? null : formData.sale_ends_at || null;
      }

      // Envoyé seulement s'il sert (la colonne vient de la migration « affiliation »).
      if (affiliateRate || productToEdit?.affiliate_rate) productData.affiliate_rate = affiliateRate;

      const { error: dbError } = productToEdit
        ? await supabase.from('products').update(productData).eq('id', productToEdit.id)
        : await supabase.from('products').insert([productData]);
      if (dbError) {
        // Limite d'articles atteinte : on libère les photos envoyées et on propose d'agrandir la boutique
        if (!productToEdit && isLimitError(dbError.message)) {
          removeProductImages(finalImages.filter((u: string) => !productPhotos(duplicateFrom || {}).includes(u)));
          if (onLimit) return onLimit();
        }
        throw dbError;
      }
      try { localStorage.setItem(LAST_CATEGORY_KEY, formData.category); } catch { /* stockage indisponible */ }
      // Photos retirées pendant la modification : on libère le stockage.
      if (productToEdit) {
        const removed = productPhotos(productToEdit).filter((u) => !finalImages.includes(u));
        removeProductImages(removed);
      }
      onRefresh();
      if (again) {
        // Saisie en série : on garde la catégorie, on vide le reste.
        setPublished((list) => [productData.name, ...list]);
        setPhotos([]);
        setFormData(blankForm(formData.category));
        setProductType('simple');
        setShowMore(false);
      } else {
        onClose();
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      setError(
        msg.includes('sale_ends_at')
          ? 'La fin de promo programmée n’est pas encore activée. Choisissez « Sans fin » ou réessayez plus tard.'
          : msg.includes('affiliate_rate')
            ? 'L’affiliation n’est pas encore activée. Videz le pourcentage ou réessayez plus tard.'
            : msg || 'Enregistrement impossible.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const discount = (() => {
    const p = parseFloat(String(formData.price));
    const s = parseFloat(String(formData.sale_price));
    return p > 0 && s > 0 && s < p ? Math.round(((p - s) / p) * 100) : 0;
  })();

  const isNew = !productToEdit;
  const title = productToEdit ? 'Modifier le produit' : duplicateFrom ? 'Nouvelle variante' : 'Ajout express';
  const subtitle = productToEdit
    ? productToEdit.name
    : duplicateFrom
      ? `Copie de « ${duplicateFrom.name} » : changez la couleur, la taille, le prix ou la photo.`
      : 'Une photo, un nom, un prix : votre produit est en ligne.';

  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); save(false); }} className="space-y-6 p-6">
        {published.length > 0 && (
          <div className="rounded-2xl bg-green-50 px-4 py-3 text-sm text-green-800" role="status">
            <p className="flex items-center gap-2 font-bold">
              <CheckCircle2 size={18} /> « {published[0]} » est en ligne.
            </p>
            {published.length > 1 && <p className="mt-0.5 pl-[26px]">{published.length} produits publiés dans cette série.</p>}
          </div>
        )}

        {/* Photos */}
        <div>
          <p className="mb-2 text-sm font-semibold text-ink">
            Photos <span className="font-normal text-ink-muted">({photos.length}/{MAX_PHOTOS}) · la première est la photo principale</span>
          </p>
          {photos.length === 0 ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl bg-orange-600 px-3 py-7 text-center text-white shadow-sm transition hover:bg-orange-700">
                {processing ? <Loader2 size={28} className="animate-spin" /> : <Camera size={28} />}
                <span className="text-sm font-bold">Prendre une photo</span>
                <input type="file" accept="image/*" capture="environment" hidden onChange={handleImageChange} />
              </label>
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-200 px-3 py-7 text-center text-ink-soft transition hover:border-orange-400 hover:bg-orange-50/50 hover:text-orange-600">
                <ImagePlus size={28} />
                <span className="text-sm font-bold">Choisir dans la galerie</span>
                <input type="file" accept="image/*" multiple hidden onChange={handleImageChange} />
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
              {photos.map((ph, i) => (
                <div key={ph.preview} className="group relative aspect-square overflow-hidden rounded-2xl bg-stone-100">
                  <img src={ph.preview} alt="" className="h-full w-full object-cover" />
                  {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold text-white">Principale</span>}
                  <div className="absolute inset-x-1.5 bottom-1.5 flex justify-end gap-1">
                    {i !== 0 && (
                      <button type="button" onClick={() => makeCover(i)} className="rounded-full bg-white/95 p-1.5 text-ink shadow" aria-label="Mettre en photo principale">
                        <Star size={14} />
                      </button>
                    )}
                    <button type="button" onClick={() => removePhoto(i)} className="rounded-full bg-white/95 p-1.5 text-red-600 shadow" aria-label="Retirer la photo">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-stone-200 text-ink-muted transition hover:border-orange-400 hover:bg-orange-50/50 hover:text-orange-600">
                  {processing ? <Loader2 size={22} className="animate-spin" /> : <ImagePlus size={22} />}
                  <span className="text-xs font-semibold">Ajouter</span>
                  <input type="file" accept="image/*" multiple hidden onChange={handleImageChange} />
                </label>
              )}
            </div>
          )}
        </div>

        <Field label="Nom du produit">
          <input required maxLength={120} className="shop-input" value={formData.name} onChange={set('name')} placeholder="Ex : Robe en pagne wax, taille unique" />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Prix (F CFA)">
            <input type="number" min={0} inputMode="numeric" required className="shop-input" value={formData.price} onChange={set('price')} placeholder="10 000" />
          </Field>
          <Field label="Prix promo" hint={discount ? `(-${discount} %)` : '(facultatif)'}>
            <input type="number" min={0} inputMode="numeric" className="shop-input" value={formData.sale_price} onChange={set('sale_price')} placeholder="7 500" />
          </Field>
        </div>

        {formData.sale_price !== '' && formData.sale_price !== null && (
          <div className="rounded-2xl bg-orange-50/60 p-4">
            <p className="mb-2 text-sm font-semibold text-ink">
              Fin de la promo{' '}
              <span className="font-normal text-ink-muted">
                {formData.sale_ends_at ? `· ${promoEndLabel(formData.sale_ends_at)}, puis retour au prix normal` : '· le prix promo reste jusqu’à ce que vous le retiriez'}
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {PROMO_PRESETS.map(([kind, label]) => {
                const value = presetEnd(kind) || '';
                const active = kind === 'none' ? !formData.sale_ends_at : dateInputValue(formData.sale_ends_at) === dateInputValue(value);
                return (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFormData((f) => ({ ...f, sale_ends_at: value }))}
                    className={`rounded-full px-3.5 py-2 text-sm font-semibold transition ${active ? 'bg-orange-600 text-white' : 'bg-white text-ink-soft ring-1 ring-stone-200 hover:bg-stone-50'}`}
                  >
                    {label}
                  </button>
                );
              })}
              <input
                type="date"
                aria-label="Date de fin de la promo"
                className="shop-input w-auto py-2 text-sm"
                min={dateInputValue(new Date().toISOString())}
                value={dateInputValue(formData.sale_ends_at)}
                onChange={(e) => setFormData((f) => ({ ...f, sale_ends_at: fromDateInput(e.target.value) || '' }))}
              />
            </div>
          </div>
        )}

        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Catégorie</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Catégorie">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={formData.category === c}
                onClick={() => setFormData((f) => ({ ...f, category: c }))}
                className={`rounded-full px-3.5 py-2 text-sm font-semibold transition ${formData.category === c ? 'bg-ink text-white' : 'bg-white text-ink-soft ring-1 ring-stone-200 hover:bg-stone-50'}`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Détails facultatifs */}
        <div className="rounded-2xl border border-stone-100">
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            aria-expanded={showMore}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
          >
            <span>
              <span className="block text-sm font-bold text-ink">Plus de détails</span>
              <span className="block text-xs text-ink-muted">
                Stock : {formData.stock_quantity || 0} · description, couleurs, tailles, pack, affiliation
              </span>
            </span>
            <ChevronDown size={18} className={`shrink-0 text-ink-muted transition ${showMore ? 'rotate-180' : ''}`} />
          </button>
          {showMore && (
            <div className="space-y-4 border-t border-stone-100 p-4">
              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-stone-100 p-1" role="radiogroup" aria-label="Type de produit">
                {[
                  ['simple', 'Article simple'],
                  ['pack', 'Pack / lot'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={productType === id}
                    onClick={() => setProductType(id)}
                    className={`rounded-xl py-2.5 text-sm font-bold transition ${productType === id ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <Field label="Quantité en stock">
                <input type="number" min={0} inputMode="numeric" required className="shop-input" value={formData.stock_quantity} onChange={set('stock_quantity')} />
              </Field>
              <Field label="Description" hint="(facultatif)">
                <textarea className="shop-input h-24 resize-none" value={formData.description} onChange={set('description')} placeholder="Matière, dimensions, état, conseils…" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Couleurs" hint="(séparées par des virgules)">
                  <input className="shop-input" value={formData.colors} onChange={set('colors')} placeholder="Noir, Blanc" />
                </Field>
                <Field label="Tailles" hint="(séparées par des virgules)">
                  <input className="shop-input" value={formData.sizes} onChange={set('sizes')} placeholder="M, L, XL" />
                </Field>
              </div>
              <Field label="Commission affilié (%)" hint="(facultatif, de 1 à 50)">
                <input type="number" min={1} max={50} inputMode="numeric" className="shop-input" value={formData.affiliate_rate} onChange={set('affiliate_rate')} placeholder="10" />
                <span className="mt-1.5 block text-sm text-ink-muted">
                  {parseRate(formData.affiliate_rate) && Number(formData.price) > 0
                    ? `Un affilié gagne ${affiliateGain(formData.sale_price || formData.price, formData.affiliate_rate).toLocaleString('fr-FR')} F par vente livrée, à votre charge.`
                    : 'Des affiliés partagent cet article ; vous leur versez ce pourcentage sur chaque vente livrée.'}
                </span>
              </Field>
            </div>
          )}
        </div>

        {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700" role="alert">{error}</p>}

        <div className="sticky bottom-0 -mx-6 -mb-6 flex flex-wrap gap-3 border-t border-stone-100 bg-white px-6 py-4">
          <button type="button" onClick={onClose} className="shop-btn-ghost">{published.length ? 'Terminer' : 'Annuler'}</button>
          {isNew && (
            <button type="button" disabled={processing} onClick={() => save(true)} className="shop-btn-ghost flex-1 whitespace-nowrap">
              Publier + un autre
            </button>
          )}
          <button disabled={processing} type="submit" className="shop-btn-primary flex-1 whitespace-nowrap">
            {processing && <Loader2 className="animate-spin" size={18} />}
            {processing ? 'Enregistrement…' : productToEdit ? 'Enregistrer' : 'Mettre en vente'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
