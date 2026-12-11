import { adminAuth, adminDb } from "@/lib/firebase-admin";

const runWithTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`FIRESTORE_TIMEOUT:${label}`)), ms)
    ),
  ]);

export interface PurgeResult {
  authDeleted: boolean;
  deletedProducts: number;
  deletedProperties: number;
  deletedPushDevices: number;
  deletedSubscriptionRequests: number;
  deletedNotifications: number;
  deletedSubAgents: number;
}

/**
 * Suppression hermétique et définitive d'un utilisateur / fournisseur / membre Team :
 * - Révoque tous les refresh tokens + supprime le compte Firebase Auth (zéro session résiduelle)
 * - Supprime users/{uid}, suppliers/{uid}, drivers/{uid}, referrals/{uid}
 * - Supprime tous ses produits, biens immobiliers, demandes d'abonnement, appareils push et notifications
 * - Révoque et supprime les éventuels sous-agents rattachés (parentSupplierId == uid)
 */
export async function purgeUserAccountCompletely(
  uid: string,
  options?: { collectionName?: string; email?: string | null }
): Promise<PurgeResult> {
  // 0. Résoudre l'email cible (depuis options ou Firestore ou Firebase Auth) pour purger TOUT compte Auth/Firestore orphelin lié à cet email
  let rawProvidedEmail = String(options?.email || "").trim();
  let resolvedEmail = rawProvidedEmail.toLowerCase();
  if (!resolvedEmail) {
    try {
      const [uDoc, sDoc, dDoc] = await Promise.all([
        adminDb.collection("users").doc(uid).get().catch(() => null),
        adminDb.collection("suppliers").doc(uid).get().catch(() => null),
        adminDb.collection("drivers").doc(uid).get().catch(() => null),
      ]);
      const rawMail = uDoc?.data()?.email || sDoc?.data()?.email || dDoc?.data()?.email || "";
      if (rawMail) {
        rawProvidedEmail = String(rawMail).trim();
        resolvedEmail = rawProvidedEmail.toLowerCase();
      }
    } catch {}
  }
  if (!resolvedEmail) {
    try {
      const authRec = await adminAuth.getUser(uid);
      if (authRec?.email) {
        rawProvidedEmail = authRec.email.trim();
        resolvedEmail = rawProvidedEmail.toLowerCase();
      }
    } catch {}
  }

  const emailVariants = Array.from(
    new Set([resolvedEmail, rawProvidedEmail].filter((e) => typeof e === "string" && e.includes("@")))
  );
  const queryByEmail = (colName: string, fieldName = "email", maxDocs = 20) => {
    if (emailVariants.length === 0) return Promise.resolve(null);
    const colRef = adminDb.collection(colName);
    const q =
      emailVariants.length === 1
        ? colRef.where(fieldName, "==", emailVariants[0])
        : colRef.where(fieldName, "in", emailVariants.slice(0, 10));
    return runWithTimeout<any>(q.select().limit(maxDocs).get(), 5000, `${colName}.${fieldName}`).catch(() => null);
  };

  // 1. Tuer la session Auth (par UID + par Email si un compte Auth différent porte cet email) + récupérer les refs EN PARALLÈLE
  const [
    authDeleted,
    productsSnap,
    propertiesSnap,
    pushDevicesSnap,
    subRequestsSnap,
    subPaymentRequestsSnap,
    notifsSnap,
    supplierNotifsSnap,
    clientNotifsSnap,
    subAgentsSnap,
    driversByParentSnap,
    duplicateUsersByEmailSnap,
    duplicateSuppliersByEmailSnap,
    duplicateDriversByEmailSnap,
    referralsByEmailSnap,
    referralInvitesByEmailSnap,
  ]: [boolean, any, any, any, any, any, any, any, any, any, any, any, any, any, any, any] = await Promise.all([
    (async () => {
      let deletedByUid = false;
      try {
        await adminAuth.revokeRefreshTokens(uid).catch(() => {});
        await adminAuth.deleteUser(uid);
        deletedByUid = true;
      } catch (authErr: any) {
        if (authErr?.code === "auth/user-not-found") {
          deletedByUid = true;
        } else {
          console.warn("[purgeUserAccount] Auth delete by uid warning:", authErr?.message);
        }
      }

      // Vérification supplémentaire par EMAIL : libère l'adresse email dans Firebase Auth même si l'UID Auth différait du docId Firestore
      for (const emailCandidate of emailVariants) {
        try {
          const byEmail = await adminAuth.getUserByEmail(emailCandidate);
          if (byEmail?.uid) {
            await adminAuth.revokeRefreshTokens(byEmail.uid).catch(() => {});
            await adminAuth.deleteUser(byEmail.uid);
            deletedByUid = true;
          }
        } catch (emailAuthErr: any) {
          if (emailAuthErr?.code !== "auth/user-not-found") {
            console.warn("[purgeUserAccount] Auth delete by email warning:", emailAuthErr?.message);
          }
        }
      }

      return deletedByUid;
    })(),
    runWithTimeout<any>(
      adminDb.collection("products").where("supplierId", "==", uid).select().limit(200).get(),
      8000,
      "products.refs"
    ).catch(() => null),
    runWithTimeout<any>(
      adminDb.collection("properties").where("supplierId", "==", uid).select().limit(200).get(),
      8000,
      "properties.refs"
    ).catch(() => null),
    runWithTimeout<any>(
      adminDb.collection("push_devices").where("boundUid", "==", uid).select().limit(50).get(),
      6000,
      "push_devices.refs"
    ).catch(() => null),
    runWithTimeout<any>(
      adminDb.collection("subscription_requests").where("supplierId", "==", uid).select().limit(100).get(),
      6000,
      "subscription_requests.refs"
    ).catch(() => null),
    runWithTimeout<any>(
      adminDb.collection("subscription_payment_requests").where("supplierId", "==", uid).select().limit(100).get(),
      6000,
      "subscription_payment_requests.refs"
    ).catch(() => null),
    runWithTimeout<any>(
      adminDb.collection("inapp_notifications").where("userId", "==", uid).select().limit(100).get(),
      6000,
      "inapp_notifications.userId"
    ).catch(() => null),
    runWithTimeout<any>(
      adminDb.collection("inapp_notifications").where("supplierId", "==", uid).select().limit(100).get(),
      6000,
      "inapp_notifications.supplierId"
    ).catch(() => null),
    runWithTimeout<any>(
      adminDb.collection("inapp_notifications").where("clientId", "==", uid).select().limit(100).get(),
      6000,
      "inapp_notifications.clientId"
    ).catch(() => null),
    runWithTimeout<any>(
      adminDb.collection("users").where("parentSupplierId", "==", uid).select().limit(50).get(),
      6000,
      "sub_agents.refs"
    ).catch(() => null),
    runWithTimeout<any>(
      adminDb.collection("drivers").where("parentSupplierId", "==", uid).select().limit(50).get(),
      6000,
      "drivers.parent"
    ).catch(() => null),
    queryByEmail("users", "email", 20),
    queryByEmail("suppliers", "email", 20),
    queryByEmail("drivers", "email", 20),
    queryByEmail("referrals", "filleulEmail", 20),
    queryByEmail("referral_invites", "email", 20),
  ]);

  // 2. Collecter toutes les références Firestore à effacer (en respectant la limite de 450 ops/batch)
  const refsToDelete: any[] = [
    adminDb.collection("users").doc(uid),
    adminDb.collection("suppliers").doc(uid),
    adminDb.collection("drivers").doc(uid),
    adminDb.collection("referrals").doc(uid),
  ];

  const allowedCollections = ["users", "suppliers", "drivers"];
  if (options?.collectionName && allowedCollections.includes(options.collectionName)) {
    refsToDelete.push(adminDb.collection(options.collectionName).doc(uid));
  }

  const pushRefs = (snap: any) => {
    if (!snap || typeof snap.forEach !== "function") return 0;
    let count = 0;
    snap.forEach((docSnap: any) => {
      refsToDelete.push(docSnap.ref);
      count++;
    });
    return count;
  };

  const deletedProducts = pushRefs(productsSnap);
  const deletedProperties = pushRefs(propertiesSnap);
  const deletedPushDevices = pushRefs(pushDevicesSnap);
  const deletedSubscriptionRequests = pushRefs(subRequestsSnap) + pushRefs(subPaymentRequestsSnap);
  const deletedNotifications = pushRefs(notifsSnap) + pushRefs(supplierNotifsSnap) + pushRefs(clientNotifsSnap);
  pushRefs(driversByParentSnap);
  pushRefs(duplicateUsersByEmailSnap);
  pushRefs(duplicateSuppliersByEmailSnap);
  pushRefs(duplicateDriversByEmailSnap);
  pushRefs(referralsByEmailSnap);
  pushRefs(referralInvitesByEmailSnap);

  // Supprimer aussi tout compte Auth correspondant aux docId doublons trouvés par email (ex: docId != uid)
  const duplicateAuthIds: string[] = [];
  for (const snap of [duplicateUsersByEmailSnap, duplicateSuppliersByEmailSnap, duplicateDriversByEmailSnap]) {
    if (snap && typeof snap.forEach === "function") {
      snap.forEach((docSnap: any) => {
        if (docSnap.id && docSnap.id !== uid) {
          duplicateAuthIds.push(docSnap.id);
        }
      });
    }
  }
  if (duplicateAuthIds.length > 0) {
    await Promise.allSettled(
      Array.from(new Set(duplicateAuthIds)).map(async (dupId) => {
        await adminAuth.revokeRefreshTokens(dupId).catch(() => {});
        await adminAuth.deleteUser(dupId).catch(() => {});
      })
    );
  }

  // Supprimer aussi les sous-agents rattachés à ce fournisseur dans Auth & Firestore
  const subAgentIds: string[] = [];
  if (subAgentsSnap && typeof subAgentsSnap.forEach === "function") {
    subAgentsSnap.forEach((docSnap: any) => {
      if (docSnap.id !== uid) {
        subAgentIds.push(docSnap.id);
        refsToDelete.push(docSnap.ref);
      }
    });
  }

  if (subAgentIds.length > 0) {
    await Promise.allSettled(
      subAgentIds.map(async (subId) => {
        await adminAuth.revokeRefreshTokens(subId).catch(() => {});
        await adminAuth.deleteUser(subId).catch(() => {});
      })
    );
  }

  // Dédupliquer les chemins pour éviter des opérations en double
  const seenPaths = new Set<string>();
  const uniqueRefs = refsToDelete.filter((ref) => {
    const p = ref?.path || "";
    if (!p || seenPaths.has(p)) return false;
    seenPaths.add(p);
    return true;
  });

  // Exécuter les suppressions par lots de 400
  const CHUNK_SIZE = 400;
  for (let i = 0; i < uniqueRefs.length; i += CHUNK_SIZE) {
    const chunk = uniqueRefs.slice(i, i + CHUNK_SIZE);
    const batch = adminDb.batch();
    for (const ref of chunk) {
      batch.delete(ref);
    }
    await runWithTimeout(batch.commit(), 10000, `purge.batch.${i}`);
  }

  return {
    authDeleted,
    deletedProducts,
    deletedProperties,
    deletedPushDevices,
    deletedSubscriptionRequests,
    deletedNotifications,
    deletedSubAgents: subAgentIds.length,
  };
}
