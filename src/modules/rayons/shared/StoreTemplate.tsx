"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { collection, getDocs, query, limit } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { ProductSkeleton } from "@/modules/shared/components/ui/Skeleton";
import { useChat } from "@/context/ChatContext";
import { useLanguage } from "@/context/LanguageContext";
import { RayonNavbar } from "./RayonNavbar";
import { ProductCard } from "./ProductCard";
import { Search, X, PackageSearch } from "lucide-react";
import { DirectBuyModal } from "@/modules/client/components/DirectBuyModal";
import AlibabaClientBottomNav from "@/modules/client/components/AlibabaClientBottomNav";

interface StoreTemplateProps {
  category: "mode" | "connect" | "saveurs";
  heroImage: string;
  heroImages?: string[];
  dict: any;
}

function StoreTemplateContent({ category, heroImage, heroImages, dict }: StoreTemplateProps) {
  const { lang, setLang } = useLanguage();
  const t = dict[lang] || dict.fr;
  const { openChatForProduct } = useChat();
  const searchParams = useSearchParams();

  const slides = heroImages && heroImages.length > 0 ? heroImages : [heroImage];
  const [activeSlide, setActiveSlide] = useState(0);
  const [products, setProducts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBuyProduct, setSelectedBuyProduct] = useState<any | null>(null);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [slides.length]);

  // Sync with search parameter in URL
  useEffect(() => {
    const q = searchParams.get("search");
    if (q) {
      setSearchQuery(q);
    }
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    const fetchProducts = async () => {
      try {
        // 1. Priorité à l'API cachée CDN + Redis
        try {
          const apiRes = await fetch(`/api/catalog/public?scope=${encodeURIComponent(category)}`);
          if (apiRes.ok) {
            const payload = await apiRes.json();
            if (!cancelled && payload?.success && Array.isArray(payload.products)) {
              setProducts(payload.products);
              return;
            }
          }
        } catch {}

        // 2. Fallback Firestore direct
        const productsQuery = query(collection(db, "products"), limit(45));
        const snapshot = await getDocs(productsQuery);
        if (cancelled) return;
        const allProducts = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));

        const isTargetRayon = (p: any) => {
          if (p.status === "REJECTED") return false;

          const cat = (p.category || "").toString().toLowerCase().trim();
          const ray = (p.rayon || "").toString().toLowerCase().trim();

          if (category === "mode") {
            return (
              cat === "mode" ||
              ray === "mode" ||
              cat.includes("mode") ||
              cat.includes("vetement") ||
              cat.includes("vêtement") ||
              cat.includes("habit") ||
              cat.includes("chaussure") ||
              cat.includes("accessoire") ||
              cat.includes("pantalon") ||
              cat.includes("robe") ||
              cat.includes("chemise") ||
              cat.includes("costume")
            );
          } else if (category === "connect") {
            return (
              cat === "connect" ||
              ray === "connect" ||
              cat.includes("connect") ||
              cat.includes("electr") ||
              cat.includes("électr") ||
              cat.includes("tech") ||
              cat.includes("telecom") ||
              cat.includes("télécom") ||
              cat.includes("starlink") ||
              cat.includes("wifi") ||
              cat.includes("informatique") ||
              cat.includes("ordi") ||
              cat.includes("phone")
            );
          } else if (category === "saveurs") {
            return (
              cat === "saveurs" ||
              ray === "saveurs" ||
              cat.includes("saveur") ||
              cat.includes("resto") ||
              cat.includes("restaurant") ||
              cat.includes("plat") ||
              cat.includes("cuisine") ||
              cat.includes("ustensile") ||
              cat.includes("repas") ||
              cat.includes("food") ||
              cat.includes("boisson") ||
              cat.includes("traiteur")
            );
          }
          return cat === category || ray === category;
        };

        const matchedProducts = allProducts.filter(isTargetRayon);

        setProducts(matchedProducts);
      } catch (error) {
        console.error("Error fetching products:", error);
        if (!cancelled) setProducts([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchProducts();
    return () => {
      cancelled = true;
    };
  }, [category]);

  const handleChat = (product: any) => {
    openChatForProduct({
      id: product.id,
      supplierId: product.supplierId || "admin",
      name: product.title?.[lang] || product.title?.fr || product.title || "Produit",
      price: product.price,
      image: product.imageUrl || product.images?.[0] || ""
    });
  };

  const isMode = category === "mode";
  const isSaveurs = category === "saveurs";
  const bgGradient = isMode 
    ? "from-[#D4B08C]/90 via-[#0F1D27]/80" 
    : isSaveurs
    ? "from-[#FF6B35]/90 via-[#0F1D27]/80"
    : "from-[#00B5A5]/90 via-[#0F1D27]/80";
  const heroTextColor = isMode ? "text-[#D4B08C]" : isSaveurs ? "text-[#FF6B35]" : "text-[#00B5A5]";

  // Filter products by search query
  const displayedProducts = products.filter(p => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const title = (p.title?.[lang] || p.title?.fr || p.title || "").toLowerCase();
    const desc = (p.description?.[lang] || p.description?.fr || p.description || "").toLowerCase();
    const brand = (p.brand || "").toLowerCase();
    const tag = (p.tag?.[lang] || p.tag?.fr || p.tag || "").toLowerCase();
    return title.includes(q) || desc.includes(q) || brand.includes(q) || tag.includes(q);
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F1D27] relative selection:bg-[#C7D300]/30 selection:text-[#0F1D27] overflow-x-hidden">
      {/* Ambient Chromatic Mesh Glow customized per Rayon */}
      <div 
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[min(800px,100vw)] h-[450px] rounded-full blur-[140px] pointer-events-none -z-0 opacity-30"
        style={{
          background: isMode
            ? "radial-gradient(circle, rgba(212, 176, 140, 0.5) 0%, transparent 70%)"
            : isSaveurs
            ? "radial-gradient(circle, rgba(255, 107, 53, 0.4) 0%, transparent 70%)"
            : "radial-gradient(circle, rgba(0, 181, 165, 0.4) 0%, transparent 70%)"
        }}
      />

      <RayonNavbar 
        category={category}
        lang={lang}
        setLang={setLang}
        t={t}
      />

      {/* Full-Width Hero Banner with Slideshow */}
      <section className="relative w-full overflow-hidden bg-[#0F1D27] pt-7 sm:pt-10 pb-16 sm:pb-20">
        {slides.map((src, idx) => (
          <img
            key={src}
            src={src}
            alt={`${t[category] || category} ${idx + 1}`}
            className={`absolute inset-0 w-full h-full object-cover transition-all duration-1000 ease-out ${
              idx === activeSlide ? "opacity-100 scale-105" : "opacity-0 scale-100"
            }`}
          />
        ))}
        <div className={`absolute inset-0 bg-gradient-to-r ${bgGradient} to-transparent`}></div>
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col justify-center">
          <div className="max-w-2xl">
            <span className="inline-block px-2.5 py-0.5 sm:px-3 sm:py-1 bg-white/20 text-white text-[10px] sm:text-xs font-bold tracking-wider rounded-full mb-2 sm:mb-3 border border-white/30 uppercase w-max backdrop-blur-xs">
              {t[category] || category}
            </span>
            <motion.h1 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="text-xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight leading-tight mb-1.5 sm:mb-2"
            >
              {t.title}
            </motion.h1>
            {t.subtitle && (
              <motion.p 
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.15 }}
                className={`text-xs sm:text-sm md:text-base ${heroTextColor} max-w-lg hidden sm:block`}
              >
                {t.subtitle}
              </motion.p>
            )}
            {slides.length > 1 && (
              <div className="mt-3 inline-flex items-center gap-1.5 bg-[#0F1D27]/55 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/20">
                {slides.map((src, idx) => (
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
            )}
          </div>
        </div>
      </section>

      {/* Main Content with Floating Overlapping Search Card */}
      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pb-24 sm:pb-12">
        {/* Search & Filter Card overlapping Hero */}
        <div className="-mt-9 sm:-mt-11 relative z-20 bg-white p-3.5 sm:p-5 rounded-2xl border border-gray-200/80 shadow-xl shadow-[#0F1D27]/10 mb-6 sm:mb-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-4">
          <div className="relative w-full sm:max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Rechercher dans Rayons ${t[category] || category}...`}
              className="w-full pl-9 pr-9 py-2 sm:py-2.5 bg-gray-50 border border-gray-200 rounded-lg sm:rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-[#0F1D27]/15 focus:border-[#0F1D27] transition-all"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 rounded-full cursor-pointer"
                title="Effacer la recherche"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="text-[11px] sm:text-xs text-gray-500 font-medium text-right sm:text-left">
            {displayedProducts.length} article{displayedProducts.length > 1 ? "s" : ""} disponible{displayedProducts.length > 1 ? "s" : ""}
          </div>
        </div>

        {/* Products Grid */}
        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3 md:gap-4">
            <ProductSkeleton />
            <ProductSkeleton />
            <ProductSkeleton />
            <ProductSkeleton />
            <ProductSkeleton />
            <ProductSkeleton />
          </div>
        ) : displayedProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 sm:p-12 text-center my-6 sm:my-8">
            <PackageSearch size={44} className="mx-auto text-gray-300 mb-3" />
            {searchQuery.trim() ? (
              <>
                <h3 className="text-sm sm:text-base font-bold text-gray-800 mb-1">
                  {lang === "en" ? "No results found" : lang === "zh" ? "未找到相关商品" : "Aucun résultat trouvé"}
                </h3>
                <p className="text-xs text-gray-400 max-w-md mx-auto mb-4">
                  {lang === "en"
                    ? `No item in this department matches "${searchQuery}". Try another keyword or reset the filter.`
                    : lang === "zh"
                    ? `此分区中没有匹配 “${searchQuery}” 的商品。请尝试其他关键词或重置筛选。`
                    : `Aucun article dans ce rayon ne correspond à votre recherche "${searchQuery}". Essayez un autre mot-clé ou réinitialisez le filtre.`}
                </p>
                <button
                  onClick={() => setSearchQuery("")}
                  className="px-4 py-2 bg-[#0F1D27] hover:bg-[#1a2e3b] text-[#C7D300] text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
                >
                  {lang === "en" ? "Show all items" : lang === "zh" ? "显示全部商品" : "Afficher tous les articles"}
                </button>
              </>
            ) : (
              <>
                <h3 className="text-sm sm:text-base font-bold text-gray-800 mb-1">
                  {lang === "en" ? "No items available yet" : lang === "zh" ? "暂无上架商品" : "Aucun article disponible pour le moment"}
                </h3>
                <p className="text-xs text-gray-400 max-w-md mx-auto">
                  {lang === "en"
                    ? "Verified sellers are updating this department. Check back soon to discover new arrivals."
                    : lang === "zh"
                    ? "认证商家正在更新此分区的商品，请稍后再来查看新品。"
                    : "Les fournisseurs vérifiés mettent à jour ce rayon. Revenez bientôt pour découvrir les nouveaux articles."}
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3 md:gap-4">
            {displayedProducts.map((product, idx) => (
              <ProductCard 
                key={product.id}
                product={product}
                index={idx}
                category={category}
                lang={lang}
                t={t}
                handleChat={handleChat}
                onBuy={(p) => setSelectedBuyProduct(p)}
              />
            ))}
          </div>
        )}
      </main>

      {/* Direct Buy Express Modal */}
      <DirectBuyModal 
        isOpen={!!selectedBuyProduct}
        onClose={() => setSelectedBuyProduct(null)}
        product={selectedBuyProduct}
      />

      <AlibabaClientBottomNav />
    </div>
  );
}

export function StoreTemplate(props: StoreTemplateProps) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-gray-500 font-medium">Chargement du rayon...</div>}>
      <StoreTemplateContent {...props} />
    </Suspense>
  );
}
