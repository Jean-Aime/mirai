import Link from "next/link";
import { BuyerLoginForm } from "@/components/buyer/BuyerLoginForm";

export const metadata = { title: "Buyer sign in" };

export default function BuyerLoginPage() {
  return (
    <>
      <p className="eyebrow">MIRAI BUYER PORTAL</p>
      <h1 className="display mt-2 text-3xl text-white">Welcome back</h1>
      <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">
        Sign in to follow your residence enquiry, documents and payment updates.
      </p>
      {process.env.NODE_ENV === "development" ? (
        <BuyerLoginForm />
      ) : (
        <p className="mt-7 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-4 text-sm leading-6 text-[#E7D3A8]">
          Buyer sign-in is disabled outside local development until email verification and account recovery are implemented.
        </p>
      )}
      <p className="mt-6 border-t border-white/10 pt-5 text-center text-xs leading-5 text-[#8CA3BA]">
        Buyer portal access is provided after the MIRAI team reviews your enquiry.{" "}
        <Link href="/enquire" className="text-[#E7D3A8] hover:text-white">Contact the MIRAI team</Link>.
      </p>
    </>
  );
}
