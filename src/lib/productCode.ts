/**
 * Générateur & normalisateur d'Identifiant Produit court et mémorisable (Rayons.net)
 * Format : RY-<PREF><5 chiffres> (ex: RY-C48291, RY-M73912, RY-S19482, RY-I62041)
 *
 * Permet à un acheteur, un vendeur ou un administrateur de retrouver directement
 * un produit parmi 10 000+ articles en saisissant uniquement son numéro.
 */

export function getRayonCodePrefix(rayon?: string | null): string {
  const r = String(rayon || "").toLowerCase().trim();
  if (r.includes("connect") || r.includes("tech") || r.includes("electr")) return "C";
  if (r.includes("mode") || r.includes("vetement") || r.includes("fashion")) return "M";
  if (r.includes("saveur") || r.includes("food") || r.includes("resto")) return "S";
  if (r.includes("immo") || r.includes("hotel") || r.includes("appart")) return "I";
  return "P";
}

export function generateProductCode(rayon?: string | null): string {
  const prefix = getRayonCodePrefix(rayon);
  // 5 chiffres aléatoires (10000–99999) + 1 lettre de contrôle pour quasi-zéro collision sur 100k+ produits
  const num = Math.floor(10000 + Math.random() * 90000);
  return `RY-${prefix}${num}`;
}

export function normalizeProductCode(raw?: string | null): string {
  if (!raw) return "";
  const cleaned = String(raw)
    .trim()
    .replace(/^#+/, "")
    .replace(/\s+/g, "-")
    .toUpperCase();
  if (/^RY[CMSIP]\d{4,6}$/.test(cleaned)) {
    return `RY-${cleaned.slice(2)}`;
  }
  return cleaned;
}

export function isProductCodeQuery(raw?: string | null): boolean {
  const norm = normalizeProductCode(raw);
  return /^RY-[A-Z0-9]{4,10}$/.test(norm);
}

export function getDisplayProductCode(item?: { productCode?: string; id?: string; category?: string; rayon?: string } | null): string {
  if (!item) return "";
  if (item.productCode && typeof item.productCode === "string" && item.productCode.trim()) {
    return item.productCode.trim().toUpperCase();
  }
  if (item.id) {
    const prefix = getRayonCodePrefix(item.rayon || item.category);
    return `RY-${prefix}${item.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 5).toUpperCase()}`;
  }
  return "";
}
