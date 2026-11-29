"use client";

import { useState, useEffect, useRef } from "react";
import { OptimizedImage } from "@/modules/shared/components/OptimizedImage";
import Link from "next/link";
import {
  Search, User, Menu, MapPin, ChevronRight, Star, Heart, TrendingUp,
  Home as HomeIcon, Wifi, Building, Globe, ArrowRight, Shirt,
  MessageCircle, Sparkles, UtensilsCrossed, ShoppingBag, X,
  CheckCircle, Shield, Zap, Clock, Package, Users, PlayCircle,
  Quote, ChevronDown, Send, ShieldCheck, BadgeCheck, Lock,
  ShoppingBasket
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Footer } from "@/modules/shared/components/Footer";
import { useChat } from "@/context/ChatContext";
import { useCart } from "@/context/CartContext";
import { useCurrency } from "@/context/CurrencyContext";
import { useLanguage, LanguageCode } from "@/context/LanguageContext";
import { db } from "@/lib/firebase";
import { collection, query, getDocs, limit, where } from "firebase/firestore";
import { CurrencySelector } from "@/modules/shared/components/CurrencySelector";
import { LanguageSelector } from "@/modules/shared/components/LanguageSelector";
import { RayonsLogo } from "@/modules/shared/components/brand/RayonsLogo";
import { UniversalSearchBar } from "@/modules/client/components/home/UniversalSearchBar";
import NotificationBell from "@/modules/shared/components/notifications/NotificationBell";
import { ProductCard } from "@/modules/rayons/shared/ProductCard";
import { DirectBuyModal } from "@/modules/client/components/DirectBuyModal";
import AlibabaClientBottomNav from "@/modules/client/components/AlibabaClientBottomNav";

// --- Animated Counter Hook ---
function useCounter(target: number, duration = 2000, start = false) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!start) return;
    let startTime: number | null = null;
    let rafId = 0;
    const step = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      setCount(Math.floor(progress * target));
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration, start]);
  return count;
}

// --- Testimonials data ---
const testimonials = [
  {
    quote: "J'avais peur des mauvais payeurs pour ma maison à Gombe. Avec le contrat et la caution bloquée sur Rayons, tout est carré. Le locataire paie à temps, je suis tranquille.",
    name: "Marie-Claire N.",
    role: "Propriétaire bailleur (Kinshasa Gombe)",
    avatar: "MC",
    rayon: "Immo",
    rayonColor: "#4C6EF5",
    stars: 5,
  },
  {
    quote: "Avant je gérais les commandes à la main sur WhatsApp avec trop d'oublis. Maintenant mes clients à Bandalungwa et Limete commandent direct, les livreurs passent et l'argent arrive sur mon M-Pesa.",
    name: "Patrick B.",
    role: "Traiteur & Restaurateur (Kinshasa)",
    avatar: "PB",
    rayon: "Saveurs",
    rayonColor: "#FF6B35",
    stars: 5,
  },
  {
    quote: "J'ai commandé 3 kits Starlink et 5 écrans pour notre cabinet à Lubumbashi. Facture proforma reçue en 2 minutes pour la comptabilité, et le livreur a attendu qu'on teste le matériel avant de valider.",
    name: "Astrid K.",
    role: "Gérante de cabinet (Lubumbashi)",
    avatar: "AK",
    rayon: "Connect",
    rayonColor: "#00B5A5",
    stars: 5,
  },
];

// --- Stats ---
const stats = [
  { label: "Fournisseurs actifs vérifiés", value: 240, suffix: "+" },
  { label: "Produits & biens listés", value: 4800, suffix: "+" },
  { label: "Clients & acheteurs satisfaits", value: 12000, suffix: "+" },
  { label: "Villes couvertes en RDC", value: 6, suffix: "" },
];

// --- Rayons config ---
const rayons = [
  {
    id: "connect",
    href: "/rayon/connect",
    color: "#00B5A5",
    glowColor: "rgba(0, 181, 165, 0.25)",
    icon: Wifi,
    tag: "Innovation & Tech",
    title: "Rayons Connect",
    desc: "Starlink, smartphones, audio haut de gamme, domotique et équipements connectés.",
    badge: "Tech & Gadgets",
  },
  {
    id: "immo",
    href: "/rayon/immo",
    color: "#4C6EF5",
    glowColor: "rgba(76, 110, 245, 0.25)",
    icon: Building,
    tag: "Immobilier & Hôtellerie",
    title: "Rayons Immo",
    desc: "Villas, appartements, bureaux modernes et réservations d'hôtels de standing certifiés.",
    badge: "Locations & Hôtels",
  },
  {
    id: "mode",
    href: "/rayon/mode",
    color: "#D4B08C",
    glowColor: "rgba(212, 176, 140, 0.25)",
    icon: Shirt,
    tag: "Mode & Lifestyle",
    title: "Rayons Mode",
    desc: "Prêt-à-porter haut de gamme, maroquinerie, accessoires de luxe et collections exclusives.",
    badge: "Tendances & Luxe",
  },
  {
    id: "saveurs",
    href: "/rayon/saveurs",
    color: "#FF6B35",
    glowColor: "rgba(255, 107, 53, 0.25)",
    icon: UtensilsCrossed,
    tag: "Gastronomie & Cuisine",
    title: "Rayons Saveurs",
    desc: "Restaurants réputés, plats préparés par des chefs et équipements culinaires de qualité.",
    badge: "Plats & Équipements",
  },
];

// --- Why Rayons features ---
const whyFeatures = [
  {
    icon: ShieldCheck,
    title: "L'argent débloqué à la livraison",
    desc: "Vous payez par Mobile Money ou carte : nous gardons la somme en sécurité. Le commerçant n'est payé que quand vous avez validé votre commande en main propre.",
    color: "#C7D300",
  },
  {
    icon: Zap,
    title: "Proformas & Devis en direct",
    desc: "Discutez en direct avec le fournisseur, convenez du tarif et téléchargez votre facture proforma officielle immédiate avec TVA conforme.",
    color: "#00B5A5",
  },
  {
    icon: BadgeCheck,
    title: "Boutiques contrôlées sur place",
    desc: "Chaque boutique sur Rayons a été auditée : adresse physique dans votre ville, registre de commerce et pièces d'identité vérifiées.",
    color: "#4C6EF5",
  },
  {
    icon: Clock,
    title: "Vrais conseillers 7j/7",
    desc: "Un souci avec un article ou un retard ? Notre équipe locale intervient directement pour vous assister et débloquer la situation rapidement.",
    color: "#FF6B35",
  },
];

