import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';

// Note publique d'une boutique ({ count, average, stars, reviews }) ; null tant que rien n'est chargé
// ou si les avis ne sont pas encore activés côté serveur.
export function useStoreReviews(storeId, limit = 10) {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!storeId) return undefined;
    let alive = true;
    supabase.rpc('get_store_reviews', { p_store_id: storeId, p_limit: limit }).then(({ data: res, error }) => {
      if (alive && !error && res) setData(res);
    });
    return () => { alive = false; };
  }, [storeId, limit]);
  return data;
}
