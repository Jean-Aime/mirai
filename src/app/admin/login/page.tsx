import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/components/admin/LoginForm";

export const metadata: Metadata = {
  title: "Admin sign in",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function AdminLoginPage() {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
      {/* Backdrop */}
      <div className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/seed/exterior.webp" alt="" className="h-full w-full object-cover opacity-30" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0A1622]/80 via-[#0A1622]/92 to-[#071019]" />
        <div className="absolute -top-40 left-1/2 h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-[#C9A45C]/10 blur-[120px]" />
      </div>
      <div className="relative z-10 flex w-full justify-center">
        <Suspense fallback={<div className="card w-full max-w-md p-8 text-sm text-[#8CA3BA]">Loading…</div>}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
