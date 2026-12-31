import Link from "next/link";
import { requireBuyerPageActor } from "@/lib/buyer-page-auth";
import { getBuyerPortalOverview } from "@/lib/services/buyer-portal";
import { BuyerPageHeader } from "@/components/buyer/BuyerPageHeader";
import { BuyerCopyButton } from "@/components/buyer/BuyerCopyButton";
import { BuyerProfileForm } from "@/components/buyer/BuyerProfileForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile" };

function formatDate(value: Date) {
  return value.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

export default async function BuyerProfilePage() {
  const actor = await requireBuyerPageActor();
  const { buyer } = await getBuyerPortalOverview(actor.id);
  const nameParts = buyer.name.trim().split(/\s+/);

  return (
    <div className="space-y-5">
      <BuyerPageHeader
        eyebrow="PROFILE"
        title="Profile"
        description="Manage your contact details and review your account information."
      />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <p className="eyebrow">PERSONAL DETAILS</p>
          <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Contact information</h2>
          <div className="mt-4">
            <BuyerProfileForm
              initialFirstName={buyer.firstName ?? nameParts[0] ?? ""}
              initialLastName={buyer.lastName ?? nameParts.slice(1).join(" ") ?? ""}
              initialPhone={buyer.phone ?? ""}
              initialCountry={buyer.country ?? ""}
            />
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <p className="eyebrow">ACCOUNT</p>
          <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Account &amp; Buyer ID</h2>
          <dl className="mt-4 space-y-3">
            <div className="rounded-xl border border-white/10 bg-[#0A1622]/60 p-3.5">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Email address</dt>
              <dd className="mt-1 flex flex-wrap items-center gap-2">
                <span className="break-all text-sm text-white">{buyer.email}</span>
                <span
                  className={`chip border ${
                    buyer.emailVerifiedAt
                      ? "border-[#136F48]/40 bg-[#136F48]/10 text-[#B6E3C9]"
                      : "border-white/15 text-[#E7D3A8]"
                  }`}
                >
                  {buyer.emailVerifiedAt ? "Verified" : "Not verified"}
                </span>
              </dd>
              <p className="mt-1 text-[11px] leading-4 text-[#8CA3BA]">
                Contact the MIRAI team if you need to change your account email.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0A1622]/60 p-3.5">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Buyer ID (PDF password)</dt>
              <dd className="mt-1 flex items-center gap-2">
                {buyer.buyerCode ? (
                  <>
                    <code className="rounded-lg border border-white/10 bg-[#07111A] px-2.5 py-1.5 font-mono text-sm tracking-[0.2em] text-white">
                      {buyer.buyerCode}
                    </code>
                    <BuyerCopyButton value={buyer.buyerCode} />
                  </>
                ) : (
                  <span className="text-sm text-[#9FB3C8]">Issued by email after email verification.</span>
                )}
              </dd>
              <p className="mt-1 text-[11px] leading-4 text-[#8CA3BA]">
                Keep your Buyer ID private. It is the password for your final PDF documents. Never share it with anyone.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0A1622]/60 p-3.5">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Account created</dt>
              <dd className="mt-1 text-sm text-white">{formatDate(buyer.createdAt)}</dd>
            </div>
          </dl>
          <p className="mt-4 text-xs leading-5 text-[#8CA3BA]">
            Your residence and committed amount are managed on{" "}
            <Link href="/account" className="text-[#E7D3A8] hover:text-white">
              My commitment
            </Link>
            . Your name is also confirmed when you sign the reservation agreement and complete the commitment-letter
            form.
          </p>
        </section>
      </div>
    </div>
  );
}
