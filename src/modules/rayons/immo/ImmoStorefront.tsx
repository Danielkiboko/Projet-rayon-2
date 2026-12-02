"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { 
  Home as HomeIcon, Wifi, Building2, Globe, MapPin, Maximize, 
  BedDouble, Bath, ChevronRight, Shirt, User, MessageSquare,
  Hotel, Star, Sparkles, Zap, Waves, CalendarCheck
} from "lucide-react";
import { RayonNavbar } from "@/modules/rayons/shared/RayonNavbar";
import { collection, getDocs, query, where, limit } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { ProductSkeleton } from "@/modules/shared/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useChat } from "@/context/ChatContext";
import { useCurrency } from "@/context/CurrencyContext";
import { useLanguage } from "@/context/LanguageContext";
import { isNewProperty } from "@/lib/propertyFreshness";
import { ImmoContactModal } from "./ImmoContactModal";
import PropertyDetailModal from "@/modules/shared/components/properties/PropertyDetailModal";
import AlibabaClientBottomNav from "@/modules/client/components/AlibabaClientBottomNav";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

const DICT = {
  fr: {
    home: "Accueil",
    connect: "Connect",
    immo: "Immo",
    mode: "Mode",
    saveurs: "Saveurs",
    login: "Se connecter",
    title: "Trouvez le bien de vos rêves",
    subtitle: "Découvrez notre sélection exclusive : habitations de standing (villas, appartements) et établissements hôteliers de prestige.",
    tag: "Immobilier & Hôtellerie Premium",
    all: "Tous les biens",
    sale: "🏠 Habitation : À Vendre",
    rent: "🏠 Habitation : À Louer",
    hotels: "🏨 Hôtels & Nuitées",
    appointment: "Prendre RDV",
  },
  en: {
    home: "Home",
    connect: "Connect",
    immo: "Real Estate",
    mode: "Fashion",
    saveurs: "Flavors",
    login: "Login",
    title: "Find your dream home",
    subtitle: "Discover our exclusive selection: residential homes (villas, apartments) and prestigious hotels.",
    tag: "Premium Real Estate & Hospitality",
    all: "All properties",
    sale: "🏠 Homes: For Sale",
    rent: "🏠 Homes: For Rent",
    hotels: "🏨 Hotels & Stays",
    appointment: "Book Appointment",
  },
  zh: {
    home: "首页",
    connect: "科技互联",
    immo: "房产酒店",
    mode: "时尚服饰",
    saveurs: "美食餐饮",
    login: "登录",
    title: "寻找您的理想居所",
    subtitle: "探索我们的独家房源精选：高端住宅（别墅、公寓）与精品星级酒店。",
    tag: "高端房产与酒店预订",
    all: "全部房源",
    sale: "🏠 住宅：出售",
    rent: "🏠 住宅：出租",
    hotels: "🏨 酒店与住宿",
    appointment: "预约看房",
  }
};

const IMMO_HERO_SLIDES = [
  "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&q=80&w=2000",
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&q=80&w=2000",
  "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&q=80&w=2000",
];

