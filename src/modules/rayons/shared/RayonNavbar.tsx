"use client";

import { useState } from "react";
import Link from "next/link";
import { Home as HomeIcon, Wifi, Building2, Globe, Shirt, User, UtensilsCrossed, ShoppingBag, Menu, X, ArrowLeft } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { RayonsLogo } from "@/modules/shared/components/brand/RayonsLogo";
import NotificationBell from "@/modules/shared/components/notifications/NotificationBell";
import { CurrencySelector } from "@/modules/shared/components/CurrencySelector";
import { LanguageSelector } from "@/modules/shared/components/LanguageSelector";
import { useLanguage, LanguageCode } from "@/context/LanguageContext";

interface RayonNavbarProps {
  category?: "home" | "immo" | "mode" | "connect" | "saveurs";
  lang?: LanguageCode;
  setLang?: (lang: LanguageCode) => void;
  t?: any;
}

const cleanLabel = (text?: string, fallback: string = ""): string => {
  if (!text) return fallback;
  return text.replace(/^Rayons?\s+/i, "").trim() || fallback;
};

export function RayonNavbar({ category = "home", t }: RayonNavbarProps) {
  const { user, signOut } = useAuth();
  const { totalItems, openCart } = useCart();
  const { lang, setLang, t: gt } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const homeLabel = t?.home || gt("nav.home");
  const connectLabel = cleanLabel(t?.connect, gt("nav.connect"));
  const immoLabel = cleanLabel(t?.immo, gt("nav.immo"));
  const modeLabel = cleanLabel(t?.mode, gt("nav.mode"));
  const saveursLabel = cleanLabel(t?.saveurs, gt("nav.saveurs"));

  return (
    <header className="sticky top-0 z-50 w-full bg-[#0F1D27]/95 backdrop-blur-xl border-b border-white/10 shadow-md">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-3 text-white min-w-0">
        
        {/* Logo & Mobile Menu Trigger */}
        <div className="flex items-center gap-1 sm:gap-3 shrink-0 min-w-0">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 sm:p-2 -ml-0.5 sm:-ml-2 text-gray-300 hover:text-white lg:hidden rounded-xl hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Menu"
          >
            {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
          <RayonsLogo rayon={category === "home" ? undefined : category} size="md" variant="dark" href="/" />
        </div>

        {/* Desktop Categories Hub */}
        <nav className="hidden lg:flex items-center gap-1 bg-white/5 border border-white/10 p-1 rounded-full">
          <Link 
            href="/" 
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs transition-all duration-200 hover:-translate-y-0.5 ${
              category === "home"
                ? "bg-[#C7D300] text-[#0F1D27] font-bold shadow-md shadow-[#C7D300]/25"
                : "font-semibold text-gray-300 hover:text-white hover:bg-white/12"
            }`}
          >
            <HomeIcon size={14} /> 
            <span>{homeLabel}</span>
          </Link>
          
          <Link 
            href="/rayon/connect" 
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 ${
              category === 'connect' 
                ? 'bg-[#00B5A5] text-[#0F1D27] font-bold shadow-md shadow-[#00B5A5]/25' 
                : 'text-gray-300 hover:text-white hover:bg-white/12'
            }`}
          >
            <Wifi size={14} className={category === 'connect' ? 'text-[#0F1D27]' : 'text-[#00B5A5]'} /> 
            <span>{connectLabel}</span>
          </Link>

          <Link 
            href="/rayon/immo" 
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 ${
              category === 'immo' 
                ? 'bg-[#4C6EF5] text-white font-bold shadow-md shadow-[#4C6EF5]/25' 
                : 'text-gray-300 hover:text-white hover:bg-white/12'
            }`}
          >
            <Building2 size={14} className={category === 'immo' ? 'text-white' : 'text-[#4C6EF5]'} /> 
            <span>{immoLabel}</span>
          </Link>
          
          <Link 
            href="/rayon/mode" 
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 ${
              category === 'mode' 
                ? 'bg-[#D4B08C] text-[#0F1D27] font-bold shadow-md shadow-[#D4B08C]/25' 
                : 'text-gray-300 hover:text-white hover:bg-white/12'
            }`}
          >
            <Shirt size={14} className={category === 'mode' ? 'text-[#0F1D27]' : 'text-[#D4B08C]'} /> 
            <span>{modeLabel}</span>
          </Link>

          <Link 
            href="/rayon/saveurs" 
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 ${
              category === 'saveurs' 
                ? 'bg-[#FF6B35] text-white font-bold shadow-md shadow-[#FF6B35]/25' 
                : 'text-gray-300 hover:text-white hover:bg-white/12'
            }`}
          >
            <UtensilsCrossed size={14} className={category === 'saveurs' ? 'text-white' : 'text-[#FF6B35]'} /> 
            <span>{saveursLabel}</span>
          </Link>
        </nav>

        {/* Right Utilities */}
        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          <CurrencySelector variant="dark" />
          <LanguageSelector variant="dark" />

          {user && (
            <div className="hidden sm:flex items-center gap-2">
              <Link 
                href="/dashboard" 
                aria-label={gt("nav.account")}
                className="flex items-center gap-1.5 text-xs font-bold text-white bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-2 rounded-xl transition-all"
              >
                <User size={14} className="text-[#C7D300]" />
                <span className="max-w-[110px] truncate">
                  {user.displayName || gt("nav.account")}
                </span>
              </Link>
              <button 
                onClick={() => signOut()} 
                className="hidden md:block text-xs font-medium text-rose-300 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-2 rounded-xl transition-colors cursor-pointer"
              >
                {gt("nav.logout")}
              </button>
            </div>
          )}

          <NotificationBell />

          {/* Cart Trigger */}
          <button
            onClick={openCart}
            className="rayons-icon-btn relative p-1.5 sm:p-2.5 text-white bg-white/10 hover:bg-[#C7D300] hover:text-[#0F1D27] rounded-xl border border-white/15 hover:border-[#C7D300] transition-all duration-200 group cursor-pointer shadow-md shrink-0"
            title="Votre panier"
          >
            <ShoppingBag size={17} className="sm:w-[18px] sm:h-[18px] group-hover:scale-110 group-hover:-rotate-6 transition-transform duration-200" />
            {totalItems > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 sm:w-5 sm:h-5 bg-[#FF6B35] text-white text-[9px] sm:text-[10px] font-black rounded-full flex items-center justify-center border-2 border-[#0F1D27] shadow-sm animate-pulse">
                {totalItems}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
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
                  <span className="truncate">{user.displayName || gt("nav.account")}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    signOut();
                  }}
                  className="py-2.5 px-3 text-xs font-semibold bg-rose-500/15 text-rose-300 rounded-xl border border-rose-500/20 cursor-pointer"
                >
                  {gt("nav.logout")}
                </button>
              </>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-bold bg-white/10 hover:bg-white/15 text-white rounded-xl border border-white/15"
              >
                <User size={14} className="text-[#C7D300]" />
                <span>{t?.login || gt("nav.login")}</span>
              </Link>
            )}
          </div>
          {[
            { href: "/", icon: HomeIcon, label: homeLabel, color: "#C7D300", active: false },
            { href: "/rayon/connect", icon: Wifi, label: connectLabel, color: "#00B5A5", active: category === "connect" },
            { href: "/rayon/immo", icon: Building2, label: immoLabel, color: "#4C6EF5", active: category === "immo" },
            { href: "/rayon/mode", icon: Shirt, label: modeLabel, color: "#D4B08C", active: category === "mode" },
            { href: "/rayon/saveurs", icon: UtensilsCrossed, label: saveursLabel, color: "#FF6B35", active: category === "saveurs" },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-3 rounded-xl transition-colors text-sm ${
                item.active ? "bg-white/15 font-bold" : "hover:bg-white/10 font-medium text-gray-200"
              }`}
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
          <div className="border-t border-white/10 mt-2 pt-3 flex flex-col gap-2">
            <Link
              href="/supplier/register"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full py-2.5 text-center text-xs font-bold bg-[#C7D300] text-[#0F1D27] rounded-xl"
            >
              {gt("nav.becomeSupplier")}
            </Link>
            <div className="grid grid-cols-3 gap-2">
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
        </div>
      )}
    </header>
  );
}
