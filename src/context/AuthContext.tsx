"use client";

import { createContext, useContext, useEffect, useState, useRef, useCallback, useMemo } from "react";
import { onAuthStateChanged, User, signOut as firebaseSignOut, getIdTokenResult, setPersistence, browserLocalPersistence } from "firebase/auth";
import { doc, getDoc, onSnapshot, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { useRouter } from "next/navigation";
import { LogOut, ShieldAlert, Clock } from "lucide-react";
import { SUPER_ADMIN_EMAILS } from "@/lib/permissions";

interface AuthContextType {
  user: User | null;
  userData: any | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  userData: null,
  loading: true,
  signOut: async () => { },
});

// ── Délais d'inactivité par rôle (en ms) ──────────────────────────────────────
// Admin / Sub-admin   : 15 min
// Fournisseur         : 30 min
// Livreur             : 2 heures
// Client              : illimité (e-commerce standard)
// ─────────────────────────────────────────────────────────────────────────────
const WARN_BEFORE_MS = 60 * 1000; // avertissement 1 min avant

function getTimeoutMs(role: string | undefined): number | null {
  if (!role) return null;
  // Sur téléphone / appareil mobile, garder le compte connecté en permanence (pas de déconnexion d'inactivité)
  if (typeof window !== "undefined") {
    const isMobileDevice =
      /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
      window.matchMedia?.("(max-width: 768px)")?.matches;
    if (isMobileDevice) return null;
  }
  const r = role.toLowerCase();
  if (r === "super_admin" || r === "admin" || r === "sub_admin") return 15 * 60 * 1000;
  if (r === "supplier" || r === "sub_supplier") return 30 * 60 * 1000;
  if (r === "driver") return 2 * 60 * 60 * 1000;
  return null; // client → pas de timeout
}

