/**
 * Résout le Sender ID SMS agréé d'un fournisseur / utilisateur uniquement depuis ses métadonnées Firestore.
 * Aucun nom de client ni email spécifique n'est codé en dur (conformité SaaS multi-tenant).
 */
export function resolveSmsSenderId(
  profile?: {
    senderId?: string | null;
    smsSenderId?: string | null;
    customSenderId?: string | null;
  } | null,
  fallback = "Rayon"
): string {
  const raw = profile?.senderId || profile?.smsSenderId || profile?.customSenderId || "";
  const cleaned = String(raw).replace(/[^a-zA-Z0-9]/g, "").slice(0, 11);
  return cleaned || fallback;
}
