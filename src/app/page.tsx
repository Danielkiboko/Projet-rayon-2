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
import { RayonNavbar } from "@/modules/rayons/shared/RayonNavbar";
import { ProductCard } from "@/modules/rayons/shared/ProductCard";
import { isNewProperty } from "@/lib/propertyFreshness";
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

// --- Hero Background Carousel Slides (Vraies photos réelles lumineuses, identiques aux Rayons) ---
const heroSlides = [
  {
    src: "https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&q=80&w=2000",
    alt: "Rayons Mode — Prêt-à-porter & Accessoires",
    label: "Rayons Mode",
    caption: "Collections & Accessoires",
    href: "/rayon/mode",
    accent: "#D4B08C",
  },
  {
    src: "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&q=80&w=2000",
    alt: "Rayons Connect — Tech, Starlink & Smartphones",
    label: "Rayons Connect",
    caption: "Starlink, Smartphones & Tech",
    href: "/rayon/connect",
    accent: "#00B5A5",
  },
  {
    src: "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&q=80&w=2000",
    alt: "Rayons Immo — Villas, Appartements & Hôtels",
    label: "Rayons Immo",
    caption: "Villas, Appartements & Hôtels",
    href: "/rayon/immo",
    accent: "#4C6EF5",
  },
  {
    src: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&q=80&w=2000",
    alt: "Rayons Saveurs — Restaurants & Gastronomie",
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
          HEADER — Identique aux pages Rayons (RayonNavbar)
      ═══════════════════════════════════════════════════════ */}
      <RayonNavbar category="home" />

      {/* ═══════════════════════════════════════════════════════
          HERO SECTION — Pleine largeur, photos lumineuses + Carte Recherche chevauchante
      ═══════════════════════════════════════════════════════ */}
      <section className="relative w-full overflow-hidden bg-[#0F1D27] pt-8 sm:pt-12 md:pt-14 pb-20 sm:pb-24 md:pb-28">
        {/* Diaporama plein cadre de 4 vraies photos lumineuses */}
        <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
          {heroSlides.map((slide, idx) => {
            const isActive = idx === activeHeroSlide;
            return (
              <div
                key={slide.src}
                aria-hidden={!isActive}
                className={`absolute inset-0 transition-all duration-1000 ease-out ${
                  isActive ? "opacity-100 scale-105" : "opacity-0 scale-100"
                }`}
              >
                <img
                  src={slide.src}
                  alt={slide.alt}
                  className="w-full h-full object-cover object-center"
                />
              </div>
            );
          })}

          {/* Voile léger pour garder la photo claire & lumineuse tout en gardant le texte parfaitement lisible */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#0F1D27]/78 via-[#0F1D27]/42 to-[#0F1D27]/15" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F1D27]/45 via-transparent to-transparent" />
        </div>

        {/* Contenu d'accroche aligné à gauche */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-[11px] sm:text-xs font-semibold text-white/90 tracking-wide mb-2 drop-shadow-xs">
              Marketplace Officielle en RDC — Kinshasa, Lubumbashi, Goma, Bukavu
            </p>

            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight leading-tight mb-2.5 drop-shadow-[0_2px_12px_rgba(0,0,0,0.35)]">
              {t("home.heroTitle1")}{" "}
              <span className="text-[#C7D300]">{t("home.heroTitle2")}</span>
            </h1>

            <p className="text-white/95 text-xs sm:text-sm md:text-base mb-4 max-w-xl leading-relaxed drop-shadow-xs">
              {t("home.heroSubtitle")}
            </p>

            {/* Pastille active + indicateurs de diaporama */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0F1D27]/75 backdrop-blur-md border border-white/20 text-[11px] sm:text-xs font-semibold text-white shadow-sm">
                <span className="w-2 h-2 rounded-full bg-[#C7D300] animate-pulse" />
                <span>4 800+ produits &amp; biens vérifiés</span>
              </div>

              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#0F1D27]/60 backdrop-blur-md border border-white/15">
                {heroSlides.map((slide, idx) => (
                  <button
                    key={slide.src}
                    type="button"
                    onClick={() => setActiveHeroSlide(idx)}
                    aria-label={`Afficher ${slide.label}`}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      idx === activeHeroSlide ? "w-5 bg-[#C7D300]" : "w-1.5 bg-white/55 hover:bg-white/85"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════
          CARTE DE RECHERCHE FLOTTANTE CHEVAUCHANT L'ACCROCHE
      ═══════════════════════════════════════════════════════ */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 -mt-12 sm:-mt-16 relative z-20">
        <div className="bg-white rounded-2xl sm:rounded-3xl shadow-xl shadow-[#0F1D27]/10 border border-slate-200/80 p-4 sm:p-6">
          {/* Onglets Rayons façon pilules */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-3.5 border-b border-slate-100 scrollbar-none">
            {[
              { id: "all", label: "Tous les Rayons", href: "#rayons", color: "#0F1D27" },
              { id: "connect", label: "Connect & Tech", href: "/rayon/connect", color: "#00B5A5" },
              { id: "immo", label: "Immo & Hôtels", href: "/rayon/immo", color: "#4C6EF5" },
              { id: "mode", label: "Mode & Luxe", href: "/rayon/mode", color: "#D4B08C" },
              { id: "saveurs", label: "Saveurs & Restos", href: "/rayon/saveurs", color: "#FF6B35" },
            ].map((tab) =>
              tab.id === "all" ? (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedQuickRayon("all")}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#0F1D27] text-[#C7D300] shadow-xs whitespace-nowrap cursor-pointer"
                >
                  {tab.label}
                </button>
              ) : (
                <Link
                  key={tab.id}
                  href={tab.href}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-[#0F1D27] bg-slate-100/80 hover:bg-slate-200/70 transition-all whitespace-nowrap flex items-center gap-1.5"
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: tab.color }} />
                  <span>{tab.label}</span>
                </Link>
              )
            )}
          </div>

          {/* Barre de recherche universelle (Nom ou N° Produit RY-...) */}
          <div className="w-full">
            <UniversalSearchBar products={dbProducts} properties={dbProperties} />
          </div>

          {/* Raccourcis populaires en bas de carte */}
          <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Recherches populaires :
            </span>
            {[
              { label: "Starlink", href: "/rayon/connect?search=Starlink" },
              { label: "Smartphones", href: "/rayon/connect?search=Phone" },
              { label: "Villas Gombe", href: "/rayon/immo?search=Gombe" },
              { label: "Hôtels", href: "/rayon/immo?category=hotel" },
              { label: "Montres", href: "/rayon/mode?search=Montre" },
              { label: "Restaurants", href: "/rayon/saveurs" },
            ].map((chip) => (
              <Link
                key={chip.label}
                href={chip.href}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium text-slate-600 hover:text-[#0F1D27] bg-slate-50 hover:bg-[#C7D300]/25 border border-slate-200/80 hover:border-[#C7D300] transition-all"
              >
                {chip.label}
              </Link>
            ))}
          </div>
        </div>

        {/* Barre de statistiques claire & compacte */}
        <section
          ref={statsRef}
          className="mt-4 sm:mt-5 rounded-2xl bg-white border border-slate-200/80 px-4 py-3.5 sm:py-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-center shadow-xs"
        >
          {stats.map((stat, i) => (
            <div key={i} className="rayons-kpi-hover flex flex-col items-center rounded-xl py-1.5 px-2 border border-transparent hover:bg-slate-50/80">
              <div className="text-lg sm:text-2xl font-extrabold text-[#0F1D27] tracking-tight">
                <span>{statCounts[i].toLocaleString()}</span>
                <span className="text-[#00B5A5]">{stat.suffix}</span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 font-medium">{stat.label}</p>
            </div>
          ))}
        </section>
      </div>

      {/* ═══════════════════════════════════════════════════════
          MAIN CONTENT — BENTO SHOWCASE & PRODUCT GRIDS
      ═══════════════════════════════════════════════════════ */}
      <main className="relative max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-8 sm:pt-10 pb-24 sm:pb-16 space-y-12 sm:space-y-16">
        {/* Soft atmospheric gradient behind the Bento Showcase */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[min(900px,100%)] h-[300px] bg-gradient-to-b from-[#0F1D27]/4 via-transparent to-transparent rounded-full blur-3xl pointer-events-none -z-10" />

        {/* ── SECTION : LES 4 RAYONS EN BENTO GRID ── */}
        <section id="rayons" className="scroll-mt-24">
          <div className="text-center mb-5 sm:mb-8">
            <span className="inline-block text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#00B5A5] bg-[#00B5A5]/10 border border-[#00B5A5]/30 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full mb-2">
              Quatre univers d&apos;excellence
            </span>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-[#0F1D27] tracking-tight">
              {t("home.rayonsTitle")}
            </h2>
            <p className="text-gray-500 mt-1.5 max-w-xl mx-auto text-xs sm:text-sm px-2">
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

                  <h3 className="text-sm sm:text-base font-extrabold text-[#0F1D27] mb-1 sm:mb-1.5 flex items-center justify-between">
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
        <section className="rounded-2xl sm:rounded-3xl bg-[#0F1D27] px-5 sm:px-10 py-8 sm:py-11 relative overflow-hidden text-white shadow-xl">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,#C7D30015,transparent_55%)] pointer-events-none" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,#00B5A510,transparent_55%)] pointer-events-none" />

          <div className="relative z-10 text-center mb-7 sm:mb-9">
            <span className="inline-block text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#C7D300] bg-[#C7D300]/10 border border-[#C7D300]/30 px-3 py-0.5 sm:py-1 rounded-full mb-2">
              {t("home.badge")}
            </span>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight text-white">
              {t("home.whyTitle")}
            </h2>
            <p className="text-gray-400 mt-1.5 max-w-xl mx-auto text-xs sm:text-sm">
              {t("home.whySubtitle")}
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {whyFeatures.map((f, i) => (
              <div
                key={i}
                className="bg-white/5 border border-white/10 rounded-2xl p-4 sm:p-5 hover:bg-white/10 hover:border-[#C7D300]/40 hover:-translate-y-1.5 hover:shadow-xl hover:shadow-black/30 transition-all duration-300 flex flex-col justify-between group"
              >
                <div>
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center mb-3 group-hover:scale-110 transition-transform shadow-md"
                    style={{ backgroundColor: `${f.color}20`, color: f.color }}
                  >
                    <f.icon size={20} />
                  </div>
                  <h3 className="font-bold text-white text-sm mb-1.5">{f.title}</h3>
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
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <h2 className="text-lg sm:text-2xl font-extrabold text-[#0F1D27] tracking-tight">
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
                          className="group bg-white rounded-xl sm:rounded-2xl overflow-hidden shadow-xs hover:shadow-[0_18px_36px_-10px_rgba(15,29,39,0.2)] hover:-translate-y-1.5 hover:scale-[1.02] hover:border-[#4C6EF5]/50 transition-all duration-300 border border-gray-100 flex flex-col justify-between h-full will-change-transform"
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
                            <div className="absolute top-2 left-2 pointer-events-none flex items-center gap-1 flex-wrap max-w-[75%]">
                              <span className="flex items-center gap-1 bg-white/95 backdrop-blur-md px-1.5 sm:px-2 py-0.5 rounded border border-gray-200/80 shadow-xs text-[8px] sm:text-[9px] font-bold text-[#4C6EF5] uppercase tracking-wider">
                                {itemCategory}
                              </span>
                              {isNewProperty(item.createdAt, 15) && (
                                <span className="px-1.5 py-0.5 rounded bg-[#C7D300] text-[#0F1D27] text-[8px] sm:text-[9px] font-black uppercase tracking-wider shadow-xs flex items-center gap-0.5">
                                  <span className="w-1 h-1 rounded-full bg-[#0F1D27] animate-pulse" />
                                  NEW
                                </span>
                              )}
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
                              className="absolute top-2 right-2 w-7 h-7 bg-white/95 hover:bg-[#0F1D27] text-gray-700 hover:text-[#C7D300] rounded-full flex items-center justify-center shadow-sm hover:shadow-md hover:shadow-[#C7D300]/30 hover:scale-115 hover:-translate-y-0.5 hover:rotate-6 transition-all duration-200 active:scale-90 cursor-pointer"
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
                              <div className="font-extrabold text-xs sm:text-sm text-gray-900 mb-2">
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
                                className="group/chat w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 hover:border-emerald-600 flex items-center justify-center transition-all duration-200 hover:scale-110 hover:-translate-y-0.5 hover:shadow-md hover:shadow-emerald-500/30 active:scale-95 cursor-pointer shrink-0"
                                title="Discuter / Négocier le devis"
                              >
                                <MessageCircle size={12} className="text-emerald-600 group-hover/chat:text-white group-hover/chat:scale-110 group-hover/chat:-rotate-6 transition-transform duration-200" />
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
        <section className="mt-4">
          <div className="text-center mb-6 sm:mb-8">
            <span className="inline-block text-[10px] sm:text-xs font-bold uppercase tracking-wider text-gray-400 mb-1.5">
              Retours d&apos;expérience
            </span>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-[#0F1D27] tracking-tight">
              Ce que disent nos clients
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {testimonials.map((t, i) => (
              <div
                key={i}
                className={`bg-white rounded-3xl p-6 border transition-all duration-300 shadow-sm hover:-translate-y-1.5 hover:shadow-xl hover:border-[#C7D300]/60 ${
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
        <section className="rounded-2xl sm:rounded-3xl overflow-hidden relative bg-gradient-to-br from-[#0F1D27] to-[#152a38] p-6 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6 text-white shadow-xl border border-white/10">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_50%,#C7D30015,transparent_60%)] pointer-events-none" />

          <div className="relative z-10 flex-1 text-center md:text-left">
            <span className="inline-block text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#C7D300] bg-[#C7D300]/10 border border-[#C7D300]/30 px-3 py-0.5 rounded-full mb-2.5">
              Fournisseurs & Professionnels
            </span>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold mb-2 leading-tight tracking-tight">
              Rejoignez les <span className="text-[#C7D300]">240+ vendeurs</span> certifiés sur Rayons.
            </h2>
            <p className="text-gray-300 text-xs sm:text-sm max-w-lg leading-relaxed">
              Ouvrez votre boutique officielle, vendez dans toute la RDC et bénéficiez de notre système de séquestre sécurisé.
            </p>
          </div>

          <div className="relative z-10 flex flex-col sm:flex-row gap-2.5 shrink-0 w-full sm:w-auto">
            <Link
              href="/supplier/register"
              className="inline-flex items-center justify-center gap-2 bg-[#C7D300] text-[#0F1D27] font-bold px-5 py-3 rounded-xl hover:bg-[#b5c000] active:scale-95 transition-all shadow-lg shadow-[#C7D300]/20 text-xs sm:text-sm whitespace-nowrap"
            >
              <span>Créer mon espace vendeur</span>
              <ArrowRight size={15} />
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
