"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      setState({ options, resolve });
    });
  }, []);

  const handleClose = (result: boolean) => {
    if (!state) return;
    const { resolve } = state;
    setState(null);
    resolve(result);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0F1D27]/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0F1D27] border border-white/15 p-6 text-white shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    state.options.tone === "danger"
                      ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                      : "bg-[#C7D300]/15 text-[#C7D300] border border-[#C7D300]/30"
                  }`}
                >
                  {state.options.tone === "danger" ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
                </div>
                <h3 className="text-base font-bold text-white leading-snug">{state.options.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => handleClose(false)}
                className="p-1 text-gray-400 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
                aria-label="Fermer"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-gray-300 leading-relaxed mb-6">
              {state.options.message}
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => handleClose(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-gray-200 border border-white/10 cursor-pointer transition-colors"
              >
                {state.options.cancelLabel || "Annuler"}
              </button>
              <button
                type="button"
                onClick={() => handleClose(true)}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all active:scale-95 ${
                  state.options.tone === "danger"
                    ? "bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-900/40"
                    : "bg-[#C7D300] hover:bg-[#b5c000] text-[#0F1D27] shadow-md shadow-[#C7D300]/25"
                }`}
              >
                {state.options.confirmLabel || "Confirmer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    return async (opts) => (typeof window !== "undefined" ? window.confirm(opts.message) : false);
  }
  return ctx;
}
