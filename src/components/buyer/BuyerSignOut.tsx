"use client";

import { signOut } from "next-auth/react";

export function BuyerSignOut() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: "/account/login" })}
      className="text-sm text-[#9FB3C8] transition-colors hover:text-white"
    >
      Sign out
    </button>
  );
}
