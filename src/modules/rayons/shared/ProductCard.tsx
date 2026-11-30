import { useState, useEffect } from "react";
import Link from "next/link";
import { ShieldCheck, Star, ShoppingBag, ShoppingCart, MessageCircle, Images } from "lucide-react";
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
  const resolvedImage =
    product.image ||
    product.imageUrl ||
    (Array.isArray(product.images) && product.images.length > 0 ? product.images[0] : "") ||
    (Array.isArray(product.gallery) && product.gallery.length > 0 ? product.gallery[0]?.url : "") ||
    "";
  const [imgSrc, setImgSrc] = useState(resolvedImage);

  useEffect(() => {
    setImgSrc(resolvedImage);
  }, [resolvedImage]);

  const photoCount = Array.isArray(product.images) ? product.images.length : Array.isArray(product.gallery) ? product.gallery.length : 1;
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
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -7, scale: 1.02 }}
      transition={{
        delay: (index % 4) * 0.05,
        duration: 0.35,
        y: { type: "spring", stiffness: 360, damping: 24 },
        scale: { type: "spring", stiffness: 360, damping: 24 },
      }}
      className="rayons-card overflow-hidden group flex flex-col h-full will-change-transform hover:shadow-[0_18px_36px_-10px_rgba(15,29,39,0.22)] hover:border-[#C7D300]/75 transition-[box-shadow,border-color] duration-300"
    >
      {/* Product Image — compact, centrée et non zoomée */}
      <div
        className="relative h-24 sm:h-28 w-full max-h-28 overflow-hidden bg-slate-50/90 border-b border-gray-100/80 flex items-center justify-center shrink-0"
        style={{ height: "104px", maxHeight: "112px" }}
      >
        <Link href={`/product/${product.id}`} className="flex items-center justify-center w-full h-full p-1.5">
          <img 
            src={imgSrc || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='300' viewBox='0 0 400 300' fill='%23F1F5F9'%3E%3Crect width='400' height='300' fill='%23F1F5F9'/%3E%3Ctext x='50%25' y='52%25' dominant-baseline='middle' text-anchor='middle' fill='%2394A3B8' font-family='sans-serif' font-size='14' font-weight='700'%3ERayons%3C/text%3E%3C/svg%3E"} 
            alt={product.title?.[lang] || product.title?.fr || "Produit"}
            loading="lazy"
            decoding="async"
            onError={() => {
              setImgSrc("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='300' viewBox='0 0 400 300' fill='%23F1F5F9'%3E%3Crect width='400' height='300' fill='%23F1F5F9'/%3E%3Ctext x='50%25' y='52%25' dominant-baseline='middle' text-anchor='middle' fill='%2394A3B8' font-family='sans-serif' font-size='14' font-weight='700'%3ERayons%3C/text%3E%3C/svg%3E");
            }}
            className="max-w-full max-h-full w-auto h-full object-contain group-hover:scale-105 transition-transform duration-300"
          />
        </Link>

        {/* Rayon Category Tag */}
        <div className="absolute top-2 left-2 pointer-events-none">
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
          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/95 hover:bg-[#0F1D27] text-gray-700 hover:text-[#C7D300] shadow-sm hover:shadow-md hover:shadow-[#C7D300]/30 hover:scale-115 hover:-translate-y-0.5 hover:rotate-6 flex items-center justify-center transition-all duration-200 active:scale-90 z-10 cursor-pointer"
          title="Discuter / Négocier (Devis & Proforma)"
        >
          <MessageCircle size={13} />
        </button>

        {/* Multi-Photo / Colors Indicator Badge */}
        {(photoCount > 1 || colorCount > 0) && (
          <div className="absolute bottom-1.5 left-1.5 pointer-events-none flex items-center gap-1">
            {photoCount > 1 && (
              <span className="px-1.5 py-0.5 bg-[#0F1D27]/85 backdrop-blur-md text-white text-[8px] sm:text-[9px] font-bold rounded flex items-center gap-0.5 shadow-xs">
                <Images size={9} className="text-[#C7D300]" />
                {photoCount}
              </span>
            )}
            {colorCount > 0 && (
              <span className="px-1.5 py-0.5 bg-white/90 backdrop-blur-md text-[#0F1D27] text-[8px] sm:text-[9px] font-bold rounded border border-gray-200/80 shadow-xs">
                🎨 {colorCount} coul.
              </span>
            )}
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
              <span className="flex items-center bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded text-[8px] sm:text-[9px] font-bold border border-emerald-200 shrink-0">
                <ShieldCheck size={10} className="mr-0.5 text-emerald-600" /> ★{verification.averageRating.toFixed(1)}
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
              className="flex-1 min-w-0 py-1.5 sm:py-2 bg-[#0F1D27] hover:bg-[#1a2e3b] text-[#C7D300] text-[10px] sm:text-[11px] font-bold rounded-lg transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-[#0F1D27]/25 flex items-center justify-center gap-1 active:scale-95 cursor-pointer shadow-2xs"
              title="Achat direct express"
            >
              <ShoppingBag size={11} className="shrink-0" />
              <span className="truncate">{lang === "zh" ? "购买" : lang === "en" ? "Buy" : "Acheter"}</span>
            </button>
          ) : (
            <button 
              type="button"
              onClick={() => addToCart(product, 1)}
              className="flex-1 min-w-0 py-1.5 sm:py-2 bg-[#0F1D27] hover:bg-[#1a2e3b] text-[#C7D300] text-[10px] sm:text-[11px] font-bold rounded-lg transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-[#0F1D27]/25 flex items-center justify-center gap-1 active:scale-95 cursor-pointer shadow-2xs"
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
              className="w-7 h-7 sm:w-8 sm:h-8 bg-gray-100 hover:bg-[#0F1D27] hover:text-[#C7D300] text-gray-700 rounded-lg transition-all duration-200 hover:scale-110 hover:-translate-y-0.5 hover:shadow-md flex items-center justify-center shrink-0 active:scale-95 cursor-pointer"
              title="Ajouter au panier"
            >
              <ShoppingCart size={12} />
            </button>
          )}

          <button 
            type="button"
            onClick={() => handleChat(product)}
            className="group/chat hidden sm:flex w-7 h-7 sm:w-8 sm:h-8 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 hover:border-emerald-600 rounded-lg transition-all duration-200 hover:scale-110 hover:-translate-y-0.5 hover:shadow-md hover:shadow-emerald-500/30 items-center justify-center shrink-0 active:scale-95 cursor-pointer"
            title="Négocier / Devis proforma"
          >
            <MessageCircle size={12} className="text-emerald-600 group-hover/chat:text-white group-hover/chat:scale-110 group-hover/chat:-rotate-6 transition-transform duration-200" />
          </button>

          <Link 
            href={`/product/${product.id}`}
            className="hidden md:flex h-8 px-2 bg-white hover:bg-[#0F1D27] hover:text-white border border-gray-200 hover:border-[#0F1D27] text-gray-600 text-[10px] font-semibold rounded-lg transition-all duration-200 hover:-translate-y-0.5 items-center justify-center shrink-0"
            title="Détails de l'article"
          >
            {t?.details || "Détails"}
          </Link>
        </div>
      </div>
    </motion.div>
  );
}
