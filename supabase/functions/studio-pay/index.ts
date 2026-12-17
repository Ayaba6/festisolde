// Crée une facture LigdiCash pour une demande du Studio pub (vidéos à l'unité ou formule Pro).
// Appelée depuis le Studio : supabase.functions.invoke('studio-pay', { body: { request_id } })
// Le montant vient de la demande enregistrée en base (studio_prepare_payment), jamais du navigateur.
// Les droits sont activés par confirm_payment dès que LigdiCash confirme le paiement.
import { adminClient, corsHeaders, createInvoice, env, json, UUID_RE } from "../_shared/ligdicash.ts";

const MAX_ATTEMPTS_PER_HOUR = 6;

// Retour sur le domaine d'où vient le vendeur (sa session y est ouverte), s'il est autorisé.
function returnBase(req: Request): string {
  const origin = req.headers.get("origin") ?? "";
  const allowed = (Deno.env.get("ALLOWED_ORIGINS") ?? env("SITE_URL")).split(",").map((s) => s.trim());
  return (allowed.includes(origin) ? origin : env("SITE_URL")).replace(/\/$/, "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "Méthode non autorisée" }, 405);

  try {
    const db = adminClient();
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: auth } = await db.auth.getUser(jwt);
    if (!auth?.user) return json(req, { error: "Connectez-vous à votre espace vendeur." }, 401);

    const { request_id } = await req.json().catch(() => ({}));
    if (typeof request_id !== "string" || !UUID_RE.test(request_id)) {
      return json(req, { error: "Demande invalide." }, 400);
    }

    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await db
      .from("payments")
      .select("id", { count: "exact", head: true })
      .eq("studio_request_id", request_id)
      .gte("created_at", since);
    if ((count ?? 0) >= MAX_ATTEMPTS_PER_HOUR) {
      return json(req, { error: "Trop de tentatives de paiement, réessayez dans une heure." }, 429);
    }

    // Vérifie que la demande appartient au vendeur et n'est pas déjà traitée ; renvoie le montant.
    const { data: amount, error: prepErr } = await db.rpc("studio_prepare_payment", {
      p_request_id: request_id,
      p_user: auth.user.id,
    });
    if (prepErr) return json(req, { error: prepErr.message }, 409);
    if (!(Number(amount) > 0)) return json(req, { error: "Rien à payer." }, 409);

    const { data: request } = await db
      .from("studio_requests")
      .select("plan, quantity, stores(name)")
      .eq("id", request_id)
      .single();
    // deno-lint-ignore no-explicit-any
    const storeName = (request as any)?.stores?.name ?? "Vendeur";
    const label = request?.plan === "pro"
      ? `Studio pub Pro (${30 * Number(request?.quantity ?? 1)} jours)`
      : `Studio pub : ${request?.quantity ?? 1} vidéo(s) sans filigrane`;

    const { data: payment, error: payErr } = await db
      .from("payments")
      .insert({ studio_request_id: request_id, amount })
      .select("id")
      .single();
    if (payErr || !payment) throw payErr ?? new Error("Création du paiement impossible");

    const site = returnBase(req);
    const fnBase = `${env("SUPABASE_URL").replace(/\/$/, "")}/functions/v1`;
    const { token, paymentUrl } = await createInvoice({
      transactionId: payment.id,
      amount: Number(amount),
      description: `${label} – ${storeName}`,
      customerFirstname: storeName,
      storeName: "FestiSolde – Studio pub",
      returnUrl: `${site}/studio?pid=${payment.id}`,
      cancelUrl: `${site}/studio?pid=${payment.id}&annule=1`,
      callbackUrl: `${fnBase}/ligdicash-callback?pid=${payment.id}`,
    });

    await db.from("payments").update({ ligdicash_token: token, updated_at: new Date().toISOString() }).eq("id", payment.id);

    return json(req, { payment_id: payment.id, payment_url: paymentUrl, amount: Number(amount) });
  } catch (e) {
    console.error("studio-pay", e);
    return json(req, { error: e instanceof Error ? e.message : "Erreur inattendue." }, 500);
  }
});
