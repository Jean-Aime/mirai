import { requireBuyerActor } from "@/lib/authz";
import { BuyerProfileForm } from "@/components/buyer/BuyerProfileForm";

export const metadata = { title: "Profile and security" };

export default async function BuyerProfilePage() {
  const buyer = await requireBuyerActor();
  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">YOUR ACCOUNT</p>
        <h1 className="display mt-2 text-3xl text-white">Profile & security</h1>
        <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">Keep your contact details current and review your sign-in protection.</p>
      </header>
      <BuyerProfileForm name={buyer.name} email={buyer.email} phone={buyer.phone} country={buyer.country} />
      <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5 sm:p-6">
        <p className="eyebrow">SIGN-IN PROTECTION</p>
        <h2 className="display mt-2 text-xl text-white">Two-factor authentication</h2>
        <p className="mt-2 text-sm leading-6 text-[#B6E3C9]">Enabled · Authenticator app and one-time recovery codes</p>
        <p className="mt-2 text-xs leading-5 text-[#8CA3BA]">Recovery codes are shown once when enabling 2FA. Store them securely. Contact MIRAI support if you lose access; self-service reset is not available in this prototype.</p>
      </section>
    </div>
  );
}
