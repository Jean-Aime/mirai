import Link from "next/link";
import { requireBuyerActor } from "@/lib/authz";
import { getSettings } from "@/lib/data";
import { BuyerPageHeader } from "@/components/buyer/BuyerPageHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Help and privacy" };

export default async function BuyerHelpPage() {
  await requireBuyerActor();
  const settings = await getSettings();

  return (
    <div className="space-y-5">
      <BuyerPageHeader
        eyebrow="BUYER PORTAL"
        title="Help & privacy"
        description="How the portal works, what each case state means, and how the MIRAI team handles your information."
      />

      <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
        <h2 className="display text-xl text-white">What the states mean</h2>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-[#C6D3E0]">
          <li><span className="text-white">Email verified:</span> you control the email address on the account. It is not identity verification.</li>
          <li><span className="text-white">Profile submitted:</span> you sent your profile and optional residence interest for review. No meeting or viewing is required.</li>
          <li><span className="text-white">Awaiting review:</span> staff are checking your case or uploaded documents.</li>
          <li><span className="text-white">Approved to proceed:</span> staff accepted the case to continue. It is not a signed contract, confirmed reservation, payment or ownership.</li>
          <li><span className="text-white">Reservation in progress:</span> staff started handling the reservation for your selected residence.</li>
          <li><span className="text-white">Payment reported:</span> you submitted evidence. It is not confirmed until staff reconcile the receipt.</li>
          <li><span className="text-white">Complete:</span> staff finished their required checks and closed the case as complete.</li>
        </ul>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
        <h2 className="display text-xl text-white">Your documents and privacy</h2>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-[#C6D3E0]">
          <li>Identity and payment files are encrypted before storage in a private store. They are never placed in the public gallery or public web folder.</li>
          <li>Only signed-in staff with the sales permission can open private files, and each staff access is written to an audit log.</li>
          <li>Uploading a document does not prove who you are. A staff member reviews the file, or a separately approved verification service is needed.</li>
          <li>The team keeps case and document records while your case is active. Ask the team how long records are kept after that and how to request correction, export or deletion; retention follows the operator&apos;s reviewed privacy policy and any legal or record-keeping duties.</li>
        </ul>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
        <h2 className="display text-xl text-white">Contact the MIRAI team</h2>
        <p className="mt-2 text-sm leading-6 text-[#C6D3E0]">
          Ask the team about your case, residence availability, payment instructions or a document request.
        </p>
        <div className="mt-3 space-y-1 text-sm text-[#C6D3E0]">
          {settings?.email && <p>Email: {settings.email}</p>}
          {settings?.phone && <p>Phone: {settings.phone}</p>}
          {settings?.address && <p>Address: {settings.address}</p>}
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/enquire" className="btn btn-gold">Send a message</Link>
          <Link href="/privacy" className="btn btn-ghost">Privacy policy</Link>
          <Link href="/terms" className="btn btn-ghost">Terms of use</Link>
        </div>
        <p className="mt-4 text-xs leading-5 text-[#8CA3BA]">
          This portal does not sign documents or execute contracts. If an agreement is needed later, the team must first
          provide official, legally reviewed documents and requirements outside this portal.
        </p>
      </section>
    </div>
  );
}
