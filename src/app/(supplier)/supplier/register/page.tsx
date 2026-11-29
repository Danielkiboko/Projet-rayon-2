"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { 
  ArrowLeft, 
  CheckCircle2, 
  ShieldCheck, 
  CreditCard, 
  Smartphone, 
  Store, 
  Building2, 
  Sparkles, 
  Check, 
  Lock, 
  AlertCircle, 
  ArrowRight,
  UserCheck,
  PackageCheck,
  Receipt,
  Clock,
  MapPin,
  ChevronRight
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { recordSubscriptionDeposit } from "@/lib/accountingLedger";
import { DEFAULT_MONTHLY_DEPOSIT } from "@/lib/supplierSubscription";
import { buildVisaPaymentUrl, VisaPaymentConfig } from "@/lib/visaPayments";

// Helper OTP / mot de passe provisoire
const generateRandomPassword = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let password = "";
  for (let i = 0; i < 6; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
};

// Helper référence de paiement
const generatePaymentRef = () => {
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `RAY-DEP-${new Date().getFullYear()}-${rand}`;
};

export default function SupplierRegisterPage() {
  const { user, userData } = useAuth();
  const router = useRouter();

  // Étape 1 : PAIEMENT DES FRAIS D'ABONNEMENT ($50) D'ABORD
  // Étape 2 : INFORMATIONS DE L'ENTREPRISE & BOUTIQUE
  const [step, setStep] = useState<1 | 2>(1);

  // Données de contact / identification
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // Données de paiement Étape 1
  const [paymentMethod, setPaymentMethod] = useState<"mobile_money" | "card">("mobile_money");
  const [visaConfig, setVisaConfig] = useState<VisaPaymentConfig | null>(null);

  useEffect(() => {
    fetch("/api/payments/visa-config")
      .then((r) => r.json())
      .then((json) => {
        if (json?.success && json.config) setVisaConfig(json.config);
      })
      .catch(() => {});
  }, []);
  const [mobileOperator, setMobileOperator] = useState<"mpesa" | "orange" | "airtel">("mpesa");
  const [paymentPhone, setPaymentPhone] = useState("");
  const [operatorTxRef, setOperatorTxRef] = useState("");
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [paidPaymentRef, setPaidPaymentRef] = useState<string>("");
  const [restoredFromCrash, setRestoredFromCrash] = useState(false);

  // Données de l'entreprise Étape 2
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [businessType, setBusinessType] = useState("COMMERCE");
  const [commune, setCommune] = useState("Gombe");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [generatedTempPassword, setGeneratedTempPassword] = useState("");

  // Code promo / parrainage
  const [promoCode, setPromoCode] = useState("");
  const [promoValidating, setPromoValidating] = useState(false);
  const [promoValidation, setPromoValidation] = useState<{
    valid: boolean;
    ownerName?: string;
    discount?: number;
    message?: string;
  } | null>(null);

  const hasValidPromo = Boolean(promoValidation?.valid);
  const promoDiscount = hasValidPromo ? 10 : 0;
  const effectiveDeposit = Math.max(0, DEFAULT_MONTHLY_DEPOSIT - promoDiscount); // 40 USD si code promo, sinon 50 USD

  const handleValidatePromoCode = async (codeToTest: string) => {
    const clean = codeToTest.trim().toUpperCase();
    if (!clean) {
      setPromoValidation(null);
      return;
    }
    setPromoValidating(true);
    try {
      const res = await fetch(`/api/referrals/validate?code=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (data.valid) {
        setPromoValidation({
          valid: true,
          ownerName: data.ownerName,
          discount: data.discount,
          message: data.message,
        });
      } else {
        setPromoValidation({
          valid: false,
          message: data.error || "Code promo ou de parrainage introuvable.",
        });
      }
    } catch {
      setPromoValidation({
        valid: false,
        message: "Erreur lors de la vérification du code.",
      });
    } finally {
      setPromoValidating(false);
    }
  };

  // Reprise automatique anti-coupure (si la connexion ou le téléphone a coupé après l'Étape 1)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem("rayons_supplier_reg_draft_v1");
      if (!raw) return;
      const draft = JSON.parse(raw);
      const maxAgeMs = 48 * 60 * 60 * 1000;
      if (draft?.paidPaymentRef && draft?.savedAt && Date.now() - draft.savedAt < maxAgeMs) {
        if (draft.email) setEmail(draft.email);
        if (draft.phone) setPhone(draft.phone);
        if (draft.paymentPhone) setPaymentPhone(draft.paymentPhone);
        if (draft.paymentMethod) setPaymentMethod(draft.paymentMethod);
        if (draft.mobileOperator) setMobileOperator(draft.mobileOperator);
        if (draft.operatorTxRef) setOperatorTxRef(draft.operatorTxRef);
        if (draft.promoCode) setPromoCode(draft.promoCode);
        setPaidPaymentRef(draft.paidPaymentRef);
        setStep(2);
        setRestoredFromCrash(true);
      } else {
        localStorage.removeItem("rayons_supplier_reg_draft_v1");
      }
    } catch {}
  }, []);

  // Détection du paramètre ?ref= ou ?promo= dans l'URL
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get("ref") || params.get("promo");
      if (ref) {
        const cleanRef = ref.trim().toUpperCase();
        setPromoCode(cleanRef);
        handleValidatePromoCode(cleanRef);
      }
    }
  }, []);

  // Pré-remplissage si client déjà authentifié
  useEffect(() => {
    if (user) {
      if (user.email && !email) setEmail(user.email);
      if (user.displayName && !name) setName(user.displayName);
      if (userData?.name && !name) setName(userData.name);
      if (userData?.phone && !phone) {
        setPhone(userData.phone);
        setPaymentPhone(userData.phone);
      }
      if (userData?.company && !company) setCompany(userData.company);
    }
  }, [user, userData]);

  // ─────────────────────────────────────────────────────────────
  // ÉTAPE 1 : TRAITEMENT DU PAIEMENT DE L'ABONNEMENT ($50)
  // ─────────────────────────────────────────────────────────────
  const handleProcessPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email.trim()) {
      setError("Veuillez renseigner votre adresse email pour associer le reçu d'abonnement.");
      return;
    }

    if (paymentMethod === "mobile_money" && !paymentPhone.trim()) {
      setError("Veuillez renseigner votre numéro Mobile Money pour effectuer le débit.");
      return;
    }

    if (paymentMethod === "card") {
      if (!visaConfig?.enabled || !visaConfig.subscriptionUrl) {
        setError("Le paiement par carte Visa n'est pas encore activé. Veuillez régler par Mobile Money.");
        return;
      }
      const visaUrl = buildVisaPaymentUrl(visaConfig.subscriptionUrl, {
        referenceId: `sub_${user?.uid || "candidate"}`,
        email: email.trim(),
        amount: effectiveDeposit,
        currency: "USD",
      });
      if (visaUrl) {
        window.open(visaUrl, "_blank", "noopener,noreferrer");
      }
    }

    setIsProcessingPayment(true);

    try {
      const cleanOperatorRef = operatorTxRef.trim();
      const ref = cleanOperatorRef.length >= 4 ? cleanOperatorRef : generatePaymentRef();

      // 1. Graver IMMÉDIATEMENT la trace serveur anti-coupure (avant même la fin du paiement ou l'Étape 2)
      try {
        const token = user ? await user.getIdToken().catch(() => null) : null;
        await fetch("/api/supplier/payment-intent", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            reference: ref,
            operatorTxRef: cleanOperatorRef || undefined,
            email: email.trim(),
            phone: phone.trim() || paymentPhone.trim(),
            paymentPhone: paymentPhone.trim() || phone.trim(),
            paymentMethod,
            operator: paymentMethod === "card" ? "VISA" : mobileOperator.toUpperCase(),
            amount: effectiveDeposit,
            promoCode: promoCode.trim() || undefined,
          }),
        });
      } catch (intentErr) {
        console.warn("Trace anti-coupure non bloquante:", intentErr);
      }

      // 2. Sauvegarder le brouillon en localStorage pour reprise instantanée en cas de coupure réseau/batterie
      try {
        localStorage.setItem(
          "rayons_supplier_reg_draft_v1",
          JSON.stringify({
            paidPaymentRef: ref,
            email: email.trim(),
            phone: phone.trim() || paymentPhone.trim(),
            paymentPhone: paymentPhone.trim() || phone.trim(),
            paymentMethod,
            mobileOperator,
            operatorTxRef: cleanOperatorRef,
            promoCode: promoCode.trim(),
            savedAt: Date.now(),
          })
        );
      } catch {}

      setPaidPaymentRef(ref);

      // Si le téléphone général n'est pas encore défini, prendre le numéro de paiement
      if (!phone && paymentPhone) {
        setPhone(paymentPhone);
      }

      // Passer à l'Étape 2 (Présentation du projet & de l'activité pour évaluation admin)
      // Aucun rayon ni rôle fournisseur n'est attribué avant l'évaluation de l'administration.
      setStep(2);
    } catch (err: any) {
      setError(err.message || "Erreur lors du traitement du paiement.");
    } finally {
      setIsProcessingPayment(false);
    }
  };

  // ─────────────────────────────────────────────────────────────
  // ÉTAPE 2 : PRÉSENTATION DU PROJET & ENVOI POUR ÉVALUATION ADMIN
  // ─────────────────────────────────────────────────────────────
  const handleFinalizeCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    if (!name.trim() || !company.trim()) {
      setError("Veuillez renseigner le nom du responsable et le nom de votre boutique.");
      setIsLoading(false);
      return;
    }

    if (!description.trim() || description.trim().length < 15) {
      setError("Veuillez expliquer clairement votre projet ou ce que vous vendez (minimum 15 caractères) afin que l'administration puisse vous attribuer le bon rayon.");
      setIsLoading(false);
      return;
    }

    const depositAmount = effectiveDeposit; // $40 si promo, sinon $50 USD

    const methodStr = paymentMethod === "mobile_money" 
      ? `Mobile Money (${mobileOperator.toUpperCase()} - ${paymentPhone})` 
      : "Carte Bancaire Visa/Mastercard";

    try {
      // ── CAS 1 : CLIENT CONNECTÉ QUI SOUMET SA DEMANDE FOURNISSEUR ──
      if (user) {
        const token = await user.getIdToken();

        const res = await fetch("/api/supplier/subscribe", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            mode: "application",
            supplierId: user.uid,
            supplierName: company.trim(),
            supplierEmail: email.trim() || user.email,
            amount: depositAmount,
            currency: "USD",
            paymentMethod: methodStr,
            referencePiece: paidPaymentRef,
            referralCode: promoCode.trim() || undefined,
            companyData: {
              name: name.trim(),
              company: company.trim(),
              email: email.trim() || user.email || "",
              phone: phone.trim() || paymentPhone.trim(),
              commune: commune.trim(),
              address: address.trim(),
              description: description.trim(),
              projectDescription: description.trim(),
            }
          }),
        });

        const resData = await res.json();
        if (!res.ok || !resData.success) {
          throw new Error(resData.error || "Erreur lors de l'envoi de votre projet.");
        }
      } 
      // ── CAS 2 : NOUVEAU COMPTE CRÉÉ PUIS SOUMISSION POUR ÉVALUATION ──
      else {
        const tempPassword = generateRandomPassword();
        setGeneratedTempPassword(tempPassword);

        // 1. Création compte Auth
        const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), tempPassword);
        const newUser = userCredential.user;
        const token = await newUser.getIdToken();

        await updateProfile(newUser, { displayName: name.trim() });

        // 2. Appel sécurisé au backend pour enregistrer le paiement et la candidature (sans auto-attribution de rayon)
        const res = await fetch("/api/supplier/subscribe", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            mode: "application",
            supplierId: newUser.uid,
            supplierName: company.trim(),
            supplierEmail: email.trim(),
            amount: depositAmount,
            currency: "USD",
            paymentMethod: methodStr,
            referencePiece: paidPaymentRef,
            referralCode: promoCode.trim() || undefined,
            companyData: {
              name: name.trim(),
              company: company.trim(),
              email: email.trim(),
              phone: phone.trim() || paymentPhone.trim(),
              commune: commune.trim(),
              address: address.trim(),
              description: description.trim(),
              projectDescription: description.trim(),
            }
          }),
        });

        const resData = await res.json();
        if (!res.ok || !resData.success) {
          throw new Error(resData.error || "Erreur lors de l'envoi de votre projet.");
        }

        // 3. Notification SMS avec mot de passe
        try {
          await fetch("/api/sms", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              phone: phone || paymentPhone,
              message: `Rayons.net: Paiement ($${depositAmount}) & projet "${company}" bien reçus. Notre équipe vous attribuera votre rayon après évaluation. Mot de passe: ${tempPassword}`,
            }),
          });
        } catch (smsErr) {
          console.warn("SMS notification notice:", smsErr);
        }

        // 4. Notification Email
        try {
          await fetch("/api/emails/onboarding", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              email: email.trim(),
              name: name.trim(),
              password: tempPassword,
            }),
          });
        } catch (emailErr) {
          console.warn("Email notification notice:", emailErr);
        }
      }

      try {
        localStorage.removeItem("rayons_supplier_reg_draft_v1");
      } catch {}
      setIsSuccess(true);
    } catch (err: any) {
      console.error("Erreur finalisation fournisseur:", err);
      if (err.code === "auth/email-already-in-use") {
        setError("Cet email possède déjà un compte. Veuillez vous connecter au préalable pour lier votre boutique.");
      } else {
        setError(err.message || "Erreur lors de l'enregistrement de votre entreprise.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  // ─────────────────────────────────────────────────────────────
  // ÉCRAN DE SUCCÈS (DOSSIER TRANSMIS POUR ÉVALUATION & ATTRIBUTION DU RAYON PAR L'ADMIN)
  // ─────────────────────────────────────────────────────────────
  if (isSuccess) {
    return (
      <div className="flex min-h-screen bg-[#F8FAFC] items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-lg w-full bg-white p-6 sm:p-8 rounded-3xl shadow-md border border-gray-200/90 text-center"
        >
          <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-xs">
            <Clock size={36} />
          </div>

          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-3 py-1 bg-amber-50 text-amber-800 rounded-full border border-amber-200 mb-2">
            <ShieldCheck size={14} className="text-amber-600" /> Paiement Reçu & Projet en Évaluation
          </span>

          <h2 className="text-2xl font-black text-gray-900 mb-2">Demande Transmise à Rayons.net !</h2>
          
          <p className="text-gray-600 text-xs sm:text-sm mb-6 leading-relaxed">
            Votre paiement de <strong>${effectiveDeposit} USD</strong> {hasValidPromo ? "(avec réduction de $10 code promo partenaire)" : ""} ainsi que la présentation de votre projet <strong>{company}</strong> ont bien été enregistrés. Notre administration va évaluer votre activité pour vous <strong>attribuer officiellement votre rayon</strong> (Connect, Immo, Mode ou Saveurs). Vous recevrez une notification dès l&apos;activation.
          </p>

          <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 mb-6 text-left text-xs space-y-2.5">
            <div className="flex justify-between">
              <span className="text-gray-500">Réf. Transaction :</span>
              <strong className="text-gray-900 font-mono">{paidPaymentRef}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Boutique / Projet :</span>
              <strong className="text-gray-900">{company}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Montant réglé :</span>
              <span className="text-emerald-700 font-bold">${effectiveDeposit} USD</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Statut & Rayon :</span>
              <span className="text-amber-700 font-bold">En attente d&apos;évaluation admin</span>
            </div>
            {generatedTempPassword && (
              <div className="pt-2 border-t border-gray-200 flex justify-between items-center text-amber-800 bg-amber-50 p-2 rounded-xl">
                <span>Mot de passe provisoire :</span>
                <strong className="font-mono text-sm">{generatedTempPassword}</strong>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              window.location.href = "/dashboard/client";
            }}
            className="w-full inline-flex justify-center items-center gap-2 py-3.5 bg-[#0F1D27] hover:bg-black text-white font-extrabold rounded-xl transition-all shadow-md text-sm cursor-pointer"
          >
            <span>Retourner à mon Espace Client</span>
            <ArrowRight size={16} />
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-gray-900">
      
      {/* Colonne Formulaire */}
      <div className="w-full lg:w-7/12 flex flex-col justify-center px-4 sm:px-12 lg:px-16 py-8">
        <div className="max-w-xl w-full mx-auto">
          
          <Link href="/" className="inline-flex items-center text-xs font-bold text-gray-500 hover:text-[#0F1D27] mb-5 transition-colors">
            <ArrowLeft size={16} className="mr-1.5" /> Retourner aux Rayons
          </Link>

          {/* Stepper : 1 = Paiement d'abord, 2 = Infos Entreprise */}
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-gray-200">
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${
                step === 1 ? "bg-[#C7D300] hover:bg-[#B5C000] text-[#0F1D27] shadow-xs" : "bg-emerald-500 text-white"
              }`}>
                {step > 1 ? "✓" : "1"}
              </div>
              <div>
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Étape 1</span>
                <span className="text-xs font-bold text-gray-900">Paiement Abonnement ($50)</span>
              </div>
            </div>

            <div className={`w-10 sm:w-16 h-[2px] ${step === 2 ? "bg-emerald-500" : "bg-gray-200"}`} />

            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${
                step === 2 ? "bg-[#C7D300] hover:bg-[#B5C000] text-[#0F1D27] shadow-xs" : "bg-gray-100 text-gray-400"
              }`}>
                2
              </div>
              <div>
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Étape 2</span>
                <span className="text-xs font-bold text-gray-900">Votre Projet & Activité</span>
              </div>
            </div>
          </div>

          {/* Bandeau Client Détecté */}
          {user && (
            <div className="mb-5 p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 flex items-start gap-3 shadow-2xs">
              <UserCheck size={18} className="text-[#0F1D27] shrink-0 mt-0.5" />
              <div>
                <strong className="block font-bold">Compte Acheteur Détecté : {user.email}</strong>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  Après règlement et présentation de votre projet, l&apos;administration évaluera votre activité et vous attribuera votre <strong>rayon officiel</strong> avec notification immédiate.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-5 p-4 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════
              ÉTAPE 1 : PAIEMENT DES FRAIS D'ABONNEMENT ($50) D'ABORD
          ═══════════════════════════════════════════════════════════════ */}
          {step === 1 && (
            <motion.form 
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              onSubmit={handleProcessPayment} 
              className="space-y-5"
            >
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#C7D300] hover:bg-[#B5C000] text-[#0F1D27]">
                    Frais d'adhésion requis
                  </span>
                  <span className="text-xs text-gray-400 font-medium">Requis avant ouverture</span>
                </div>
                <h1 className="text-2xl font-black text-gray-900 tracking-tight">
                  Régler l'Abonnement Fournisseur
                </h1>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                  L'adhésion au réseau de fournisseurs certifiés Rayons.net requiert le règlement préalable du dépôt mensuel d'exploitation.
                </p>
              </div>

              {/* CARTE PLAN $50 / MOIS */}
              <div className="p-5 rounded-3xl bg-gradient-to-br from-gray-900 via-slate-900 to-gray-900 text-white shadow-md relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-10">
                  <Receipt size={96} />
                </div>
                
                <div className="flex items-center justify-between mb-3 relative z-10">
                  <span className="text-xs font-bold text-gray-300">Formule Mensuelle Vendeur</span>
                  <span className="text-[11px] text-emerald-400 font-bold flex items-center gap-1">
                    <ShieldCheck size={13} /> Protection Rayons 100%
                  </span>
                </div>

                <div className="mb-4 relative z-10">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    {hasValidPromo ? (
                      <>
                        <span className="text-3xl sm:text-4xl font-black text-[#C7D300]">$40</span>
                        <span className="text-xl line-through text-gray-500 font-bold">$50</span>
                        <span className="text-sm font-semibold text-gray-300">USD / mois</span>
                        <span className="text-xs text-emerald-400 font-bold bg-emerald-500/20 px-2 py-0.5 rounded-full">
                          -10$ Promo Partenaire Appliquée
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-3xl sm:text-4xl font-black text-white">$50</span>
                        <span className="text-sm font-semibold text-gray-300">USD / mois</span>
                        <span className="text-xs text-gray-400 font-normal">(~140 000 CDF)</span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-gray-300 mt-1">
                    Valide 30 jours renouvelables • Débloque la vitrine & la publication d&apos;articles
                  </p>
                </div>

                <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-gray-200 relative z-10">
                  <div className="flex items-center gap-1.5">
                    <Check size={14} className="text-emerald-400 shrink-0" />
                    <span>Vitrine certifiée en ligne</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check size={14} className="text-emerald-400 shrink-0" />
                    <span>Publications illimitées</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check size={14} className="text-emerald-400 shrink-0" />
                    <span>Factures Proforma & Devis RFQ</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check size={14} className="text-emerald-400 shrink-0" />
                    <span>Livreurs vérifiés & Suivi GPS</span>
                  </div>
                </div>
              </div>

              {/* COORDONNÉES POUR LE REÇU DE PAIEMENT */}
              <div className="p-4 bg-white rounded-2xl border border-gray-200/90 shadow-2xs space-y-3">
                <h3 className="text-xs font-bold text-gray-900">Coordonnées du titulaire :</h3>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-gray-700 block mb-1">Email pour le reçu comptable *</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={Boolean(user && user.email)}
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C7D300] text-xs text-gray-900 disabled:bg-gray-100 disabled:text-gray-500"
                      placeholder="votre-email@domaine.com"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-gray-700 block mb-1">Téléphone de contact *</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (!paymentPhone) setPaymentPhone(e.target.value);
                      }}
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C7D300] text-xs text-gray-900"
                      placeholder="0821377072"
                    />
                  </div>
                </div>
              </div>

              {/* SÉLECTEUR DE MOYEN DE PAIEMENT */}
              <div className="space-y-3">
                <label className="text-xs font-bold text-gray-800 block">
                  Moyen de règlement du dépôt (${effectiveDeposit}) :
                </label>
                
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("mobile_money")}
                    className={`p-3.5 rounded-2xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                      paymentMethod === "mobile_money" 
                        ? "border-[#C7D300] bg-[#C7D300]/15 ring-1 ring-[#C7D300]" 
                        : "border-gray-200 bg-white hover:border-gray-300"
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#C7D300]/20 text-[#0F1D27] flex items-center justify-center shrink-0">
                      <Smartphone size={20} />
                    </div>
                    <div>
                      <span className="font-bold text-xs text-gray-900 block">Mobile Money</span>
                      <span className="text-[10px] text-gray-500">M-Pesa, Orange, Airtel</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod("card")}
                    className={`p-3.5 rounded-2xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                      paymentMethod === "card" 
                        ? "border-[#C7D300] bg-[#C7D300]/15 ring-1 ring-[#C7D300]" 
                        : "border-gray-200 bg-white hover:border-gray-300"
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                      <CreditCard size={20} />
                    </div>
                    <div>
                      <span className="font-bold text-xs text-gray-900 block">Carte Bancaire</span>
                      <span className="text-[10px] text-gray-500">Visa, Mastercard</span>
                    </div>
                  </button>
                </div>

                {/* DÉTAILS MOBILE MONEY */}
                {paymentMethod === "mobile_money" && (
                  <div className="p-4 bg-white rounded-2xl border border-gray-200 space-y-3">
                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1.5">Opérateur Télécom :</label>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setMobileOperator("mpesa")}
                          className={`py-2 px-2 text-center text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                            mobileOperator === "mpesa" 
                              ? "bg-emerald-50 text-emerald-800 border-emerald-400 ring-1 ring-emerald-400" 
                              : "bg-gray-50 text-gray-700 border-gray-200"
                          }`}
                        >
                          Vodacom M-Pesa
                        </button>
                        <button
                          type="button"
                          onClick={() => setMobileOperator("orange")}
                          className={`py-2 px-2 text-center text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                            mobileOperator === "orange" 
                              ? "bg-[#C7D300]/15 text-orange-800 border-orange-400 ring-1 ring-orange-400" 
                              : "bg-gray-50 text-gray-700 border-gray-200"
                          }`}
                        >
                          Orange Money
                        </button>
                        <button
                          type="button"
                          onClick={() => setMobileOperator("airtel")}
                          className={`py-2 px-2 text-center text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                            mobileOperator === "airtel" 
                              ? "bg-red-50 text-red-800 border-red-400 ring-1 ring-red-400" 
                              : "bg-gray-50 text-gray-700 border-gray-200"
                          }`}
                        >
                          Airtel Money
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">
                        Numéro Mobile Money pour le débit (${effectiveDeposit}) :
                      </label>
                      <input
                        type="tel"
                        required
                        value={paymentPhone}
                        onChange={(e) => setPaymentPhone(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C7D300] text-xs text-gray-900"
                        placeholder="0821377072"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-gray-700 block mb-1">
                        Référence / ID SMS de transaction opérateur (anti-coupure) :
                      </label>
                      <input
                        type="text"
                        value={operatorTxRef}
                        onChange={(e) => setOperatorTxRef(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C7D300] text-xs text-gray-900 font-mono"
                        placeholder="Ex: MPESA-8493021 (si vous avez déjà effectué le dépôt)"
                      />
                      <span className="text-[10px] text-gray-500 block mt-1">
                        Votre référence et votre numéro sont enregistrés sur le serveur dès cette étape : même en cas de coupure réseau, votre trace reste conservée.
                      </span>
                    </div>
                  </div>
                )}

                {/* DÉTAILS CARTE BANCAIRE (REDIRECTION HÉBERGÉE PCI-DSS — ZÉRO SAISIE PAN/CVC SUR RAYONS.NET) */}
                {paymentMethod === "card" && (
                  <div className="p-4 bg-white rounded-2xl border border-gray-200 space-y-2.5">
                    {visaConfig?.enabled && visaConfig.subscriptionUrl ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-gray-900">
                            Paiement Sécurisé Carte Visa ({visaConfig.providerName})
                          </span>
                          {visaConfig.autoBillingEnabled && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Prélèvement mensuel auto
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-600 leading-relaxed">
                          En cliquant sur le bouton ci-dessous, la page sécurisée 3D-Secure <strong>{visaConfig.providerName}</strong> s&apos;ouvrira pour régler <strong>${effectiveDeposit} USD</strong> par carte Visa / Mastercard. Aucune coordonnée bancaire n&apos;est saisie sur Rayons.net.
                        </p>
                      </>
                    ) : (
                      <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
                        Le lien de paiement Carte Visa est en cours d&apos;activation par l&apos;administration. Veuillez utiliser <strong>Mobile Money</strong> pour finaliser immédiatement.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* CODE PROMO / PARRAINAGE */}
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-gray-700 flex items-center gap-1.5">
                    <Sparkles size={14} className="text-[#0F1D27]" />
                    <span>Code promo ou de parrainage (optionnel) :</span>
                  </label>
                  {promoValidation?.valid && (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                      ✓ Réduction -$10 USD validée
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promoCode}
                    onChange={(e) => {
                      setPromoCode(e.target.value.toUpperCase());
                      if (promoValidation) setPromoValidation(null);
                    }}
                    placeholder="Ex: RAY-K7M2Q"
                    className="flex-1 px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C7D300] text-xs font-mono uppercase font-bold tracking-wider text-gray-900"
                  />
                  <button
                    type="button"
                    onClick={() => handleValidatePromoCode(promoCode)}
                    disabled={promoValidating || !promoCode.trim()}
                    className="px-4 py-2.5 bg-[#0F1D27] hover:bg-black text-white rounded-xl text-xs font-bold transition-all disabled:opacity-40 shrink-0 cursor-pointer"
                  >
                    {promoValidating ? "Vérification..." : "Appliquer"}
                  </button>
                </div>
                {promoValidation && (
                  <div
                    className={`p-3 rounded-xl text-xs flex items-start gap-2.5 ${
                      promoValidation.valid
                        ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                        : "bg-red-50 border border-red-200 text-red-700"
                    }`}
                  >
                    {promoValidation.valid ? (
                      <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle size={16} className="text-red-500 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-relaxed">{promoValidation.message}</span>
                  </div>
                )}
                <p className="text-[10px] text-gray-400">
                  Un code parrain officiel vous fait bénéficier immédiatement de <strong>10 USD de réduction</strong> sur votre abonnement (vous payez $40 au lieu de $50).
                </p>
              </div>

              {/* BOUTON ÉTAPE 1 */}
              <button
                type="submit"
                disabled={isProcessingPayment}
                className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-2xl transition-all shadow-md flex justify-center items-center gap-2 text-sm cursor-pointer disabled:opacity-50"
              >
                {isProcessingPayment ? (
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Traitement du paiement de ${effectiveDeposit}...</span>
                  </div>
                ) : (
                  <>
                    <Lock size={16} />
                    <span>Valider le paiement (${effectiveDeposit}) & Continuer</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>

              <div className="flex items-center justify-center gap-2 text-[11px] text-gray-400">
                <ShieldCheck size={14} className="text-emerald-600" />
                <span>Paiement crypté & fonds enregistrés au grand livre central</span>
              </div>
            </motion.form>
          )}

          {/* ═══════════════════════════════════════════════════════════════
              ÉTAPE 2 : INFORMATIONS DE L'ENTREPRISE (APRÈS PAIEMENT)
          ═══════════════════════════════════════════════════════════════ */}
          {step === 2 && (
            <motion.form 
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              onSubmit={handleFinalizeCompany} 
              className="space-y-4"
            >
              {/* Badge de paiement validé */}
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-2 shadow-2xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                  <div>
                    <strong>
                      {restoredFromCrash
                        ? `Reprise automatique après coupure — Paiement ($${effectiveDeposit} USD) retrouvé !`
                        : `Paiement de $${effectiveDeposit} USD Enregistré !`}
                    </strong>
                    <span className="block text-[10px] text-emerald-700 font-mono">
                      Réf : {paidPaymentRef} · Trace sauvegardée sur le serveur
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                    Étape 2 / 2
                  </span>
                  {restoredFromCrash && (
                    <button
                      type="button"
                      onClick={() => {
                        try { localStorage.removeItem("rayons_supplier_reg_draft_v1"); } catch {}
                        setRestoredFromCrash(false);
                        setPaidPaymentRef("");
                        setStep(1);
                      }}
                      className="text-[10px] underline text-emerald-700 hover:text-emerald-900 cursor-pointer"
                    >
                      Modifier
                    </button>
                  )}
                </div>
              </div>

              <div>
                <h2 className="text-2xl font-black text-gray-900 tracking-tight">
                  Présentez votre Projet & Activité
                </h2>
                <p className="text-xs text-gray-500 mt-1">
                  Expliquez-nous clairement ce que vous vendez ou proposez. Notre administration évaluera votre projet et vous attribuera le rayon adapté.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-700">Nom du Responsable / Vendeur *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C7D300] text-xs text-gray-900 transition-all shadow-xs"
                    placeholder="Jean Dupont"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-700">Nom de la Boutique / Entreprise *</label>
                  <input
                    type="text"
                    required
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C7D300] text-xs text-gray-900 transition-all shadow-xs"
                    placeholder="Maison Élégance Kinshasa"
                  />
                </div>
              </div>

              {/* Encadré informatif : seul l'admin attribue le rayon */}
              <div className="p-3.5 rounded-2xl bg-blue-50/80 border border-blue-200 text-xs text-blue-900 flex items-start gap-2.5">
                <ShieldCheck size={16} className="text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="block font-bold">Attribution officielle du Rayon par l&apos;administration</strong>
                  <p className="text-[11px] text-blue-800/90 mt-0.5 leading-relaxed">
                    Pour garantir la qualité de la marketplace, vous ne choisissez pas votre rayon vous-même : l&apos;équipe Rayons.net étudie votre activité ci-dessous et vous attribue votre rayon officiel (Connect, Immo, Mode ou Saveurs) avec notification immédiate.
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">
                  Expliquez votre projet / Ce que vous vendez *
                </label>
                <textarea
                  rows={4}
                  required
                  minLength={15}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C7D300] text-xs text-gray-900 transition-all shadow-xs resize-none"
                  placeholder="Ex : Je vends des smartphones, accessoires tech et kits Starlink neufs avec garantie à Kinshasa ; ou : Je gère des appartements meublés à Gombe ; ou : Restaurant traiteur spécialisé dans..."
                />
                <span className="text-[10px] text-gray-400 block">
                  Détaillez vos produits, services, provenance et type de clientèle pour une validation rapide.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-700">Commune / Ville</label>
                  <input
                    type="text"
                    value={commune}
                    onChange={(e) => setCommune(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C7D300] text-xs text-gray-900 transition-all shadow-xs"
                    placeholder="Gombe, Ngaliema, Limete..."
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-700">Adresse / Avenue</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C7D300] text-xs text-gray-900 transition-all shadow-xs"
                    placeholder="Avenue du Commerce, n° 12"
                  />
                </div>
              </div>

              {/* BOUTON FINAL ÉTAPE 2 */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-4 bg-[#C7D300] hover:bg-[#B5C000] text-[#0F1D27] font-extrabold rounded-2xl transition-all shadow-md flex justify-center items-center gap-2 text-sm mt-4 cursor-pointer disabled:opacity-50"
              >
                {isLoading ? (
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Envoi de votre projet pour évaluation...</span>
                  </div>
                ) : (
                  <>
                    <span>Soumettre mon Projet pour Attribution de Rayon</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </motion.form>
          )}

          <div className="text-center text-xs text-gray-500 mt-6">
            Vous avez déjà un compte Fournisseur ?{" "}
            <Link href="/login" className="font-bold text-[#0F1D27] hover:underline">
              Se connecter
            </Link>
          </div>

        </div>
      </div>

      {/* Colonne Droite : Présentation & Avantages */}
      <div className="hidden lg:flex lg:w-5/12 bg-[#0F1D27] rayons-hero-glow text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="relative z-10">
          <Link href="/" className="inline-flex items-center gap-2 font-black text-xl text-white mb-10">
            <span className="w-8 h-8 rounded-lg bg-[#C7D300] text-[#0F1D27] flex items-center justify-center text-sm font-black">R</span>
            <span>Rayons<span className="text-[#C7D300]">.net</span></span>
          </Link>

          <span className="text-[11px] uppercase tracking-widest font-bold text-[#C7D300] block mb-2">
            Réseau Marchand Certifié
          </span>
          <h2 className="text-3xl font-black tracking-tight leading-tight mb-4">
            Un abonnement mensuel rentable pour votre commerce.
          </h2>
          <p className="text-xs text-gray-300 leading-relaxed mb-8">
            En adhérant pour $50 par mois, votre vitrine est indexée en tête des recherches, vos fonds sont garantis par séquestre bancaire et vos livraisons sont opérées par des chauffeurs vérifiés.
          </p>

          <div className="space-y-4 text-xs text-gray-200">
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs">
              <Store size={18} className="text-[#C7D300] shrink-0 mt-0.5" />
              <div>
                <strong className="block text-white">Vitrine en ligne dédiée</strong>
                <span className="text-gray-400 text-[11px]">Vos articles visibles par des milliers d'acheteurs à Kinshasa.</span>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs">
              <PackageCheck size={18} className="text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="block text-white">Factures Proforma & Devis RFQ</strong>
                <span className="text-gray-400 text-[11px]">Négociez en direct et recevez vos paiements instantanés.</span>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs">
              <ShieldCheck size={18} className="text-blue-400 shrink-0 mt-0.5" />
              <div>
                <strong className="block text-white">Traçabilité Comptable</strong>
                <span className="text-gray-400 text-[11px]">Toutes vos cotisations sont enregistrées au grand livre central.</span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-8 border-t border-white/10 text-[11px] text-gray-400 relative z-10 flex items-center justify-between">
          <span>Rayons.net • Kinshasa RDC</span>
          <span>Abonnement $50/mois</span>
        </div>
      </div>

    </div>
  );
}