// ── Composant Modal d'avertissement ──────────────────────────────────────────
function SessionWarningModal({
  countdown,
  onStay,
  onLeave,
}: {
  countdown: number;
  onStay: () => void;
  onLeave: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-[#0F1D27] border border-orange-500/40 rounded-3xl shadow-2xl p-6 text-center transition-all">
        {/* Icône */}
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-orange-500/15 border border-orange-500/30 flex items-center justify-center">
          <ShieldAlert size={32} className="text-orange-400" />
        </div>

        {/* Texte */}
        <h2 className="text-xl font-bold text-white mb-2">Session sur le point d'expirer</h2>
        <p className="text-sm text-gray-400 mb-5">
          Vous allez être déconnecté automatiquement pour inactivité dans :
        </p>

        {/* Compte à rebours */}
        <div className="mb-6">
          <div className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-orange-500/10 border border-orange-500/30">
            <Clock size={20} className="text-orange-400" />
            <span className="text-4xl font-black text-orange-400 tabular-nums">
              {String(countdown).padStart(2, "0")}s
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={onLeave}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-white/5 hover:bg-white/10 text-gray-400 rounded-xl text-sm font-medium transition-all border border-white/10"
          >
            <LogOut size={15} />
            Déconnexion
          </button>
          <button
            onClick={onStay}
            className="flex-1 py-2.5 bg-primary hover:bg-primary-light text-white font-bold rounded-xl text-sm transition-all shadow-lg shadow-primary/20"
          >
            Rester connecté
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [showWarning, setShowWarning] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const router = useRouter();

  const warningTimer = useRef<NodeJS.Timeout | null>(null);

  // ── Déconnexion effective ──
  const performSignOut = useCallback(async (reason: "inactivity" | "manual" = "manual") => {
    setShowWarning(false);
    if (user) {
      setDoc(doc(db, "users", user.uid), {
        isOnline: false,
        lastConnection: serverTimestamp(),
      }, { merge: true }).catch(() => { });
    }
    await firebaseSignOut(auth);
    router.push(reason === "inactivity" ? "/login?reason=inactivity" : "/login");
  }, [user, router]);

  // ── Compte à rebours dédié (modal actif) ──
  useEffect(() => {
    if (!showWarning) {
      setCountdown(60);
      return;
    }

    setCountdown(60);
    let remaining = 60;
    const interval = setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        performSignOut("inactivity");
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [showWarning, performSignOut]);

  // ── Rester connecté (ferme la modal et relance le timer) ──
  const handleStay = useCallback(() => {
    setShowWarning(false);
    setCountdown(60);
    window.dispatchEvent(new Event("mousemove"));
  }, []);

  // ── Setup du timer d'inactivité ──
  useEffect(() => {
    const timeoutMs = getTimeoutMs(userData?.role);
    if (!user || !timeoutMs) {
      if (warningTimer.current) clearTimeout(warningTimer.current);
      return;
    }

    const warnAt = Math.max(timeoutMs - WARN_BEFORE_MS, 10000);
    let lastResetAt = 0;

    const resetInactivity = () => {
      // Si la modal est déjà affichée, l'utilisateur doit cliquer explicitement sur "Rester connecté"
      if (showWarning) return;

      // Throttle à 10s pour éviter de recréer un timer à chaque pixel de scroll/mousemove
      const now = Date.now();
      if (lastResetAt > 0 && now - lastResetAt < 10000) return;
      lastResetAt = now;

      if (warningTimer.current) clearTimeout(warningTimer.current);
      warningTimer.current = setTimeout(() => {
        setShowWarning(true);
      }, warnAt);
    };

    const events = ["mousemove", "keydown", "scroll", "touchstart", "click"];
    events.forEach(e => window.addEventListener(e, resetInactivity, { passive: true }));
    resetInactivity();

    return () => {
      if (warningTimer.current) clearTimeout(warningTimer.current);
      events.forEach(e => window.removeEventListener(e, resetInactivity));
    };
  }, [user, userData?.role, showWarning]);

  // ── Auth state listener (Optimized ultra-fast sync + persistent mobile session) ──
  useEffect(() => {
    let unsubscribeUserDoc: (() => void) | null = null;

    if (auth) {
      setPersistence(auth, browserLocalPersistence).catch(() => { });
    }

    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      if (unsubscribeUserDoc) {
        unsubscribeUserDoc();
        unsubscribeUserDoc = null;
      }

      if (!currentUser) {
        setUserData(null);
        setLoading(false);
        return;
      }

      const userEmail = (currentUser.email || "").toLowerCase().trim();
      const isSuper = SUPER_ADMIN_EMAILS.includes(userEmail);

      // Fast optimistic default so pages don't block
      if (isSuper) {
        setUserData((prev: any) => prev || { role: "SUPER_ADMIN", email: currentUser.email, displayName: currentUser.displayName || "Super Admin" });
      }

      try {
        // Lire les custom claims du token en parallèle (filet de sécurité si le doc Firestore n'existe pas encore)
        let claimRole: string | null = null;
        try {
          const tokenRes = await getIdTokenResult(currentUser);
          if (typeof tokenRes?.claims?.role === "string" && tokenRes.claims.role.trim()) {
            claimRole = tokenRes.claims.role.trim();
          }
        } catch {
          // ignore
        }

        const fallbackRole = isSuper ? "SUPER_ADMIN" : claimRole || "CLIENT";
        const fallbackRoleUpper = fallbackRole.toUpperCase();
        const inferredRayon =
          fallbackRoleUpper === "SUPPLIER_IMMO"
            ? "immo"
            : fallbackRoleUpper === "SUPPLIER_MODE"
              ? "mode"
              : fallbackRoleUpper === "SUPPLIER_SAVEURS"
                ? "saveurs"
                : fallbackRoleUpper === "SUPPLIER_CONNECT"
                  ? "connect"
                  : undefined;
        const buildFallbackProfile = () => ({
          uid: currentUser.uid,
          role: fallbackRole,
          email: currentUser.email,
          displayName: currentUser.displayName || currentUser.email?.split("@")[0] || "Client",
          ...(fallbackRoleUpper.startsWith("SUPPLIER")
            ? {
              accountType: "SUPPLIER",
              isSupplier: true,
              ...(inferredRayon ? { rayon: inferredRayon, assignedRayons: [inferredRayon] } : {}),
            }
            : {}),
        });

        let hadExistingDoc = false;
        let unsubscribeParentDoc: (() => void) | null = null;
        let lastParentId: string | null = null;
        let latestChildData: Record<string, any> | null = null;
        let latestResolvedRole = fallbackRole;
        let latestParentData: Record<string, any> | null = null;

        const mergeParentStoreData = (childData: Record<string, any>, resolvedRole: string, parentData?: Record<string, any> | null) => {
          if (!parentData) {
            setUserData({ ...childData, role: resolvedRole });
            return;
          }
          const parentOfficial = Boolean(parentData.isOfficialAdminStore || parentData.isAdminSupplier);
          setUserData({
            ...childData,
            role: resolvedRole,
            parentIsOfficialAdminStore: parentOfficial,
            isOfficialAdminStore: Boolean(childData.isOfficialAdminStore || parentOfficial),
            isAdminSupplier: Boolean(childData.isAdminSupplier || parentOfficial),
            subscriptionStatus: parentOfficial ? "ACTIVE" : (parentData.subscriptionStatus || childData.subscriptionStatus),
            subscriptionEndDate: parentOfficial ? null : (parentData.subscriptionEndDate ?? childData.subscriptionEndDate),
            isBlocked: parentOfficial ? false : (parentData.isBlocked ?? childData.isBlocked),
            isSuspended: parentOfficial ? false : (parentData.isSuspended ?? childData.isSuspended),
            manuallyBlockedByAdmin: parentOfficial ? false : (parentData.manuallyBlockedByAdmin ?? childData.manuallyBlockedByAdmin),
            assignedRayons: (Array.isArray(childData.assignedRayons) && childData.assignedRayons.length > 0)
              ? childData.assignedRayons
              : (parentData.assignedRayons || (parentData.rayon ? [parentData.rayon] : undefined)),
            rayon: childData.rayon || parentData.rayon,
            serviceAttached: childData.serviceAttached || parentData.serviceAttached || parentData.rayon,
          });
        };

        unsubscribeUserDoc = onSnapshot(
          doc(db, "users", currentUser.uid),
          (docSnap) => {
            if (docSnap.exists()) {
              hadExistingDoc = true;
              const data = docSnap.data();
              // Verrou anti-fuite : si le compte est marqué supprimé, couper la session immédiatement
              if (data.status === "DELETED" || data.isDeleted === true) {
                if (unsubscribeParentDoc) {
                  unsubscribeParentDoc();
                  unsubscribeParentDoc = null;
                }
                firebaseSignOut(auth).catch(() => {});
                setUser(null);
                setUserData(null);
                setLoading(false);
                router.replace("/login?reason=deleted");
                return;
              }
              let role = data.role || claimRole;
              if (isSuper) {
                role = role || "SUPER_ADMIN";
              }
              const resolvedRole = role || fallbackRole;
              latestChildData = data;
              latestResolvedRole = resolvedRole;
              const parentId = typeof data.parentSupplierId === "string" ? data.parentSupplierId.trim() : "";
              const isSub = String(resolvedRole).toUpperCase() === "SUB_SUPPLIER" && parentId.length > 0;

              if (isSub) {
                if (lastParentId !== parentId) {
                  if (unsubscribeParentDoc) {
                    unsubscribeParentDoc();
                    unsubscribeParentDoc = null;
                  }
                  lastParentId = parentId;
                  latestParentData = null;
                  getDoc(doc(db, "users", parentId))
                    .then((pSnap) => {
                      latestParentData = pSnap.exists() ? pSnap.data() : null;
                      if (latestChildData) {
                        mergeParentStoreData(latestChildData, latestResolvedRole, latestParentData);
                      }
                    })
                    .catch(() => {
                      if (latestChildData) {
                        mergeParentStoreData(latestChildData, latestResolvedRole, latestParentData);
                      }
                    });
                  unsubscribeParentDoc = onSnapshot(
                    doc(db, "users", parentId),
                    (pSnap) => {
                      latestParentData = pSnap.exists() ? pSnap.data() : null;
                      if (latestChildData) {
                        mergeParentStoreData(latestChildData, latestResolvedRole, latestParentData);
                      }
                    },
                    () => {
                      if (latestChildData) {
                        mergeParentStoreData(latestChildData, latestResolvedRole, latestParentData);
                      }
                    }
                  );
                } else {
                  mergeParentStoreData(data, resolvedRole, latestParentData);
                }
              } else {
                if (unsubscribeParentDoc) {
                  unsubscribeParentDoc();
                  unsubscribeParentDoc = null;
                  lastParentId = null;
                  latestParentData = null;
                }
                setUserData({ ...data, role: resolvedRole });
              }
            } else {
              // Si le document existait dans cette session et vient d'être supprimé par un admin, couper immédiatement l'accès !
              if (hadExistingDoc && !isSuper) {
                if (unsubscribeParentDoc) {
                  unsubscribeParentDoc();
                  unsubscribeParentDoc = null;
                }
                firebaseSignOut(auth).catch(() => {});
                setUser(null);
                setUserData(null);
                setLoading(false);
                router.replace("/login?reason=deleted");
                return;
              }
              setUserData(buildFallbackProfile());
            }
            setLoading(false);
          },
          (error) => {
            console.warn("User data listener notice:", error?.message);
            setUserData(buildFallbackProfile());
            setLoading(false);
          }
        );

        const prevUnsubUser = unsubscribeUserDoc;
        unsubscribeUserDoc = () => {
          if (unsubscribeParentDoc) {
            unsubscribeParentDoc();
            unsubscribeParentDoc = null;
          }
          prevUnsubUser();
        };
      } catch (err) {
        console.error("Auth snapshot error:", err);
        setLoading(false);
      }
    });

    return () => {
      if (unsubscribeUserDoc) unsubscribeUserDoc();
      unsubscribeAuth();
    };
  }, []);

  const signOut = useCallback(() => performSignOut("manual"), [performSignOut]);

  const authValue = useMemo(
    () => ({ user, userData, loading, signOut }),
    [user, userData, loading, signOut]
  );

  return (
    <AuthContext.Provider value={authValue}>
      {children}

      {/* Modal d'avertissement de session */}
      {showWarning && (
        <SessionWarningModal
          countdown={countdown}
          onStay={handleStay}
          onLeave={() => performSignOut("inactivity")}
        />
      )}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
