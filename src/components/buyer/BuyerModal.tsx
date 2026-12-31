"use client";

import { useEffect, type ReactNode } from "react";

/**
 * Shared modal shell for buyer actions. Matches the dark navy + gold portal style.
 * Closes on Escape or backdrop click, and locks page scroll while open.
 */
export function BuyerModal({
  open,
  onClose,
  eyebrow,
  title,
  subtitle,
  children,
  maxWidth = "max-w-2xl",
}: {
  open: boolean;
  onClose: () => void;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-start justify-center overflow-y-auto p-4 py-8 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="fixed inset-0 bg-[#040B12]/80 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        className={`relative z-10 my-auto w-full ${maxWidth} overflow-hidden rounded-2xl border border-white/10 bg-[#0F1E2E] shadow-[0_35px_90px_-25px_rgba(0,0,0,0.9)]`}
      >
        <div className="h-1 w-full bg-gradient-to-r from-[#C9A45C] via-[#E7D3A8] to-transparent" />
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            {eyebrow && <p className="eyebrow text-[10px]">{eyebrow}</p>}
            <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">{title}</h2>
            {subtitle && <p className="mt-1 text-xs leading-5 text-[#9FB3C8]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="shrink-0 rounded-full border border-white/10 p-1.5 text-[#8CA3BA] transition-colors hover:bg-white/5 hover:text-white"
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4" aria-hidden="true">
              <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="max-h-[calc(100vh-11rem)] overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
      </div>
    </div>
  );
}