// --- Hero Background Carousel Slides ---
const heroSlides = [
  {
    src: "/hero/hero-connect.jpg",
    alt: "Rayons Connect — Tech, Starlink & Smartphones en RDC",
    label: "Rayons Connect",
    caption: "Starlink, Smartphones & High-Tech",
    href: "/rayon/connect",
    accent: "#00B5A5",
  },
  {
    src: "/hero/hero-mode.jpg",
    alt: "Rayons Mode — Prêt-à-porter & Accessoires de Luxe",
    label: "Rayons Mode",
    caption: "Mode, Montres & Lifestyle",
    href: "/rayon/mode",
    accent: "#D4B08C",
  },
  {
    src: "/hero/hero-immo.jpg",
    alt: "Rayons Immo — Villas, Appartements & Hôtels de standing",
    label: "Rayons Immo",
    caption: "Villas, Appartements & Hôtels",
    href: "/rayon/immo",
    accent: "#4C6EF5",
  },
  {
    src: "/hero/hero-saveurs.jpg",
    alt: "Rayons Saveurs — Gastronomie, Restaurants & Traiteurs",
    label: "Rayons Saveurs",
    caption: "Restaurants & Gastronomie",
    href: "/rayon/saveurs",
    accent: "#FF6B35",
  },
];

