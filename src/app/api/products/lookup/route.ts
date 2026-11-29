import { NextRequest, NextResponse } from "next/server";
import { adminDb, initFirebaseAdmin } from "@/lib/firebase-admin";
import { enforceRateLimit } from "@/lib/rateLimit";
import { safeApiError } from "@/lib/sanitize";
import { getServerCaller } from "@/lib/serverAuth";
import { requireFullAdminCaller } from "@/server/guards";
import { generateProductCode, normalizeProductCode } from "@/lib/productCode";

/**
 * GET /api/products/lookup?code=RY-C48291
 * Recherche O(1) instantanée par identifiant produit (`productCode`) ou ID Firestore.
 * Fonctionne à l'échelle de 10 000+ ou 100 000+ produits pour Acheteur, Vendeur et Admin.
 */
export async function GET(req: NextRequest) {
  try {
    const rl = await enforceRateLimit(req, "api:products_lookup:GET", 60, 60);
    if (rl) return rl;

    const rawCode = req.nextUrl.searchParams.get("code") || "";
    const normalized = normalizeProductCode(rawCode);
    const trimmedRaw = rawCode.trim().replace(/^#+/, "");

    if (!normalized || normalized.length < 4) {
      return NextResponse.json(
        { success: false, error: "Veuillez saisir un numéro produit valide (ex: RY-C48291)." },
        { status: 400 }
      );
    }

    await initFirebaseAdmin();
    const caller = await getServerCaller(req).catch(() => null);

    // 1. Recherche exacte par `productCode` dans `products`
    let foundType: "product" | "property" = "product";
    let foundDoc: { id: string; data: Record<string, any> } | null = null;

    const prodSnap = await adminDb
      .collection("products")
      .where("productCode", "==", normalized)
      .limit(1)
      .get();

    if (!prodSnap.empty) {
      foundDoc = { id: prodSnap.docs[0].id, data: prodSnap.docs[0].data() || {} };
    }

    // 2. Recherche exacte par `productCode` dans `properties` (Rayon Immo)
    if (!foundDoc) {
      const propSnap = await adminDb
        .collection("properties")
        .where("productCode", "==", normalized)
        .limit(1)
        .get();
      if (!propSnap.empty) {
        foundType = "property";
        foundDoc = { id: propSnap.docs[0].id, data: propSnap.docs[0].data() || {} };
      }
    }

    // 3. Fallback par ID Firestore direct
    if (!foundDoc && trimmedRaw.length >= 6) {
      const directProd = await adminDb.collection("products").doc(trimmedRaw).get();
      if (directProd.exists) {
        foundType = "product";
        foundDoc = { id: directProd.id, data: directProd.data() || {} };
      } else {
        const directProp = await adminDb.collection("properties").doc(trimmedRaw).get();
        if (directProp.exists) {
          foundType = "property";
          foundDoc = { id: directProp.id, data: directProp.data() || {} };
        }
      }
    }

    if (!foundDoc) {
      return NextResponse.json(
        { success: false, error: `Aucun article trouvé avec l'identifiant "${normalized}".` },
        { status: 404 }
      );
    }

    // Sécurité visibilité : un article non publié n'est visible que par l'Admin ou son propre fournisseur
    const status = String(foundDoc.data.status || "PUBLISHED").toUpperCase();
    const isOwner = caller?.uid && foundDoc.data.supplierId === caller.uid;
    const isAdmin = Boolean(caller?.isAdmin);
    if (status === "REJECTED" && !isAdmin && !isOwner) {
      return NextResponse.json(
        { success: false, error: "Cet article n'est plus disponible." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      type: foundType,
      url: foundType === "property" ? `/rayon/immo?property=${foundDoc.id}` : `/product/${foundDoc.id}`,
      item: {
        id: foundDoc.id,
        ...foundDoc.data,
        productCode: foundDoc.data.productCode || normalized,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: safeApiError(error, "Erreur lors de la recherche du produit.") },
      { status: 500 }
    );
  }
}

/**
 * POST /api/products/lookup (Admin uniquement)
 * Génère automatiquement un `productCode` unique pour les anciens produits qui n'en ont pas encore.
 */
export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit(req, "api:products_lookup:POST", 10, 60);
    if (rl) return rl;

    const guard = await requireFullAdminCaller(req);
    if (!guard.ok) return guard.errorResponse!;

    await initFirebaseAdmin();
    const snap = await adminDb.collection("products").limit(400).get();

    const batch = adminDb.batch();
    let updated = 0;

    snap.forEach((docSnap: any) => {
      const d = docSnap.data() || {};
      if (!d.productCode) {
        const code = generateProductCode(d.rayon || d.category);
        batch.update(docSnap.ref, { productCode: code });
        updated++;
      }
    });

    if (updated > 0) {
      await batch.commit();
    }

    return NextResponse.json({
      success: true,
      scanned: snap.size,
      updated,
      message: `${updated} produit(s) ont reçu un identifiant unique RY-...`,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: safeApiError(error, "Erreur lors de la génération des identifiants.") },
      { status: 500 }
    );
  }
}
