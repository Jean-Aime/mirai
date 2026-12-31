"use client";

import { signOut } from "next-auth/react";

export function BuyerSignOut() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: "/account/login" })}
      className="inline-flex items-center gap-1.5 rounded-full border border-[#DDE2DA] bg-white px-3.5 py-2 text-[11.5px] font-semibold text-[#4D554F] transition-colors hover:border-[#C3CCC1] hover:bg-[#F3F5F1] hover:text-[#202321]"
    >
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-3.5 w-3.5" aria-hidden="true">
        <path d="M12 4h3v12h-3M9 7l-3 3 3 3M6 10h7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Sign out
    </button>
  );
}
