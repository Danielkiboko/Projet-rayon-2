"use client";

import React, { useEffect } from "react";
import { motion } from "framer-motion";
import { Check, ThumbsUp, Sparkles, ArrowRight } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

interface ValidationSuccessViewProps {
  /** Titre principal (par défaut : "C'est fait !") */
  title?: string;
  /** Message détaillant la validation ou la modification effectuée */
  message: string;
  /** Sous-titre ou badge optionnel */
  badgeLabel?: string;
  /** Fonction appelée automatiquement après le délai ou au clic sur le bouton */
  onDone: () => void;
  /** Durée d'affichage automatique en ms (par défaut 2500ms, 0 pour désactiver l'auto-fermeture) */
  autoHideMs?: number;
  /** Libellé du bouton d'action (par défaut : "Continuer") */
  actionLabel?: string;
}

/**
 * Vue de confirmation visuelle qui remplace temporairement un tableau ou un formulaire
 * après une validation ou une modification réussie.
 */
export default function ValidationSuccessView({
  title,
  message,
  badgeLabel,
  onDone,
  autoHideMs = 2600,
  actionLabel,
}: ValidationSuccessViewProps) {
  const { lang, t } = useLanguage();
  const resolvedTitle = title || t("dash.doneTitle", "C'est fait !");
  const resolvedAction = actionLabel || t("dash.continue", "Continuer");
  const resolvedBadge =
    badgeLabel ||
    (lang === "zh"
      ? "验证与修改已保存"
      : lang === "en"
      ? "Validation & Changes Saved"
      : "Validation & Modification Enregistrées");
  useEffect(() => {
    if (!autoHideMs || autoHideMs <= 0) return;
    const timer = setTimeout(() => {
      onDone();
    }, autoHideMs);
    return () => clearTimeout(timer);
  }, [autoHideMs, onDone]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: -8 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="w-full py-12 px-6 bg-[#0F1D27] border border-emerald-500/25 rounded-xl flex flex-col items-center justify-center text-center relative overflow-hidden my-4"
    >
      {/* Icône centrale */}
      <div className="relative mb-6 flex items-center justify-center">
        <div className="w-20 h-20 rounded-full bg-emerald-500/15 border-2 border-emerald-400/40 flex items-center justify-center">
          <div className="w-14 h-14 rounded-full bg-emerald-500 text-[#08131A] flex items-center justify-center">
            <Check size={30} strokeWidth={3.5} className="text-[#08131A]" />
          </div>
        </div>

        <div
          className="absolute -bottom-1 -right-2 w-8 h-8 rounded-lg bg-[#C7D300] text-[#0F1D27] border-2 border-[#0F1D27] flex items-center justify-center"
          title="Validé"
        >
          <ThumbsUp size={15} strokeWidth={2.6} />
        </div>
      </div>

      {/* Badge supérieur */}
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 mb-3">
        <Sparkles size={12} className="text-[#C7D300]" />
        <span>{resolvedBadge}</span>
      </span>

      {/* Titre */}
      <h3 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mb-2">
        {resolvedTitle}
      </h3>

      {/* Description */}
      <p className="text-sm text-gray-300 max-w-md leading-relaxed mb-7">
        {message}
      </p>

      {/* Bouton pour revenir immédiatement au tableau */}
      <button
        type="button"
        onClick={onDone}
        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#C7D300] hover:bg-[#b5c000] text-[#0F1D27] font-extrabold text-xs sm:text-sm transition-colors cursor-pointer"
      >
        <span>{resolvedAction}</span>
        <ArrowRight size={15} />
      </button>

      {/* Barre de progression avant retour automatique */}
      {autoHideMs > 0 && (
        <div className="w-48 h-1 bg-white/10 rounded-full overflow-hidden mt-6">
          <motion.div
            initial={{ width: "100%" }}
            animate={{ width: "0%" }}
            transition={{ duration: autoHideMs / 1000, ease: "linear" }}
            className="h-full bg-[#C7D300]"
          />
        </div>
      )}
    </motion.div>
  );
}