function ImmoContent() {
  const { lang, setLang } = useLanguage();
  const t = DICT[lang] || DICT.fr;
  const { user, loading, signOut } = useAuth();
  const { openChatForProduct } = useChat();
  const { formatPrice } = useCurrency();
  const [activeSlide, setActiveSlide] = useState(0);
  const [products, setProducts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<"all" | "sale" | "rent" | "hotel">("all");

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % IMMO_HERO_SLIDES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, []);
  
  // Recherche avancée et filtres multicritères
  const [searchQuery, setSearchQuery] = useState("");
  const searchParams = useSearchParams();

  useEffect(() => {
    const s = searchParams.get("search");
    const c = searchParams.get("category");
    if (s) setSearchQuery(s);
    if (c && ["all", "sale", "rent", "hotel"].includes(c)) {
      setSelectedCategory(c as any);
    }
  }, [searchParams]);
  const [minPrice, setMinPrice] = useState<number | "">("");
  const [maxPrice, setMaxPrice] = useState<number | "">("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [bedFilter, setBedFilter] = useState("all");
  const [filterGenerator, setFilterGenerator] = useState(false);
  const [filterAc, setFilterAc] = useState(false);
  const [filterPool, setFilterPool] = useState(false);

  // Modales
  const [contactProperty, setContactProperty] = useState<any | null>(null);
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [selectedDetailProperty, setSelectedDetailProperty] = useState<any | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const fetchProperties = async () => {
      try {
        // 1. Priorité à l'API cachée CDN + Redis
        try {
          const apiRes = await fetch("/api/catalog/public?scope=immo");
          if (apiRes.ok) {
            const payload = await apiRes.json();
            if (!cancelled && payload?.success && Array.isArray(payload.properties)) {
              setProducts(payload.properties);
              return;
            }
          }
        } catch {}

        // 2. Fallback Firestore direct
        const q = query(
          collection(db, "properties"),
          where("status", "==", "Disponible"),
          limit(40)
        );
        const querySnapshot = await getDocs(q);
        if (cancelled) return;
        const productsList = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        setProducts(productsList);
      } catch (error) {
        console.error("Error fetching properties:", error);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    fetchProperties();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredProducts = products.filter(property => {
    const trans = (property.typeTransaction || "").toLowerCase().trim();
    const type = (property.type || "").toLowerCase().trim();
    const isHotel = property.immoBranch === "hotel" || type === "hotel" || trans.includes("hotel") || trans.includes("nuit") || trans.includes("réservation") || trans.includes("reservation") || trans.includes("journali") || !!property.hotelDetails;

    // 1. Category Tab Filter
    if (selectedCategory === "hotel" && !isHotel) return false;
    if (selectedCategory === "sale" && (isHotel || (!trans.includes("vent") && !trans.includes("vendre") && trans !== "sale"))) return false;
    if (selectedCategory === "rent" && (isHotel || (!trans.includes("locat") && !trans.includes("lou") && !trans.includes("coloc") && trans !== "rent" && (!trans && property.immoBranch !== "habitation")))) return false;

    // 2. Text Search Query (Location, Title, Description)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const titleMatch = (property.title?.[lang] || property.title?.fr || property.title || "").toLowerCase().includes(q);
      const locMatch = (property.location || "").toLowerCase().includes(q);
      const descMatch = (property.description || "").toLowerCase().includes(q);
      if (!titleMatch && !locMatch && !descMatch) return false;
    }

    // 3. Price Filter
    const price = Number(property.price || 0);
    if (minPrice !== "" && price < Number(minPrice)) return false;
    if (maxPrice !== "" && price > Number(maxPrice)) return false;

    // 4. Property Type Filter
    if (typeFilter !== "all") {
      if (typeFilter === "hotel" && !isHotel) return false;
      if (typeFilter !== "hotel" && type !== typeFilter) return false;
    }

    // 5. Bedrooms Filter
    if (bedFilter !== "all") {
      const beds = Number(property.immoDetails?.beds || 0);
      const targetBeds = parseInt(bedFilter);
      if (beds < targetBeds) return false;
    }

    // 6. Amenities Filter
    if (filterGenerator && !property.hotelDetails?.amenities?.includes("generator") && !property.amenities?.includes("generator")) {
      return false;
    }
    if (filterAc && !property.hotelDetails?.amenities?.includes("ac") && !property.amenities?.includes("ac")) {
      return false;
    }
    if (filterPool && !property.hotelDetails?.amenities?.includes("pool") && !property.amenities?.includes("pool")) {
      return false;
    }

    return true;
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F1D27] relative selection:bg-[#C7D300]/30 selection:text-[#0F1D27] overflow-x-hidden">
      {/* Ambient Chromatic Mesh Glow for Immo */}
      <div 
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[min(800px,100vw)] h-[450px] rounded-full blur-[140px] pointer-events-none -z-0 opacity-30"
        style={{
          background: "radial-gradient(circle, rgba(76, 110, 245, 0.45) 0%, transparent 70%)"
        }}
      />

      <RayonNavbar 
        category="immo"
        lang={lang}
        setLang={setLang}
        t={t}
      />

      {/* Full-Width Immo Hero Banner with Slideshow */}
      <section className="relative w-full overflow-hidden bg-[#0F1D27] pt-7 sm:pt-10 pb-16 sm:pb-22">
        {IMMO_HERO_SLIDES.map((src, idx) => (
          <img
            key={src}
            src={src}
            alt={`Rayons Immo ${idx + 1}`}
            className={`absolute inset-0 w-full h-full object-cover transition-all duration-1000 ease-out ${
              idx === activeSlide ? "opacity-100 scale-105" : "opacity-0 scale-100"
            }`}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0F1D27]/78 via-[#4C6EF5]/45 to-transparent"></div>
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="inline-block px-2.5 py-0.5 bg-white/20 text-white text-[11px] font-bold tracking-wider rounded-full mb-2 border border-white/30 uppercase w-max">
              {t.tag}
            </span>
            <motion.h1 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="text-xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight leading-tight mb-2"
            >
              {t.title}
            </motion.h1>
            <motion.p 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 }}
              className="text-xs sm:text-sm md:text-base text-white/90 max-w-lg hidden sm:block"
            >
              {t.subtitle}
            </motion.p>
            <div className="mt-3 inline-flex items-center gap-1.5 bg-[#0F1D27]/55 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/20">
              {IMMO_HERO_SLIDES.map((src, idx) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  aria-label={`Image ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === activeSlide ? "w-5 bg-[#C7D300]" : "w-1.5 bg-white/50 hover:bg-white/80"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content with Floating Overlapping Search & Filter Card */}
      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pb-24 sm:pb-12">
        <div className="-mt-10 sm:-mt-14 relative z-20 bg-white border border-gray-200/80 rounded-2xl sm:rounded-3xl p-4 sm:p-5 mb-6 shadow-xl shadow-[#0F1D27]/10 space-y-3.5">
          {/* Category Tabs */}
          <div className="flex space-x-2 sm:space-x-2.5 overflow-x-auto pb-2 border-b border-gray-100 scrollbar-none">
            <button 
              onClick={() => setSelectedCategory("all")}
              className={`px-4 py-1.5 font-bold rounded-xl text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer ${
                selectedCategory === "all" ? "bg-[#0F1D27] text-[#C7D300] shadow-sm" : "bg-gray-100 text-gray-600 hover:bg-gray-200/70"
              }`}
            >
              {t.all}
            </button>
            <button 
              onClick={() => setSelectedCategory("hotel")}
              className={`px-4 py-1.5 font-bold rounded-xl text-xs sm:text-sm transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                selectedCategory === "hotel" 
                  ? "bg-[#4C6EF5] text-white shadow-sm" 
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200/70"
              }`}
            >
              <Hotel size={14} className={selectedCategory === "hotel" ? "text-white" : "text-amber-500"} />
              <span>{t.hotels}</span>
            </button>
            <button 
              onClick={() => setSelectedCategory("sale")}
              className={`px-4 py-1.5 font-bold rounded-xl text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer ${
                selectedCategory === "sale" ? "bg-[#4C6EF5] text-white shadow-sm" : "bg-gray-100 text-gray-600 hover:bg-gray-200/70"
              }`}
            >
              {t.sale}
            </button>
            <button 
              onClick={() => setSelectedCategory("rent")}
              className={`px-4 py-1.5 font-bold rounded-xl text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer ${
                selectedCategory === "rent" ? "bg-[#4C6EF5] text-white shadow-sm" : "bg-gray-100 text-gray-600 hover:bg-gray-200/70"
              }`}
            >
              {t.rent}
            </button>
          </div>

          {/* Multi-Criteria Advanced Search Toolbar */}
          <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Search Input */}
            <div className="md:col-span-5 relative">
              <input
                type="text"
                placeholder="Rechercher par commune, quartier, mot-clé (ex: Gombe, Piscine, Villa)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-4 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-600"
              />
            </div>

            {/* Type Filter */}
            <div className="md:col-span-3">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-green-600"
              >
                <option value="all">Tous les types de biens</option>
                <option value="appartement">Appartement</option>
                <option value="villa">Villa / Maison</option>
                <option value="studio">Studio</option>
                <option value="bureau">Bureau / Local commercial</option>
                <option value="terrain">Terrain</option>
                <option value="hotel">Chambre / Suite d'Hôtel</option>
              </select>
            </div>

            {/* Price Range */}
            <div className="md:col-span-2">
              <input
                type="number"
                placeholder="Prix Min ($)"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value === "" ? "" : Number(e.target.value))}
                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-600"
              />
            </div>
            <div className="md:col-span-2">
              <input
                type="number"
                placeholder="Prix Max ($)"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value === "" ? "" : Number(e.target.value))}
                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-600"
              />
            </div>
          </div>

          {/* Secondary Quick Filters: Bedrooms & Amenities */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-gray-500 uppercase">Chambres :</span>
              {["all", "1", "2", "3", "4"].map((b) => (
                <button
                  key={b}
                  onClick={() => setBedFilter(b)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                    bedFilter === b
                      ? "bg-gray-900 text-white shadow-xs"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {b === "all" ? "Toutes" : `${b}+`}
                </button>
              ))}
            </div>

            {/* Amenities toggles */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-gray-500 uppercase">Commodités :</span>
              <button
                onClick={() => setFilterGenerator(!filterGenerator)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${
                  filterGenerator ? "bg-amber-500 text-black shadow-xs font-bold" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                ⚡ <span>Groupe 24/7</span>
              </button>
              <button
                onClick={() => setFilterAc(!filterAc)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${
                  filterAc ? "bg-sky-500 text-white shadow-xs font-bold" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                ❄️ <span>Clim</span>
              </button>
              <button
                onClick={() => setFilterPool(!filterPool)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${
                  filterPool ? "bg-teal-500 text-white shadow-xs font-bold" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                🏊 <span>Piscine</span>
              </button>

              {(searchQuery || minPrice !== "" || maxPrice !== "" || typeFilter !== "all" || bedFilter !== "all" || filterGenerator || filterAc || filterPool) && (
                <button
                  onClick={() => {
                    setSearchQuery("");
                    setMinPrice("");
                    setMaxPrice("");
                    setTypeFilter("all");
                    setBedFilter("all");
                    setFilterGenerator(false);
                    setFilterAc(false);
                    setFilterPool(false);
                  }}
                  className="text-xs text-red-600 hover:underline font-medium ml-2"
                >
                  Réinitialiser les filtres
                </button>
              )}
            </div>
          </div>
          </div>
        </div>

        {/* Results Counter */}
        <div className="mb-6 flex items-center justify-between text-sm text-gray-500">
          <span>{filteredProducts.length} bien(s) correspondant à vos critères</span>
        </div>

        {/* Properties Grid - Dense Compact Alibaba/Booking style */}
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
          {isLoading ? (
            Array.from({ length: 10 }).map((_, i) => (
              <ProductSkeleton key={i} />
            ))
          ) : filteredProducts.length === 0 ? (
            <div className="col-span-full py-16 text-center text-gray-500 bg-white rounded-2xl border border-gray-100">
              <Hotel size={48} className="mx-auto text-gray-300 mb-3" />
              <p className="font-semibold">Aucun bien disponible dans cette catégorie pour le moment.</p>
              <button onClick={() => setSelectedCategory("all")} className="mt-3 text-sm text-[#4C6EF5] font-semibold hover:underline">
                Voir tous les biens
              </button>
            </div>
          ) : (
            filteredProducts.map((property, idx) => {
              const trans = (property.typeTransaction || "").toLowerCase().trim();
              const isHotel = property.immoBranch === "hotel" || property.type === "hotel" || trans.includes("hotel") || trans.includes("nuit") || trans.includes("réservation") || trans.includes("reservation") || trans.includes("journali") || !!property.hotelDetails;
              const isSale = !isHotel && (trans.includes("vent") || trans.includes("vendre") || trans === "sale");

              return (
                <motion.div
                  key={property.id}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ y: -7, scale: 1.02 }}
                  transition={{
                    delay: Math.min(idx * 0.04, 0.35),
                    duration: 0.35,
                    y: { type: "spring", stiffness: 360, damping: 24 },
                    scale: { type: "spring", stiffness: 360, damping: 24 },
                  }}
                  className="bg-white rounded-xl sm:rounded-2xl border border-gray-200/75 shadow-2xs hover:shadow-[0_18px_36px_-10px_rgba(76,110,245,0.22)] hover:border-[#4C6EF5]/55 transition-[box-shadow,border-color] duration-300 group flex flex-col overflow-hidden will-change-transform"
                >
                  {/* Image with click to open detail - Compact height */}
                  <div 
                    onClick={() => {
                      setSelectedDetailProperty(property);
                      setIsDetailModalOpen(true);
                    }}
                    className="relative h-32 sm:h-36 max-h-36 w-full overflow-hidden cursor-pointer bg-gray-100 shrink-0"
                    style={{ height: "132px", maxHeight: "144px" }}
                  >
                    <img 
                      src={property.image} 
                      alt={property.title?.[lang] || property.title?.fr || property.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    
                    {/* Badge top left (+ Badge NEW pendant 15 jours) */}
                    <div className="absolute top-2 left-2 flex items-center gap-1 flex-wrap max-w-[72%]">
                      {isHotel ? (
                        <span className="px-2 py-0.5 text-[9px] sm:text-[10px] font-bold tracking-wider rounded-md uppercase bg-black/85 text-white border border-white/20 backdrop-blur-md shadow-xs flex items-center gap-1">
                          <Hotel size={10} className="text-amber-400" />
                          {property.hotelDetails?.stars && !isNaN(parseInt(property.hotelDetails.stars)) ? (
                            <>
                              <span className="text-amber-400 font-bold">{property.hotelDetails.stars}★</span>
                              <span className="text-gray-100 font-semibold hidden sm:inline">HÔTEL</span>
                            </>
                          ) : (
                            <span>HÔTEL</span>
                          )}
                        </span>
                      ) : (
                        <span className={`px-2 py-0.5 text-[9px] sm:text-[10px] font-bold tracking-wider rounded-md border uppercase backdrop-blur-md shadow-xs ${
                          isSale 
                            ? "bg-white/95 text-emerald-800 border-emerald-200/80" 
                            : "bg-white/95 text-[#4C6EF5] border-[#4C6EF5]/30"
                        }`}>
                          {isSale ? "À Vendre" : "À Louer"}
                        </span>
                      )}
                      {isNewProperty(property.createdAt, 15) && (
                        <span className="px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black tracking-wider rounded-md uppercase bg-[#C7D300] text-[#0F1D27] shadow-sm flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0F1D27] animate-pulse" />
                          NEW
                        </span>
                      )}
                    </div>

                    {/* Rating badge top right */}
                    <div className="absolute top-2 right-2">
                      <span className="px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold rounded-md bg-black/75 text-amber-400 border border-white/20 backdrop-blur-md shadow-xs flex items-center gap-0.5">
                        <Star size={10} className="fill-amber-400 text-amber-400" />
                        <span>{property.averageRating ? property.averageRating.toFixed(1) : "5.0"}</span>
                      </span>
                    </div>

                    {/* Price overlay bottom */}
                    <div className="absolute bottom-0 inset-x-0 p-2 sm:p-2.5 bg-gradient-to-t from-black/85 via-black/40 to-transparent">
                      <div className="text-sm sm:text-base font-extrabold text-white drop-shadow-xs flex items-baseline gap-1">
                        {formatPrice(property.price)}
                        {isHotel ? (
                          <span className="text-[10px] sm:text-xs font-normal text-gray-200">/ nuit</span>
                        ) : !isSale ? (
                          <span className="text-[10px] sm:text-xs font-normal text-gray-200">/ mois</span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* Info Body */}
                  <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 
                        onClick={() => {
                          setSelectedDetailProperty(property);
                          setIsDetailModalOpen(true);
                        }}
                        className="text-xs sm:text-sm font-bold text-gray-900 leading-snug cursor-pointer hover:text-[#4C6EF5] transition-colors line-clamp-1 mb-1"
                        title={property.title?.[lang] || property.title?.fr || property.title}
                      >
                        {property.title?.[lang] || property.title?.fr || property.title}
                      </h3>
                      
                      <div className="flex items-center text-gray-500 text-[11px] mb-2">
                        <MapPin size={12} className="mr-0.5 text-[#4C6EF5] shrink-0" />
                        <span className="truncate">{property.location}</span>
                      </div>

                      {/* Features / Prestations */}
                      {isHotel ? (
                        <div className="flex items-center gap-1 text-[10px] text-gray-600 py-1 border-t border-b border-gray-100 mb-2.5 flex-wrap">
                          {property.hotelDetails?.amenities?.includes("generator") && (
                            <span className="px-1.5 py-0.5 bg-amber-50 text-amber-800 rounded font-medium text-[9px] sm:text-[10px]">
                              ⚡ 24/7
                            </span>
                          )}
                          {property.hotelDetails?.amenities?.includes("wifi") && (
                            <span className="px-1.5 py-0.5 bg-blue-50 text-blue-800 rounded font-medium text-[9px] sm:text-[10px]">
                              📶 Wifi
                            </span>
                          )}
                          {property.hotelDetails?.amenities?.includes("ac") && (
                            <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-800 rounded font-medium text-[9px] sm:text-[10px]">
                              ❄️ Clim
                            </span>
                          )}
                          {property.hotelDetails?.amenities?.includes("pool") && (
                            <span className="px-1.5 py-0.5 bg-cyan-50 text-cyan-800 rounded font-medium text-[9px] sm:text-[10px]">
                              🏊 Piscine
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-gray-600 py-1 border-t border-b border-gray-100 mb-2.5 font-medium">
                          {property.immoDetails?.area ? (
                            <div className="flex items-center gap-1">
                              <Maximize size={12} className="text-gray-400" />
                              <span>{property.immoDetails.area} m²</span>
                            </div>
                          ) : null}
                          {property.immoDetails?.beds > 0 ? (
                            <div className="flex items-center gap-1">
                              <BedDouble size={12} className="text-gray-400" />
                              <span>{property.immoDetails.beds} ch</span>
                            </div>
                          ) : null}
                          {property.immoDetails?.baths > 0 ? (
                            <div className="flex items-center gap-1">
                              <Bath size={12} className="text-gray-400" />
                              <span>{property.immoDetails.baths} sdb</span>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                    
                    {/* Actions */}
                    <div className="mt-auto flex items-center gap-1.5 pt-1">
                      <button 
                        onClick={() => {
                          setContactProperty(property);
                          setIsContactModalOpen(true);
                        }}
                        className={`flex-1 py-1.5 sm:py-2 px-2 text-white text-[11px] sm:text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1 shadow-2xs ${
                          isHotel 
                            ? "bg-gradient-to-r from-gray-900 via-neutral-900 to-black hover:bg-black border border-amber-500/20" 
                            : "bg-gray-900 hover:bg-gray-800"
                        }`}
                      >
                        <CalendarCheck size={13} className={isHotel ? "text-amber-400" : "text-white"} />
                        <span className="truncate">{isHotel ? "Réserver" : "Prendre RDV"}</span>
                      </button>

                      <button 
                        onClick={() => {
                          openChatForProduct({
                            id: property.id,
                            supplierId: property.supplierId || "admin",
                            name: property.title?.[lang] || property.title?.fr || property.title || "Bien Immobilier",
                            type: isHotel ? "hotel" : "property",
                            image: property.images?.[0] || property.imageUrl || "",
                            price: property.price
                          });
                        }}
                        title={isHotel ? "Contacter l'hôtel" : "Discuter directement"}
                        className="group/chat p-1.5 sm:p-2 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 hover:border-emerald-600 rounded-lg transition-all duration-200 hover:scale-110 hover:-translate-y-0.5 hover:shadow-md hover:shadow-emerald-500/30 active:scale-95 shrink-0 cursor-pointer"
                      >
                        <MessageSquare size={13} className="group-hover/chat:scale-110 group-hover/chat:-rotate-6 transition-transform duration-200" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })
          )}
        </div>

      </main>

      {/* Property Detail Modal */}
      <PropertyDetailModal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        property={selectedDetailProperty}
        lang={lang}
        onBook={(prop) => {
          setContactProperty(prop);
          setIsContactModalOpen(true);
        }}
        onChat={(prop) => {
          const trans = (prop.typeTransaction || "").toLowerCase();
          const isHotel = prop.immoBranch === "hotel" || prop.type === "hotel" || trans.includes("hotel") || trans.includes("nuit");
          openChatForProduct({
            id: prop.id,
            supplierId: prop.supplierId || "admin",
            name: prop.title?.[lang] || prop.title?.fr || prop.title || "Bien Immobilier",
            type: isHotel ? "hotel" : "property",
            image: prop.images?.[0] || prop.imageUrl || "",
            price: prop.price
          });
        }}
      />

      {/* Contact / Reservation Modal */}
      <ImmoContactModal 
        isOpen={isContactModalOpen} 
        onClose={() => setIsContactModalOpen(false)} 
        property={contactProperty} 
      />

      <AlibabaClientBottomNav />
    </div>
  );
}

export default function ImmoPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-gray-500 font-medium">Chargement Rayons Immo...</div>}>
      <ImmoContent />
    </Suspense>
  );
}
