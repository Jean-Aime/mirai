"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { SignaturePad } from "./SignaturePad";

export function BuyerAgreementSigner({
  agreementText,
  initialFirstName,
  initialLastName,
  canSign,
  blockedReason,
  signedInfo,
  staffMessage,
  draftNotice,
}: {
  agreementText: string;
  initialFirstName: string;
  initialLastName: string;
  canSign: boolean;
  blockedReason?: string | null;
  signedInfo?: { signedAt: string; signerName: string; version: number } | null;
  staffMessage?: string | null;
  draftNotice?: string | null;
}) {
  const router = useRouter();
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [signature, setSignature] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!firstName.trim() || !lastName.trim()) {
      setError("Enter your first name and last name exactly as they should appear on the agreement.");
      return;
    }
    if (!signature) {
      setError("Draw your signature in the box before signing.");
      return;
    }
    if (!agreed) {
      setError("Confirm that you read the reservation agreement before signing.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/account/agreement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName, lastName, signature, agreed: true }),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "The agreement could not be signed.");
        return;
      }
      setMessage(result.message ?? "Agreement signed and sent to MIRAI staff for review.");
      setSignature(null);
      setAgreed(false);
      router.refresh();
    } catch {
      setError("The agreement could not be signed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {draftNotice && (
        <p className="rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
          {draftNotice}
        </p>
      )}
      {staffMessage && (
        <div className="rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3 text-sm leading-6 text-[#E7D3A8]">
          <p className="text-[10px] font-semibold uppercase tracking-wider">Message from MIRAI staff</p>
          <p className="mt-1 whitespace-pre-wrap">{staffMessage}</p>
        </div>
      )}
      {signedInfo && (
        <div className="rounded-xl border border-[#136F48]/40 bg-[#136F48]/10 p-3 text-sm leading-6 text-[#B6E3C9]">
          Signed on {signedInfo.signedAt} by {signedInfo.signerName} (agreement version {signedInfo.version}).{" "}
          {canSign
            ? "Sign again below to submit the updated application."
            : "Your signed agreement is kept in your documents for review."}
        </div>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
        <p className="eyebrow">RESERVATION AGREEMENT</p>
        <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Review your reservation agreement</h2>
        <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
          Reference: this application. Your account email and the date are filled in when you sign. Your drawn signature
          and the agreement text snapshot are stored together. The DRAFT marking stays until MIRAI staff record that
          legal review is complete.
        </p>
        <pre className="mt-4 max-h-[460px] overflow-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-white p-4 font-mono text-[12px] leading-5 text-[#0A1622]">
          {agreementText}
        </pre>
      </section>

      {canSign ? (
        <form onSubmit={submit} className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <p className="eyebrow">SIGN ON SCREEN</p>
          <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Check your name and sign</h2>
          <p className="mt-1 text-sm leading-6 text-[#9FB3C8]">
            Check the spelling of your legal name carefully. It is printed on the agreement and the signed PDF.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="label">First name</span>
              <input className="input" autoComplete="given-name" required maxLength={60} value={firstName} onChange={(event) => setFirstName(event.target.value)} disabled={busy} />
            </label>
            <label className="block">
              <span className="label">Last name</span>
              <input className="input" autoComplete="family-name" required maxLength={60} value={lastName} onChange={(event) => setLastName(event.target.value)} disabled={busy} />
            </label>
          </div>
          <div className="mt-4">
            <SignaturePad onChange={setSignature} disabled={busy} />
          </div>
          <label className="mt-4 flex items-start gap-3 text-sm leading-6 text-white">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-[#C9A45C]"
              checked={agreed}
              onChange={(event) => setAgreed(event.target.checked)}
              disabled={busy}
            />
            <span>
              I confirm that I read the reservation agreement above, had the opportunity to seek independent legal
              advice, and agree to sign it electronically.
            </span>
          </label>
          {error && (
            <p role="alert" className="mt-3 rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/5 p-3 text-sm text-[#FFB4B4]">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="mt-3 rounded-xl border border-[#136F48]/50 bg-[#136F48]/10 p-3 text-sm text-[#B6E3C9]">
              {message}
            </p>
          )}
          <button type="submit" className="btn btn-gold mt-4 w-full sm:w-auto" disabled={busy}>
            {busy ? "Signing..." : "Sign and submit for review"}
          </button>
        </form>
      ) : (
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 text-sm leading-6 text-[#9FB3C8] sm:p-5">
          {blockedReason ?? message ?? "Signing is not available at this stage."}
        </section>
      )}
    </div>
  );
}
