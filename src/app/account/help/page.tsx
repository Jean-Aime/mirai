import Link from "next/link";
import { BuyerPageHeader } from "@/components/buyer/BuyerPageHeader";

export const metadata = { title: "Help & privacy" };

const STEPS = [
  {
    title: "1. Register and verify your email",
    body: "Complete the registration form with your legal name, email, phone, country, a residence and a strong password. Open the verification link we email you within 24 hours. After verification, the system creates your commitment and emails your unique Buyer ID. Keep it private: it is the password for your final PDF documents.",
  },
  {
    title: "2. Check the amount or change the residence",
    body: "Your committed amount is the price snapshot of the residence you chose. You can change the residence (and therefore the amount) on My commitment before staff approval. After approval the commitment is locked. If the agreement was already signed, changing the residence returns you to the agreement step to sign the updated agreement again.",
  },
  {
    title: "3. Read the legal documents",
    body: "Download and read the legal documents on the Legal documents page, then tick that you have read them. The reservation agreement builds on these documents. Reading them does not replace independent legal advice.",
  },
  {
    title: "4. KYC: upload or skip",
    body: "Upload a government-issued identity document (PDF, JPG, PNG or HEIC, up to 10 MB). You can also skip KYC and sign your reservation agreement. Whether staff require an approved KYC document before approval is controlled by MIRAI staff in the program settings; if required, you can upload KYC later before approval.",
  },
  {
    title: "5. Sign the reservation agreement on screen",
    body: "Check your pre-filled name, read the agreement and draw your signature with your mouse, finger or stylus. Signing saves a snapshot of the agreement text and sends your application to MIRAI staff for review. If staff request changes, you will see their message and can update KYC or sign again.",
  },
  {
    title: "6. Staff review and approval",
    body: "MIRAI staff check your file. When approved, your committed amount and residence are locked and the residence is reserved. Nothing is payable before approval. You receive an email at each status change.",
  },
  {
    title: "7. Commitment letter for your bank",
    body: "On the Documents page, request a 6-digit verification code by email (valid for 30 minutes). Enter the code, confirm your legal name, nationality, document type, ID number and expected funding date, draw your signature and generate the 2-page commitment letter PDF. The letter is not password-protected; share it only with your bank.",
  },
  {
    title: "8. Send the wire and upload payment proof",
    body: "Send the exact committed amount only to the designated remittance account printed in YOUR generated commitment letter, quoting the reference/memo. Upload your bank receipt or wire confirmation (PDF, JPG or PNG) on the Documents page. Staff re-check the receipt. If it needs action, staff return it with a note and you can upload a new proof.",
  },
  {
    title: "9. Complete and download final documents",
    body: "When staff confirm your payment, the commitment is Complete and a PAID badge is shown. You can download your final Approved Reservation Agreement and signed reservation agreement. These PDFs are encrypted with your Buyer ID as the password. Use Copy password on the Documents page, Verify to see the SHA-256 fingerprint stored by MIRAI, and Authenticate File to compare it with the file you downloaded in your browser.",
  },
];

export default function BuyerHelpPage() {
  return (
    <div className="space-y-5">
      <BuyerPageHeader
        eyebrow="HELP & PRIVACY"
        title="How your application works"
        description="A plain-language guide to the nine stages, from registration to your password-protected final documents."
      />

      <div className="rounded-2xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-4 text-sm leading-6 text-[#E7D3A8]">
        <p className="font-semibold">Safety in one line</p>
        <p className="mt-1">
          Never share verification codes, your password, your Buyer ID or document passwords, and never wire money until
          the amount and the designated account in YOUR OWN commitment letter have been checked. Never use another
          person&apos;s letter or a different account.
        </p>
      </div>

      <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
        <h2 className="font-sans text-xl font-semibold tracking-tight text-white">The nine stages</h2>
        <ol className="mt-4 space-y-4">
          {STEPS.map((step) => (
            <li key={step.title} className="border-b border-white/10 pb-4 last:border-b-0 last:pb-0">
              <h3 className="text-sm font-semibold text-[#E7D3A8]">{step.title}</h3>
              <p className="mt-1 text-sm leading-6 text-[#B9C9D8]">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <h2 className="font-sans text-lg font-semibold tracking-tight text-white">If you get stuck</h2>
          <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">
            Use the contact page to send the MIRAI team a message with your full name, email, subject and message. If
            your amount or residence changed after approval, or anything in your commitment letter looks different from
            your dashboard, stop and re-confirm with MIRAI staff before paying.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/enquire" className="btn btn-gold btn-sm">
              Contact the team
            </Link>
            <Link href="/account/reservations" className="btn btn-ghost btn-sm">
              Application history
            </Link>
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <h2 className="font-sans text-lg font-semibold tracking-tight text-white">Privacy, security and scope</h2>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6 text-[#9FB3C8]">
            <li>
              Registration data is stored securely and used to manage your commitment and respond to your application.
              Do not upload another person&apos;s identity document or payment receipt.
            </li>
            <li>
              Keep your password, email verification links, 6-digit commitment-letter codes and Buyer ID secret. MIRAI
              staff will never ask you for your password, codes or Buyer ID.
            </li>
            <li>
              Signed agreements, KYC files, payment proofs and final documents are stored encrypted. Final PDFs are
              additionally password-protected with your Buyer ID.
            </li>
            <li>
              The portal records your commitment process. It is not legal advice. Agreement text, company details and the
              commitment letter are shown as DRAFT until MIRAI staff record that legal review is complete; nothing here
              promises returns, dividends, rental income or a buy-back.
            </li>
            <li>
              Read the{" "}
              <Link href="/privacy" className="text-[#E7D3A8] hover:text-white">
                privacy policy
              </Link>{" "}
              and{" "}
              <Link href="/terms" className="text-[#E7D3A8] hover:text-white">
                terms
              </Link>
              .
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
