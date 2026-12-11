import { useState, useEffect } from "react";
import Link from "next/link";
import { ShieldCheck, Star, ShoppingBag, ShoppingCart, MessageCircle, Images, Palette } from "lucide-react";
import { motion } from "framer-motion";
import { evaluateProductVerification } from "@/lib/productVerification";
import { useCart } from "@/context/CartContext";
import { useCurrency } from "@/context/CurrencyContext";
import { LanguageCode } from "@/context/LanguageContext";
import { getDisplayProductCode } from "@/lib/productCode";

interface ProductCardProps {
  product: any;
  lang: LanguageCode;
  t: any;
  category: "mode" | "connect" | "saveurs";
  index: number;
  handleChat: (product: any) => void;
  onBuy?: (product: any) => void;
}

export function ProductCard({ product, lang, t, category, index, handleChat, onBuy }: ProductCardProps) {
  const { addToCart } = useCart();
  const { formatPrice } = useCurrency();

  const slideImages = Array.from(
    new Set(
      [
        product.image,
        product.imageUrl,
        ...(Array.isArray(product.images) ? product.images : []),
        ...(Array.isArray(product.gallery) ? product.gallery.map((g: any) => g?.url) : []),
      ].filter((u): u is string => typeof u === "string" && u.trim().length > 0)
    )
  );

  const slideColors = slideImages.map((url) => {
    const match = Array.isArray(product.gallery)
      ? product.gallery.find((g: any) => g?.url === url && typeof g?.color === "string" && g.color.trim())
      : null;
    return match?.color?.trim() || "";
  });

  const fallbackSvg = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='300' viewBox='0 0 400 300' fill='%23F1F5F9'%3E%3Crect width='400' height='300' fill='%23F1F5F9'/%3E%3Ctext x='50%25' y='52%25' dominant-baseline='middle' text-anchor='middle' fill='%2394A3B8' font-family='sans-serif' font-size='14' font-weight='700'%3ERayons%3C/text%3E%3C/svg%3E";
  const [activeSlide, setActiveSlide] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setActiveSlide(0);
  }, [product.id]);

  useEffect(() => {
    if (slideImages.length <= 1 || isHovered) return;
    let intervalId: ReturnType<typeof setInterval> | null = null;
    const startDelay = setTimeout(() => {
      intervalId = setInterval(() => {
        setActiveSlide((prev) => (prev + 1) % slideImages.length);
      }, 2800);
    }, (index % 6) * 350);

    return () => {
      clearTimeout(startDelay);
      if (intervalId) clearInterval(intervalId);
    };
  }, [slideImages.length, isHovered, index]);

  const photoCount = Math.max(1, slideImages.length);
  const colorCount = Array.isArray(product.colors) ? product.colors.length : 0;
  const isMode = category === "mode";
  const isSaveurs = category === "saveurs";
  const verification = evaluateProductVerification(product);
  
  const bgClass = isMode 
    ? "bg-[#D4B08C] hover:bg-[#c49f7b] text-[#0F1D27] font-bold" 
    : isSaveurs
    ? "bg-[#FF6B35] hover:bg-[#e85d04] text-white font-bold"
    : "bg-[#00B5A5] hover:bg-[#009e90] text-white font-bold";

  const tagTextClass = isMode 
    ? "text-[#9C764D]" 
    : isSaveurs 
    ? "text-[#FF6B35]" 
    : "text-[#00B5A5]";

  const defaultTag = isMode ? "Mode" : isSaveurs ? "Saveurs" : "Connect";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="rayons-card overflow-hidden group flex flex-col h-full hover:border-[#C7D300] transition-colors duration-200"
    >
      {/* Product Image — plein cadre avec diaporama auto multi-couleurs */}
      <div
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="relative h-40 sm:h-44 w-full overflow-hidden bg-slate-100 border-b border-gray-100/80 shrink-0"
      >
        <Link href={`/product/${product.id}`} className="block relative w-full h-full">
          {slideImages.length === 0 ? (
            <img
              src={fallbackSvg}
              alt={product.title?.[lang] || product.title?.fr || "Produit"}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          ) : (
            slideImages.map((src, idx) => {
              const isActive = idx === activeSlide % slideImages.length;
              return (
                <img
                  key={`${src}-${idx}`}
                  src={brokenUrls[src] ? fallbackSvg : src}
                  alt={product.title?.[lang] || product.title?.fr || "Produit"}
                  loading={idx === 0 ? "lazy" : "eager"}
                  decoding="async"
                  onError={() => setBrokenUrls((prev) => ({ ...prev, [src]: true }))}
                  className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 ease-in-out ${
                    isActive
                      ? "opacity-100 scale-100 group-hover:scale-105"
                      : "opacity-0 scale-105 pointer-events-none"
                  }`}
                />
              );
            })
          )}
        </Link>

        {/* Rayon Category Tag */}
        <div className="absolute top-2 left-2 pointer-events-none z-10">
          <span className={`px-1.5 sm:px-2 py-0.5 bg-white/95 backdrop-blur-md ${tagTextClass} text-[8px] sm:text-[9px] font-bold tracking-wider rounded border border-gray-200/80 shadow-xs uppercase`}>
            {product.tag?.[lang] || defaultTag}
          </span>
        </div>

        {/* Quick Chat Overlay Icon */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleChat(product);
          }}
          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/95 hover:bg-[#0F1D27] text-gray-700 hover:text-[#C7D300] border border-gray-200 flex items-center justify-center transition-colors duration-200 z-10 cursor-pointer"
          title="Discuter / Négocier (Devis & Proforma)"
        >
          <MessageCircle size={13} />
        </button>

        {/* Multi-Photo / Colors Indicator Badge */}
        {(photoCount > 1 || colorCount > 0) && (
          <div className="absolute bottom-1.5 left-1.5 pointer-events-none flex items-center gap-1 z-10">
            {photoCount > 1 && (
              <span className="px-1.5 py-0.5 bg-[#0F1D27]/85 text-white text-[8px] sm:text-[9px] font-bold rounded flex items-center gap-0.5">
                <Images size={9} className="text-[#C7D300]" />
                {photoCount}
              </span>
            )}
            {(slideColors[activeSlide % slideImages.length] || colorCount > 0) && (
              <span className="px-1.5 py-0.5 bg-white/90 text-[#0F1D27] text-[8px] sm:text-[9px] font-bold rounded border border-gray-200/80 flex items-center gap-0.5 max-w-[90px] truncate">
                <Palette size={9} className="text-[#0F1D27] shrink-0" />
                {slideColors[activeSlide % slideImages.length] || `${colorCount} coul.`}
              </span>
            )}
          </div>
        )}

        {/* Dots Diaporama */}
        {slideImages.length > 1 && (
          <div className="absolute bottom-1.5 right-1.5 z-10 flex items-center gap-1 bg-black/35 backdrop-blur-xs px-1.5 py-1 rounded-full">
            {slideImages.slice(0, 6).map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Photo ${idx + 1}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setActiveSlide(idx);
                }}
                className={`rounded-full transition-all cursor-pointer ${
                  idx === activeSlide % slideImages.length
                    ? "w-3 h-1.5 bg-[#C7D300]"
                    : "w-1.5 h-1.5 bg-white/65 hover:bg-white"
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Product Info */}
      <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between">
        <div>
          {/* Brand & Product Code + Verification Badge */}
          <div className="flex items-center justify-between gap-1 mb-1">
            <div className="flex items-center gap-1 min-w-0 max-w-[65%]">
              <span className="text-gray-400 text-[9px] sm:text-[10px] font-bold tracking-wider truncate">
                {product.brand || "Marque"}
              </span>
              {getDisplayProductCode(product) && (
                <span
                  className="px-1 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[8px] font-bold shrink-0"
                  title={`N° Produit : ${getDisplayProductCode(product)}`}
                >
                  {getDisplayProductCode(product)}
                </span>
              )}
            </div>
            
            {/* Verification Badge (compact) */}
            {verification.badgeType === "admin_official" ? (
              <span className="flex items-center bg-[#0F1D27]/10 text-[#0F1D27] px-1.5 py-0.5 rounded text-[8px] sm:text-[9px] font-bold border border-[#0F1D27]/20 shrink-0" title="Certifié Rayons">
                <ShieldCheck size={10} className="mr-0.5 text-[#C7D300]" /> {lang === "zh" ? "已认证" : lang === "en" ? "Verified" : "Certifié"}
              </span>
            ) : verification.badgeType === "community_verified" ? (
              <span className="flex items-center gap-0.5 bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded text-[8px] sm:text-[9px] font-bold border border-emerald-200 shrink-0">
                <ShieldCheck size={10} className="text-emerald-600" />
                <Star size={8} className="fill-emerald-600 text-emerald-600" />
                {verification.averageRating.toFixed(1)}
              </span>
            ) : verification.ratingsCount > 0 ? (
              <span className="flex items-center text-gray-400 text-[8px] sm:text-[9px] shrink-0">
                <Star size={9} className="mr-0.5 text-amber-400 fill-amber-400" />
                {verification.averageRating.toFixed(1)}
              </span>
            ) : (
              <span className="text-[8px] sm:text-[9px] text-gray-300 shrink-0">{lang === "zh" ? "新品" : lang === "en" ? "New" : "Nouveau"}</span>
            )}
          </div>
          
          {/* Title */}
          <Link href={`/product/${product.id}`} className="block group-hover:text-primary transition-colors">
            <h3 className="text-xs font-semibold text-gray-900 leading-snug line-clamp-2 min-h-[2rem] mb-1">
              {product.title?.[lang] || product.title?.fr || product.title?.en || product.title}
            </h3>
          </Link>
          
          {/* Price */}
          <div className="text-xs sm:text-sm font-extrabold text-gray-900 mb-2">
            {formatPrice(product.price)}
          </div>
        </div>
      
        {/* Actions — Fluid Responsive Row */}
        <div className="flex items-center gap-1 sm:gap-1.5 mt-auto pt-1.5 border-t border-gray-50">
          {onBuy ? (
            <button 
              type="button"
              onClick={() => onBuy(product)}
              className="flex-1 min-w-0 py-1.5 sm:py-2 bg-[#0F1D27] hover:bg-[#1a2e3b] text-[#C7D300] text-[10px] sm:text-[11px] font-bold rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
              title="Achat direct express"
            >
              <ShoppingBag size={11} className="shrink-0" />
              <span className="truncate">{lang === "zh" ? "购买" : lang === "en" ? "Buy" : "Acheter"}</span>
            </button>
          ) : (
            <button 
              type="button"
              onClick={() => addToCart(product, 1)}
              className="flex-1 min-w-0 py-1.5 sm:py-2 bg-[#0F1D27] hover:bg-[#1a2e3b] text-[#C7D300] text-[10px] sm:text-[11px] font-bold rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
              title="Ajouter au panier"
            >
              <ShoppingCart size={11} className="shrink-0" />
              <span className="truncate">{lang === "zh" ? "加购" : lang === "en" ? "Cart" : "Panier"}</span>
            </button>
          )}

          {onBuy && (
            <button 
              type="button"
              onClick={() => addToCart(product, 1)}
              className="w-7 h-7 sm:w-8 sm:h-8 bg-gray-100 hover:bg-[#0F1D27] hover:text-[#C7D300] text-gray-700 rounded-lg transition-colors flex items-center justify-center shrink-0 cursor-pointer"
              title="Ajouter au panier"
            >
              <ShoppingCart size={12} />
            </button>
          )}

          <button 
            type="button"
            onClick={() => handleChat(product)}
            className="group/chat hidden sm:flex w-7 h-7 sm:w-8 sm:h-8 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 hover:border-emerald-600 rounded-lg transition-colors items-center justify-center shrink-0 cursor-pointer"
            title="Négocier / Devis proforma"
          >
            <MessageCircle size={12} className="text-emerald-600 group-hover/chat:text-white transition-colors" />
          </button>

          <Link 
            href={`/product/${product.id}`}
            className="hidden md:flex h-8 px-2 bg-white hover:bg-[#0F1D27] hover:text-white border border-gray-200 hover:border-[#0F1D27] text-gray-600 text-[10px] font-semibold rounded-lg transition-colors items-center justify-center shrink-0"
            title="Détails de l'article"
          >
            {t?.details || "Détails"}
          </Link>
        </div>
      </div>
    </motion.div>
  );
}
