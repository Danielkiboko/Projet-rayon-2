"use client";

import { motion } from "framer-motion";
import { ShieldCheck, Truck, Clock, HeartHandshake, ChevronRight, Star } from "lucide-react";
import Link from "next/link";

interface ClientBuyerProtectionBannerProps {
  /** Si true, affiche une version compacte (une seule ligne) */
  compact?: boolean;
  /** Callback optionnel pour ouvrir l'onglet tickets directement sans rechargement */
  onOpenTickets?: () => void;
}

const GUARANTEES = [
  {
    icon: ShieldCheck,
    title: "Argent Consigné",
    desc: "Le vendeur n'est payé qu'après votre confirmation de réception du colis.",
    color: "text-emerald-600",
    bg: "bg-emerald-50 border-emerald-200/60",
    glow: "shadow-emerald-100",
  },
  {
    icon: Truck,
    title: "Colis Garanti",
    desc: "Vérifiez vos articles à la livraison : conforme ou remboursé sous 48h.",
    color: "text-blue-600",
    bg: "bg-blue-50 border-blue-200/60",
    glow: "shadow-blue-100",
  },
  {
    icon: Clock,
    title: "Équipe Locale 7j/7",
    desc: "De vrais conseillers joignables tous les jours pour vous assister en direct.",
    color: "text-purple-600",
    bg: "bg-purple-50 border-purple-200/60",
    glow: "shadow-purple-100",
  },
  {
    icon: HeartHandshake,
    title: "Vendeurs Contrôlés",
    desc: "Boutiques physiques auditées avec identité et registre vérifiés.",
    color: "text-rose-600",
    bg: "bg-rose-50 border-rose-200/60",
    glow: "shadow-rose-100",
  },
];

export default function ClientBuyerProtectionBanner({ compact = false, onOpenTickets }: ClientBuyerProtectionBannerProps) {
  if (compact) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-2 px-4 py-2.5 bg-emerald-50 border border-emerald-200/70 rounded-xl text-xs overflow-x-auto scrollbar-none"
      >
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <ShieldCheck size={14} />
          </div>
          <span className="font-extrabold text-emerald-800 whitespace-nowrap">
            Garantie Sérénité Rayons
          </span>
        </div>

        <div className="flex items-center gap-3 ml-2 overflow-x-auto scrollbar-none">
          {GUARANTEES.map((g, i) => {
            const Icon = g.icon;
            return (
              <span key={i} className={`flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold whitespace-nowrap border ${g.bg} ${g.color}`}>
                <Icon size={11} />
                {g.title}
              </span>
            );
          })}
        </div>

        {onOpenTickets ? (
          <button
            onClick={onOpenTickets}
            className="ml-auto shrink-0 flex items-center gap-1 text-emerald-700 hover:text-emerald-900 font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            Comment ça marche <ChevronRight size={13} />
          </button>
        ) : (
          <Link
            href="/dashboard/client?tab=tickets"
            className="ml-auto shrink-0 flex items-center gap-1 text-emerald-700 hover:text-emerald-900 font-bold transition-colors whitespace-nowrap"
          >
            Comment ça marche <ChevronRight size={13} />
          </Link>
        )}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="relative overflow-hidden rounded-xl border border-emerald-500/30 bg-[#0F1D27] text-white mb-5"
    >
      {/* Top badge header */}
      <div className="relative z-10 px-5 sm:px-7 pt-5 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center">
            <ShieldCheck size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-black text-base sm:text-lg tracking-tight text-white">
                Garantie Sérénité Rayons
              </h3>
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                <Star size={9} fill="currentColor" /> Protection active
              </span>
            </div>
            <p className="text-xs text-white/70 mt-0.5">
              Commandez l&apos;esprit tranquille : votre argent reste consigné jusqu&apos;à ce que vous validiez votre commande en main propre.
            </p>
          </div>
        </div>

        {onOpenTickets ? (
          <button
            onClick={onOpenTickets}
            className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all border border-white/20 shrink-0 cursor-pointer"
          >
            Assistance &amp; Litiges <ChevronRight size={13} />
          </button>
        ) : (
          <Link
            href="/dashboard/client?tab=tickets"
            className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all border border-white/20 shrink-0"
          >
            Assistance &amp; Litiges <ChevronRight size={13} />
          </Link>
        )}
      </div>

      {/* Guarantees grid */}
      <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-0 divide-x divide-white/10">
        {GUARANTEES.map((g, i) => {
          const Icon = g.icon;
          return (
            <div
              key={i}
              className={`flex flex-col items-center text-center px-4 py-5 gap-2 ${
                i < 2 ? "border-b sm:border-b-0 border-white/10" : ""
              }`}
            >
              <div className={`w-9 h-9 rounded-lg ${g.bg} border flex items-center justify-center`}>
                <Icon size={18} className={g.color} />
              </div>
              <div>
                <div className="text-xs font-extrabold text-white/90 leading-tight">
                  {g.title}
                </div>
                <div className="text-[10px] text-white/45 mt-0.5 leading-relaxed hidden sm:block">
                  {g.desc}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