export default function Home() {
  const { user, userData, signOut } = useAuth();
  const { openChatForProduct } = useChat();
  const { formatPrice } = useCurrency();
  const { lang, setLang, t } = useLanguage();
  const { totalItems, openCart } = useCart();

  const [dbProducts, setDbProducts] = useState<any[]>([]);
  const [dbProperties, setDbProperties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTestimonial, setActiveTestimonial] = useState(0);
  const [activeHeroSlide, setActiveHeroSlide] = useState(0);
  const [selectedQuickRayon, setSelectedQuickRayon] = useState<string>("all");
  const [selectedBuyProduct, setSelectedBuyProduct] = useState<any | null>(null);

  const statsRef = useRef<HTMLDivElement>(null);
  const [statsInView, setStatsInView] = useState(false);

  // Stats intersection observer
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setStatsInView(true);
    }, { threshold: 0.3 });
    if (statsRef.current) observer.observe(statsRef.current);
    return () => observer.disconnect();
  }, []);

  // Auto-rotate hero background carousel (4 univers Rayons)
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveHeroSlide((prev) => (prev + 1) % heroSlides.length);
    }, 5500);
    return () => clearInterval(timer);
  }, []);

  // Auto-rotate testimonials
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveTestimonial(prev => (prev + 1) % testimonials.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  // Fetch real products & properties from Firebase (avec cache sessionStorage 5 min pour affichage instantané)
  useEffect(() => {
    const HOME_CACHE_KEY = "rayons_home_catalog_v1";
    const HOME_CACHE_TTL = 5 * 60 * 1000;
    let hadCache = false;

    try {
      const raw = sessionStorage.getItem(HOME_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Date.now() - Number(parsed.ts || 0) < HOME_CACHE_TTL) {
          if (Array.isArray(parsed.products)) setDbProducts(parsed.products);
          if (Array.isArray(parsed.properties)) setDbProperties(parsed.properties);
          setLoading(false);
          hadCache = true;
          return;
        }
      }
    } catch {}

    let cancelled = false;
    const fetchData = async () => {
      try {
        let prods: any[] = [];
        let props: any[] = [];

        // 1. Priorité à l'API cachée CDN + Redis (0 lecture Firestore directe par visiteur!)
        let loadedFromApi = false;
        try {
          const apiRes = await fetch("/api/catalog/public?scope=home");
          if (apiRes.ok) {
            const payload = await apiRes.json();
            if (payload?.success) {
              prods = Array.isArray(payload.products) ? payload.products : [];
              props = Array.isArray(payload.properties) ? payload.properties : [];
              loadedFromApi = true;
            }
          }
        } catch {}

        // 2. Fallback Firestore direct uniquement si l'API cachée est indisponible
        if (!loadedFromApi) {
          const [prodSnap, propSnap] = await Promise.all([
            getDocs(query(collection(db, "products"), limit(16))),
            getDocs(query(collection(db, "properties"), where("status", "==", "Disponible"), limit(6)))
          ]);

          prodSnap.forEach(doc => {
            const data = doc.data();
            if (data.status !== "REJECTED" && data.status !== "ARCHIVED_DELETION" && !data.isHidden) {
              prods.push({ id: doc.id, ...data });
            }
          });

          propSnap.forEach(doc => {
            const data = doc.data();
            if (!data.isHidden) props.push({ id: doc.id, ...data });
          });
        }

        if (cancelled) return;
        setDbProducts(prods);
        setDbProperties(props);

        try {
          const serialized = JSON.stringify({ products: prods, properties: props, ts: Date.now() });
          if (serialized.length < 1_500_000) {
            sessionStorage.setItem(HOME_CACHE_KEY, serialized);
          }
        } catch {}
      } catch (error) {
        console.error("Erreur de chargement des données d'accueil:", error);
      } finally {
        if (!cancelled && !hadCache) setLoading(false);
      }
    };
    fetchData();
    return () => {
      cancelled = true;
    };
  }, []);

  const s0 = useCounter(stats[0].value, 1800, statsInView);
  const s1 = useCounter(stats[1].value, 2000, statsInView);
  const s2 = useCounter(stats[2].value, 2200, statsInView);
  const s3 = useCounter(stats[3].value, 1400, statsInView);
  const statCounts = [s0, s1, s2, s3];

  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans overflow-x-clip selection:bg-[#C7D300]/30 selection:text-[#0F1D27]">

      {/* ═══════════════════════════════════════════════════════
          HEADER — Floating Ultra-Glass Navbar
      ═══════════════════════════════════════════════════════ */}
      <header className="sticky top-2 z-50 px-2 sm:px-6">
        <div className="max-w-7xl mx-auto rayons-glass-nav rounded-2xl px-2 sm:px-4 h-13 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-3 text-white min-w-0">

          {/* Logo & Mobile Menu Trigger */}
          <div className="flex items-center gap-1 sm:gap-3 shrink-0 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-1.5 sm:p-2 -ml-0.5 sm:-ml-2 text-gray-300 hover:text-white lg:hidden rounded-xl hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
            <RayonsLogo size="md" variant="dark" href="/" />
          </div>

          {/* Desktop Categories Hub */}
          <nav className="hidden lg:flex items-center gap-1 bg-white/5 border border-white/10 p-1 rounded-full">
            <Link
              href="/"
              className="flex items-center gap-2 text-xs font-bold text-[#0F1D27] bg-[#C7D300] px-4 py-1.5 rounded-full shadow-md shadow-[#C7D300]/20 transition-all"
            >
              <HomeIcon size={14} />
              <span>{t("nav.home")}</span>
            </Link>

            <Link
              href="/rayon/connect"
              className="flex items-center gap-2 text-xs font-semibold text-gray-300 hover:text-white hover:bg-white/10 px-3.5 py-1.5 rounded-full transition-all group"
            >
              <span className="w-2 h-2 rounded-full bg-[#00B5A5] group-hover:scale-125 transition-transform" />
              <span>{t("nav.connect")}</span>
            </Link>

            <Link
              href="/rayon/immo"
              className="flex items-center gap-2 text-xs font-semibold text-gray-300 hover:text-white hover:bg-white/10 px-3.5 py-1.5 rounded-full transition-all group"
            >
              <span className="w-2 h-2 rounded-full bg-[#4C6EF5] group-hover:scale-125 transition-transform" />
              <span>{t("nav.immo")}</span>
            </Link>

            <Link
              href="/rayon/mode"
              className="flex items-center gap-2 text-xs font-semibold text-gray-300 hover:text-white hover:bg-white/10 px-3.5 py-1.5 rounded-full transition-all group"
            >
              <span className="w-2 h-2 rounded-full bg-[#D4B08C] group-hover:scale-125 transition-transform" />
              <span>{t("nav.mode")}</span>
            </Link>

            <Link
              href="/rayon/saveurs"
              className="flex items-center gap-2 text-xs font-semibold text-gray-300 hover:text-white hover:bg-white/10 px-3.5 py-1.5 rounded-full transition-all group"
            >
              <span className="w-2 h-2 rounded-full bg-[#FF6B35] group-hover:scale-125 transition-transform" />
              <span>{t("nav.saveurs")}</span>
            </Link>

            <span className="w-px h-4 bg-white/15 mx-1" />

            <Link
              href="/about"
              className="text-xs font-semibold text-gray-300 hover:text-white hover:bg-white/10 px-3 py-1.5 rounded-full transition-all"
            >
              {lang === "zh" ? "关于我们" : lang === "en" ? "About" : "À propos"}
            </Link>

            <Link
              href="/contact"
              className="text-xs font-semibold text-gray-300 hover:text-white hover:bg-white/10 px-3 py-1.5 rounded-full transition-all"
            >
              {lang === "zh" ? "联系我们" : "Contact"}
            </Link>
          </nav>

          {/* Right Utilities */}
          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            <CurrencySelector variant="dark" />
            <LanguageSelector variant="dark" />

            {user ? (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  href="/dashboard"
                  className="flex items-center gap-1.5 text-xs font-bold text-white bg-white/10 hover:bg-white/20 border border-white/15 px-3.5 py-2 rounded-xl transition-all"
                >
                  <User size={14} className="text-[#C7D300]" />
                  <span className="max-w-[120px] truncate">
                    {userData?.displayName || user.displayName || t("nav.account")}
                  </span>
                </Link>
                <button
                  onClick={signOut}
                  className="hidden md:block text-xs font-medium text-rose-300 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-2 rounded-xl transition-colors cursor-pointer"
                >
                  {t("nav.logout")}
                </button>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-1.5">
                <Link
                  href="/login"
                  aria-label={t("nav.login")}
                  className="flex items-center gap-1.5 text-xs font-bold text-gray-200 hover:text-white bg-white/10 hover:bg-white/15 border border-white/10 px-3.5 py-2 rounded-xl transition-colors"
                >
                  <span>{t("nav.login")}</span>
                </Link>
              </div>
            )}

            <NotificationBell />

            {/* Cart Trigger */}
            <button
              onClick={openCart}
              className="relative p-1.5 sm:p-2.5 text-white bg-white/10 hover:bg-[#C7D300] hover:text-[#0F1D27] rounded-xl border border-white/15 transition-all duration-200 group cursor-pointer shadow-md shrink-0"
              title="Votre Panier & Factures Proformas"
            >
              <ShoppingBag size={17} className="sm:w-[19px] sm:h-[19px] group-hover:scale-110 transition-transform" />
              {totalItems > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 sm:w-5 sm:h-5 bg-[#FF6B35] text-white text-[9px] sm:text-[10px] font-black rounded-full flex items-center justify-center border-2 border-[#0F1D27] shadow-sm animate-pulse">
                  {totalItems}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden mt-2 max-w-7xl mx-auto bg-[#0F1D27]/95 backdrop-blur-2xl border border-white/10 rounded-2xl p-4 flex flex-col gap-1 shadow-2xl text-white animate-in slide-in-from-top-2 duration-200">
            <div className="flex items-center gap-2 pb-2 mb-1 border-b border-white/10">
              {user ? (
                <>
                  <Link
                    href="/dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-bold bg-white/10 hover:bg-white/15 text-white rounded-xl border border-white/15"
                  >
                    <User size={14} className="text-[#C7D300]" />
                    <span className="truncate">{userData?.displayName || user.displayName || t("nav.account")}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      signOut();
                    }}
                    className="py-2.5 px-3 text-xs font-semibold bg-rose-500/15 text-rose-300 rounded-xl border border-rose-500/20 cursor-pointer"
                  >
                    {t("nav.logout")}
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-bold bg-white/10 hover:bg-white/15 text-white rounded-xl border border-white/15"
                >
                  <User size={14} className="text-[#C7D300]" />
                  <span>{t("nav.login")}</span>
                </Link>
              )}
            </div>
            {[
              { href: "/rayon/connect", icon: Wifi, label: "Rayon Connect & Tech", color: "#00B5A5" },
              { href: "/rayon/immo", icon: Building, label: "Rayon Immobilier & Hôtels", color: "#4C6EF5" },
              { href: "/rayon/mode", icon: Shirt, label: "Rayon Mode & Lifestyle", color: "#D4B08C" },
              { href: "/rayon/saveurs", icon: UtensilsCrossed, label: "Rayon Saveurs & Restos", color: "#FF6B35" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3.5 py-3 rounded-xl hover:bg-white/10 transition-colors text-sm font-medium"
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${item.color}20`, color: item.color }}
                >
                  <item.icon size={16} />
                </div>
                <span>{item.label}</span>
              </Link>
            ))}
            <div className="grid grid-cols-2 gap-2 border-t border-white/10 mt-2 pt-3">
              <Link
                href="/about"
                onClick={() => setMobileMenuOpen(false)}
                className="py-2 px-3 text-center text-xs font-semibold bg-white/5 hover:bg-white/10 text-white rounded-xl border border-white/10"
              >
                À propos
              </Link>
              <Link
                href="/contact"
                onClick={() => setMobileMenuOpen(false)}
                className="py-2 px-3 text-center text-xs font-semibold bg-white/5 hover:bg-white/10 text-white rounded-xl border border-white/10"
              >
                Contact
              </Link>
            </div>
            <div className="flex gap-2 pt-1">
              <Link
                href="/supplier/register"
                onClick={() => setMobileMenuOpen(false)}
                className="flex-1 py-2.5 text-center text-xs font-bold bg-[#C7D300] text-[#0F1D27] rounded-xl"
              >
                {t("nav.becomeSupplier")}
              </Link>
              <Link
                href="/help"
                onClick={() => setMobileMenuOpen(false)}
                className="py-2.5 px-4 text-center text-xs font-semibold bg-white/10 text-white rounded-xl"
              >
                {lang === "zh" ? "帮助" : lang === "en" ? "Help" : "Aide"}
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 mt-2">
              {(["fr", "en", "zh"] as LanguageCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setLang(code);
                    setMobileMenuOpen(false);
                  }}
                  className={`py-2 text-center text-xs font-bold rounded-xl border transition-colors ${
                    lang === code
                      ? "bg-[#C7D300]/20 text-[#C7D300] border-[#C7D300]/40"
                      : "bg-white/10 text-white border-white/10"
                  }`}
                >
                  {code === "fr" ? "🇫🇷 FR" : code === "en" ? "🇬🇧 EN" : "🇨🇳 中文"}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* ═══════════════════════════════════════════════════════
          HERO SECTION — Full-Bleed Sliding Carousel & High CRO
      ═══════════════════════════════════════════════════════ */}
      <section className="relative min-h-[90vh] sm:min-h-[92vh] flex items-center bg-[#0F1D27] overflow-hidden -mt-16 sm:-mt-20 pt-24 sm:pt-28 pb-24 sm:pb-16">
        {/* Full-Bleed Sliding Background Images behind the headline (Mobile + Desktop) */}
        <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
          {heroSlides.map((slide, idx) => {
            const isActive = idx === activeHeroSlide;
            return (
              <div
                key={slide.src}
                aria-hidden={!isActive}
                className={`absolute inset-0 transition-all duration-[1400ms] ease-out ${
                  isActive ? "opacity-100 scale-105" : "opacity-0 scale-100"
                }`}
              >
                <OptimizedImage
                  src={slide.src}
                  alt={slide.alt}
                  fill
                  priority={idx === 0}
                  className="object-cover object-center"
                  sizes="100vw"
                />
              </div>
            );
          })}

          {/* Multi-layer cinematic readability scrim (preserves crisp text contrast on all 4 slides) */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#0F1D27]/95 via-[#0F1D27]/75 to-[#0F1D27]/35" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F1D27] via-[#0F1D27]/20 to-[#0F1D27]/55" />
          <div className="absolute inset-0 bg-[radial-gradient(#ffffff08_1px,transparent_1px)] [background-size:24px_24px]" />
        </div>

        {/* Subtle Brand Ambient Glow */}
        <div className="absolute top-1/4 left-1/3 -translate-x-1/2 -translate-y-1/2 w-[min(640px,110vw)] h-[440px] bg-gradient-to-tr from-[#C7D300]/16 via-[#00B5A5]/14 to-[#4C6EF5]/14 rounded-full blur-[120px] pointer-events-none animate-rayons-aurora" />

        {/* Desktop Floating Active Slide Card & Controls (Bottom-Right) */}
        <div className="hidden lg:flex flex-col items-end gap-3 absolute bottom-10 right-8 z-20">
          <Link
            href={heroSlides[activeHeroSlide].href}
            className="group bg-[#0F1D27]/75 hover:bg-[#0F1D27]/90 backdrop-blur-xl border border-white/15 hover:border-[#C7D300]/45 rounded-2xl px-5 py-3.5 flex items-center gap-3.5 shadow-2xl transition-all"
          >
            <span className="relative flex h-3 w-3 shrink-0">
              <span
                className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
                style={{ backgroundColor: heroSlides[activeHeroSlide].accent }}
              />
              <span
                className="relative inline-flex rounded-full h-3 w-3"
                style={{ backgroundColor: heroSlides[activeHeroSlide].accent }}
              />
            </span>
            <div>
              <p className="text-white font-bold text-sm leading-tight flex items-center gap-1.5">
                <span>{heroSlides[activeHeroSlide].label}</span>
                <ArrowRight size={13} className="text-[#C7D300] transition-transform group-hover:translate-x-0.5" />
              </p>
              <p className="text-gray-300 text-xs">{heroSlides[activeHeroSlide].caption}</p>
            </div>
          </Link>

          {/* Slide Navigation Dots (Desktop) */}
          <div className="flex items-center gap-2 bg-[#0F1D27]/70 backdrop-blur-xl border border-white/15 rounded-full px-3 py-2">
            {heroSlides.map((slide, idx) => {
              const isActive = idx === activeHeroSlide;
              return (
                <button
                  key={slide.src}
                  type="button"
                  onClick={() => setActiveHeroSlide(idx)}
                  aria-label={`Afficher ${slide.label}`}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                    isActive ? "w-8 bg-[#C7D300]" : "w-2 bg-white/35 hover:bg-white/65"
                  }`}
                />
              );
            })}
            <span className="ml-1.5 text-[11px] font-mono font-bold text-white/75 tabular-nums">
              0{activeHeroSlide + 1}/0{heroSlides.length}
            </span>
          </div>
        </div>

        {/* Content Container */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 w-full">
          <div className="max-w-3xl lg:max-w-[58%]">

            {/* Human trust signal with customer avatars */}
            <div className="inline-flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-[#0F1D27]/65 border border-white/20 backdrop-blur-md mb-5 sm:mb-6 max-w-full">
              <div className="flex -space-x-1.5 shrink-0">
                {["MC", "PB", "AK"].map((init, i) => (
                  <div
                    key={i}
                    className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-gradient-to-br from-[#C7D300] to-[#96a000] flex items-center justify-center text-[8px] sm:text-[9px] font-black text-[#0F1D27] ring-2 ring-[#0F1D27]"
                  >
                    {init}
                  </div>
                ))}
              </div>
              <span className="text-[11px] sm:text-sm font-medium text-gray-100 truncate">
                <span className="sm:hidden">+12 000 commandes livrées en RDC</span>
                <span className="hidden sm:inline">Déjà +12 000 commandes livrées avec succès en RDC</span>
              </span>
              <span className="hidden sm:inline text-[#C7D300] text-xs font-bold shrink-0">★★★★★</span>
            </div>

            {/* Original main headline */}
            <h1 className="font-heading text-3xl sm:text-4xl md:text-5xl font-extrabold text-white leading-[1.12] mb-5 tracking-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)]">
              {t("home.heroTitle1")}{" "}
              <span className="rayons-text-shimmer relative">
                {t("home.heroTitle2")}
                <svg className="absolute -bottom-1 left-0 w-full" height="6" viewBox="0 0 200 6" fill="none">
                  <path d="M0 5 Q50 1 100 5 Q150 1 200 5" stroke="#C7D300" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.7" />
                </svg>
              </span>
            </h1>

            {/* Original subheadline */}
            <p className="text-gray-200 text-sm sm:text-base md:text-lg mb-7 max-w-xl leading-relaxed drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)]">
              {t("home.heroSubtitle")}
            </p>

            {/* Universal Search Bar with Glass Glow */}
            <div className="mb-8 max-w-2xl p-1 bg-[#0F1D27]/55 backdrop-blur-2xl border border-white/20 rounded-2xl shadow-2xl">
              <UniversalSearchBar products={dbProducts} properties={dbProperties} />
            </div>

            {/* Primary Action Buttons */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-3.5">
              <button
                onClick={() => document.getElementById("rayons")?.scrollIntoView({ behavior: "smooth" })}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rayons-btn-primary rayons-btn-sheen font-heading px-6 sm:px-7 py-3.5 sm:py-4 text-sm sm:text-base cursor-pointer"
              >
                <span>{t("home.exploreRayons")}</span>
                <ArrowRight size={18} />
              </button>

              <Link
                href="/supplier/register"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 sm:py-4 rounded-xl text-white font-bold text-sm sm:text-base bg-[#0F1D27]/65 hover:bg-[#0F1D27]/85 border border-white/25 backdrop-blur-md transition-all active:scale-95"
              >
                <span>{t("home.openShop")}</span>
                <BadgeCheck size={18} className="text-[#C7D300]" />
              </Link>
            </div>

            {/* Mobile / Tablet Slide Indicators */}
            <div className="mt-6 flex lg:hidden items-center justify-between gap-3 bg-[#0F1D27]/65 backdrop-blur-md border border-white/15 rounded-xl px-3.5 py-2.5">
              <Link
                href={heroSlides[activeHeroSlide].href}
                className="flex items-center gap-2 min-w-0"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: heroSlides[activeHeroSlide].accent }}
                />
                <span className="text-xs font-bold text-white truncate">
                  {heroSlides[activeHeroSlide].label}
                </span>
                <span className="text-[11px] text-gray-300 truncate hidden xs:inline">
                  · {heroSlides[activeHeroSlide].caption}
                </span>
              </Link>
              <div className="flex items-center gap-1.5 shrink-0">
                {heroSlides.map((slide, idx) => (
                  <button
                    key={slide.src}
                    type="button"
                    onClick={() => setActiveHeroSlide(idx)}
                    aria-label={`Slide ${idx + 1}: ${slide.label}`}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      idx === activeHeroSlide ? "w-6 bg-[#C7D300]" : "w-1.5 bg-white/35"
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Trust Mini-Bar */}
            <div className="mt-8 pt-6 border-t border-white/15 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs text-gray-200">
              <div className="flex items-center gap-2">
                <CheckCircle size={15} className="text-[#C7D300]" />
                <span>Paiement consigné : 0 risque d&apos;arnaque</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle size={15} className="text-[#00B5A5]" />
                <span>Facture proforma immédiate en 1 clic</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle size={15} className="text-[#4C6EF5]" />
                <span>Boutiques vérifiées à Kinshasa &amp; provinces</span>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════
          STATS COUNTER BAR — Social Proof
      ═══════════════════════════════════════════════════════ */}
      <section ref={statsRef} className="bg-[#0F1D27] border-y border-white/10 relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
          {stats.map((stat, i) => (
            <div key={i} className="flex flex-col items-center">
              <div className="text-3xl sm:text-5xl font-heading font-black text-white mb-1 tracking-tight">
                <span className="bg-gradient-to-r from-white via-gray-100 to-gray-300 bg-clip-text text-transparent">
                  {statCounts[i].toLocaleString()}
                </span>
                <span className="text-[#C7D300]">{stat.suffix}</span>
              </div>
              <p className="text-xs sm:text-sm text-gray-400 font-medium">{stat.label}</p>
            </div>
          ))}
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-2 bg-gradient-to-b from-transparent to-black/25 pointer-events-none" />
      </section>

      {/* ═══════════════════════════════════════════════════════
          MAIN CONTENT — BENTO SHOWCASE & PRODUCT GRIDS
      ═══════════════════════════════════════════════════════ */}
      <main className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-16 pb-24 space-y-24">
        {/* Soft atmospheric gradient behind the Bento Showcase */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[min(900px,100%)] h-[350px] bg-gradient-to-b from-[#0F1D27]/4 via-transparent to-transparent rounded-full blur-3xl pointer-events-none -z-10" />

        {/* ── SECTION : LES 4 RAYONS EN BENTO GRID ── */}
        <section id="rayons" className="scroll-mt-24">
          <div className="text-center mb-6 sm:mb-12">
            <span className="inline-block text-[11px] sm:text-xs font-bold uppercase tracking-widest text-[#00B5A5] bg-[#00B5A5]/10 border border-[#00B5A5]/30 px-3 py-0.5 sm:px-3.5 sm:py-1 rounded-full mb-2 sm:mb-3">
              Quatre univers d&apos;excellence
            </span>
            <h2 className="text-2xl sm:text-5xl font-heading font-black text-[#0F1D27] tracking-tight">
              {t("home.rayonsTitle")}
            </h2>
            <p className="text-gray-500 mt-2 sm:mt-3 max-w-xl mx-auto text-xs sm:text-base px-2">
              {t("home.rayonsSubtitle")}
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            {rayons.map((r) => (
              <Link
                key={r.id}
                href={r.href}
                className="group relative bg-white rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 border border-slate-200/90 hover:border-slate-300 shadow-xs hover:shadow-2xl hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between overflow-hidden"
              >
                {/* Glow ring on hover */}
                <div
                  className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                  style={{ background: `radial-gradient(circle at top right, ${r.glowColor}, transparent 65%)` }}
                />

                <div className="relative z-10">
                  <div className="flex items-center justify-between mb-3 sm:mb-5">
                    <div
                      className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl flex items-center justify-center transition-transform duration-300 group-hover:scale-110 shadow-xs"
                      style={{ backgroundColor: `${r.color}18`, color: r.color }}
                    >
                      <r.icon className="w-4 h-4 sm:w-6 sm:h-6" />
                    </div>
                    <span
                      className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-lg border"
                      style={{ color: r.color, backgroundColor: `${r.color}10`, borderColor: `${r.color}30` }}
                    >
                      {t(`rayon.${r.id}.badge`, r.badge)}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-xl font-heading font-extrabold text-[#0F1D27] mb-1 sm:mb-2 flex items-center justify-between">
                    <span>{t(`rayon.${r.id}.title`, r.title)}</span>
                    <ChevronRight
                      size={16}
                      className="text-gray-400 group-hover:translate-x-1 transition-transform hidden sm:block"
                      style={{ color: r.color }}
                    />
                  </h3>
                  <p className="text-[11px] sm:text-xs text-gray-500 leading-snug sm:leading-relaxed line-clamp-2 sm:line-clamp-none">{t(`rayon.${r.id}.desc`, r.desc)}</p>
                </div>

                <div className="relative z-10 pt-3 sm:pt-5 mt-2.5 sm:mt-4 border-t border-gray-100 flex items-center justify-between text-[11px] sm:text-xs font-bold" style={{ color: r.color }}>
                  <span>{t("home.discoverRayon")}</span>
                  <ArrowRight size={13} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* ── SECTION : TRADE ASSURANCE & SÉQUESTRE ── */}
        <section className="rounded-3xl bg-[#0F1D27] px-6 sm:px-12 py-16 relative overflow-hidden text-white shadow-2xl">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,#C7D30015,transparent_55%)] pointer-events-none" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,#00B5A510,transparent_55%)] pointer-events-none" />

          <div className="relative z-10 text-center mb-12">
            <span className="inline-block text-xs font-bold uppercase tracking-widest text-[#C7D300] bg-[#C7D300]/10 border border-[#C7D300]/30 px-3.5 py-1 rounded-full mb-3">
              {t("home.badge")}
            </span>
            <h2 className="text-3xl sm:text-5xl font-heading font-black tracking-tight text-white">
              {t("home.whyTitle")}
            </h2>
            <p className="text-gray-400 mt-3 max-w-xl mx-auto text-sm sm:text-base">
              {t("home.whySubtitle")}
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {whyFeatures.map((f, i) => (
              <div
                key={i}
                className="bg-white/5 border border-white/10 rounded-2xl p-6 hover:bg-white/10 hover:border-white/20 transition-all flex flex-col justify-between group"
              >
                <div>
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-md"
                    style={{ backgroundColor: `${f.color}20`, color: f.color }}
                  >
                    <f.icon size={24} />
                  </div>
                  <h3 className="font-heading font-bold text-white text-base mb-2">{f.title}</h3>
                  <p className="text-xs text-gray-400 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── SECTION : GRILLES PRODUITS PAR RAYONS ── */}
        {(() => {
          const renderProductGrid = (
            title: string,
            subtitle: string,
            categoryFilter: string,
            link: string,
            accentColor: string
          ) => {
            const isImmoSection = categoryFilter.toLowerCase() === "immo";
            const isSaveursSection = categoryFilter.toLowerCase() === "saveurs";

            const items = isImmoSection
              ? dbProperties.slice(0, 6)
              : dbProducts.filter((p) => {
                  const cat = (p.category || "").toLowerCase();
                  if (isSaveursSection) {
                    return (
                      cat.includes("saveurs") ||
                      cat.includes("resto") ||
                      cat.includes("cuisine") ||
                      cat.includes("repas") ||
                      cat.includes("food")
                    );
                  }
                  return cat.includes(categoryFilter.toLowerCase());
                }).slice(0, 6);

            return (
              <section key={categoryFilter} className="mt-4">
                <div className="flex flex-col mb-5 px-1 gap-1">
                  <div>
                    <span
                      className="text-[11px] font-bold px-3 py-1 rounded-full uppercase tracking-wider border inline-block"
                      style={{
                        color: accentColor,
                        backgroundColor: `${accentColor}12`,
                        borderColor: `${accentColor}30`,
                      }}
                    >
                      {subtitle}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <h2 className="text-2xl sm:text-3xl font-heading font-black text-[#0F1D27] tracking-tight">
                      {title}
                    </h2>
                    <Link
                      href={link}
                      className="text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all hover:translate-x-1"
                      style={{ color: accentColor }}
                    >
                      <span>Consulter tout le rayon</span>
                      <ChevronRight size={16} />
                    </Link>
                  </div>
                </div>

                {loading ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3">
                    {[1, 2, 3, 4, 5, 6].map((i) => (
                      <div key={i} className="animate-pulse bg-white rounded-xl sm:rounded-2xl h-48 border border-gray-100 p-2.5" />
                    ))}
                  </div>
                ) : items.length === 0 ? (
                  <div className="text-center py-10 bg-white rounded-2xl border border-dashed border-gray-200">
                    <p className="text-gray-400 text-xs font-medium">Bientôt de nouvelles offres dans ce rayon.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3">
                    {items.map((item, idx) => {
                      const itemName = item.title?.fr || item.title || item.name || "Article";
                      const itemImage =
                        item.image ||
                        item.imageUrl ||
                        item.images?.[0] ||
                        "https://images.unsplash.com/photo-1522071820081-009f0129c71c";

                      if (!isImmoSection) {
                        const normalizedCardCat: "mode" | "connect" | "saveurs" = isSaveursSection
                          ? "saveurs"
                          : categoryFilter.toLowerCase() === "mode"
                          ? "mode"
                          : "connect";

                        return (
                          <ProductCard
                            key={item.id}
                            product={item}
                            lang={lang}
                            t={{ details: t("home.details") }}
                            category={normalizedCardCat}
                            index={idx}
                            handleChat={(prod) =>
                              openChatForProduct({
                                id: prod.id,
                                supplierId: prod.supplierId || "admin",
                                name: prod.title?.fr || prod.title || prod.name || "Produit",
                                price: prod.price,
                                image: prod.image || prod.imageUrl || prod.images?.[0] || "",
                              })
                            }
                            onBuy={(prod) => setSelectedBuyProduct(prod)}
                          />
                        );
                      }

                      const itemCategory =
                        item.immoBranch === "hotel"
                          ? "Hôtel / Nuitée"
                          : item.typeTransaction || "Immobilier";
                      const detailHref = `/rayon/immo`;

                      return (
                        <div
                          key={item.id}
                          className="group bg-white rounded-xl sm:rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all duration-300 border border-gray-100 flex flex-col justify-between h-full"
                        >
                          <div
                            className="relative h-24 sm:h-28 w-full max-h-28 overflow-hidden bg-slate-100 flex items-center justify-center shrink-0"
                            style={{ height: "104px", maxHeight: "112px" }}
                          >
                            <Link href={detailHref} className="block w-full h-full relative">
                              <OptimizedImage
                                src={itemImage}
                                alt={itemName}
                                fill
                                sizes="(max-width: 640px) 45vw, (max-width: 1024px) 25vw, 180px"
                                className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                              />
                            </Link>
                            <div className="absolute top-2 left-2 pointer-events-none flex items-center gap-1 bg-white/95 backdrop-blur-md px-1.5 sm:px-2 py-0.5 rounded border border-gray-200/80 shadow-xs text-[8px] sm:text-[9px] font-bold text-[#4C6EF5] uppercase tracking-wider">
                              <span>{itemCategory}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                openChatForProduct({
                                  id: item.id,
                                  supplierId: item.supplierId || "admin",
                                  name: itemName,
                                  price: item.price,
                                  image: item.images?.[0] || item.imageUrl || "",
                                })
                              }
                              className="absolute top-2 right-2 w-7 h-7 bg-white/95 hover:bg-[#0F1D27] text-gray-700 hover:text-[#C7D300] rounded-full flex items-center justify-center shadow-sm transition-all active:scale-90 cursor-pointer"
                              title="Discuter / Négocier le devis"
                            >
                              <MessageCircle size={13} />
                            </button>
                          </div>

                          <div className="p-2.5 sm:p-3 flex flex-col flex-1 justify-between">
                            <div>
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="text-[9px] sm:text-[10px] font-bold text-gray-400 truncate max-w-[55%]">
                                  {item.commune || item.city || "Kinshasa"}
                                </span>
                                <span className="flex items-center bg-[#0F1D27]/10 text-[#0F1D27] px-1.5 py-0.5 rounded text-[8px] sm:text-[9px] font-bold border border-[#0F1D27]/20 shrink-0">
                                  <ShieldCheck size={10} className="mr-0.5 text-[#C7D300]" /> Vérifié
                                </span>
                              </div>
                              <Link href={detailHref} className="block">
                                <h3 className="font-semibold text-gray-900 text-xs leading-snug mb-1 line-clamp-2 min-h-[2rem] group-hover:text-[#0F1D27] transition-colors">
                                  {itemName}
                                </h3>
                              </Link>
                              <div className="font-heading font-extrabold text-xs sm:text-sm text-gray-900 mb-2">
                                {formatPrice(item.price)}
                                {item.immoBranch === "hotel" && (
                                  <span className="text-[9px] text-gray-400 font-normal"> / nuit</span>
                                )}
                                {item.typeTransaction?.toLowerCase().includes("locat") && (
                                  <span className="text-[9px] text-gray-400 font-normal"> / mois</span>
                                )}
                              </div>
                            </div>

                            <div className="mt-auto flex items-center gap-1 sm:gap-1.5 pt-1.5 border-t border-gray-50">
                              <Link
                                href={detailHref}
                                className="flex-1 min-w-0 py-1.5 sm:py-2 bg-[#0F1D27] hover:bg-[#1a2e3b] text-[#C7D300] text-[10px] sm:text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1 active:scale-95 cursor-pointer shadow-2xs"
                              >
                                <span className="truncate">Voir le bien</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() =>
                                  openChatForProduct({
                                    id: item.id,
                                    supplierId: item.supplierId || "admin",
                                    name: itemName,
                                    price: item.price,
                                    image: item.images?.[0] || item.imageUrl || "",
                                  })
                                }
                                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0"
                                title="Discuter / Négocier le devis"
                              >
                                <MessageCircle size={12} className="text-emerald-600" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          };

          return (
            <div className="space-y-16">
              {renderProductGrid("Populaire en Mode & Luxe", "Collections Tendance", "Mode", "/rayon/mode", "#D4B08C")}
              {renderProductGrid("Innovations & Tech Connect", "Starlink & Électronique", "Connect", "/rayon/connect", "#00B5A5")}
              {renderProductGrid("Saveurs & Restaurants Locaux", "Gastronomie & Livraisons", "Saveurs", "/rayon/saveurs", "#FF6B35")}
              {renderProductGrid("Biens Immobiliers & Hôtels", "Résidences & Hôtellerie", "Immo", "/rayon/immo", "#4C6EF5")}
            </div>
          );
        })()}

        {/* ── SECTION : TÉMOIGNAGES CLIENTS ── */}
        <section className="mt-8">
          <div className="text-center mb-10">
            <span className="inline-block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">
              Retours d&apos;expérience
            </span>
            <h2 className="text-3xl sm:text-4xl font-heading font-black text-[#0F1D27] tracking-tight">
              Ce que disent nos clients
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {testimonials.map((t, i) => (
              <div
                key={i}
                className={`bg-white rounded-3xl p-6 border transition-all duration-300 shadow-sm ${
                  i === activeTestimonial
                    ? "border-[#C7D300] ring-2 ring-[#C7D300]/20 shadow-xl"
                    : "border-slate-200/80"
                }`}
              >
                <div className="flex gap-1 mb-4">
                  {Array.from({ length: t.stars }).map((_, s) => (
                    <Star key={s} size={15} className="text-[#C7D300] fill-[#C7D300]" />
                  ))}
                </div>

                <blockquote className="text-gray-700 text-xs sm:text-sm leading-relaxed mb-6 italic">
                  &ldquo;{t.quote}&rdquo;
                </blockquote>

                <div className="flex items-center gap-3 pt-3 border-t border-gray-100">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-[#0F1D27] text-xs font-black shadow-xs"
                    style={{ backgroundColor: `${t.rayonColor}20`, color: t.rayonColor }}
                  >
                    {t.avatar}
                  </div>
                  <div>
                    <p className="font-bold text-xs text-[#0F1D27]">{t.name}</p>
                    <p className="text-[11px] text-gray-400">{t.role}</p>
                  </div>
                  <span
                    className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full"
                    style={{ backgroundColor: `${t.rayonColor}15`, color: t.rayonColor }}
                  >
                    {t.rayon}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── SECTION : CTA FOURNISSEUR PREMIUM ── */}
        <section className="rounded-3xl overflow-hidden relative bg-gradient-to-br from-[#0F1D27] to-[#152a38] p-8 sm:p-14 flex flex-col md:flex-row items-center justify-between gap-8 text-white shadow-2xl border border-white/10">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_50%,#C7D30015,transparent_60%)] pointer-events-none" />

          <div className="relative z-10 flex-1 text-center md:text-left">
            <span className="inline-block text-xs font-bold uppercase tracking-widest text-[#C7D300] bg-[#C7D300]/10 border border-[#C7D300]/30 px-3 py-1 rounded-full mb-3">
              Fournisseurs & Professionnels
            </span>
            <h2 className="text-3xl sm:text-4xl font-heading font-black mb-3 leading-tight">
              Rejoignez les <span className="text-[#C7D300]">240+ vendeurs</span> certifiés sur Rayons.
            </h2>
            <p className="text-gray-300 text-xs sm:text-sm max-w-lg leading-relaxed">
              Ouvrez votre boutique officielle, vendez dans toute la RDC et bénéficiez de notre système de séquestre sécurisé.
            </p>
          </div>

          <div className="relative z-10 flex flex-col sm:flex-row gap-3 shrink-0 w-full sm:w-auto">
            <Link
              href="/supplier/register"
              className="inline-flex items-center justify-center gap-2 bg-[#C7D300] text-[#0F1D27] font-heading font-black px-7 py-3.5 rounded-xl hover:bg-[#b5c000] active:scale-95 transition-all shadow-xl shadow-[#C7D300]/20 text-xs sm:text-sm whitespace-nowrap"
            >
              <span>Créer mon espace vendeur</span>
              <ArrowRight size={16} />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center px-5 py-3.5 rounded-xl text-white font-semibold text-xs bg-white/10 hover:bg-white/15 border border-white/20 transition-all text-center"
            >
              J&apos;ai déjà un compte
            </Link>
          </div>
        </section>

      </main>

      <DirectBuyModal
        isOpen={!!selectedBuyProduct}
        onClose={() => setSelectedBuyProduct(null)}
        product={selectedBuyProduct}
      />

      <Footer />
      <AlibabaClientBottomNav />
    </div>
  );
}
