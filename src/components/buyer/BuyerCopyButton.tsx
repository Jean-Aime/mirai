"use client";

import { useState } from "react";

export function BuyerCopyButton({ value }: { value: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        aria-label="Copy case reference"
        onClick={() => void copy()}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-[#0D1D2B] text-[#C6D3E0] transition-colors hover:border-[#C9A45C]/40 hover:text-white"
      >
        {status === "copied" ? (
          <span aria-hidden="true" className="text-sm text-[#B6E3C9]">✓</span>
        ) : (
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
            <path d="M7 6V4.5A1.5 1.5 0 0 1 8.5 3h7A1.5 1.5 0 0 1 17 4.5v9a1.5 1.5 0 0 1-1.5 1.5H14M5 6h7a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 12 18H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 6Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
      <span role="status" className="sr-only">
        {status === "copied" ? "Case reference copied." : status === "error" ? "Could not copy case reference." : ""}
      </span>
    </span>
  );
}
