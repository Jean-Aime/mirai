"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function BuyerLegalAccept({
  alreadyAccepted,
  reackRequired,
  canAccept,
  documentCount,
  documentIds,
}: {
  alreadyAccepted: boolean;
  reackRequired: boolean;
  canAccept: boolean;
  documentCount: number;
  documentIds: string[];
}) {
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checked) {
      setError("Tick the box to confirm that you read the legal documents.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/account/pledge/legal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentIds }),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "Your confirmation could not be saved.");
        return;
      }
      setMessage(result.message ?? "Legal documents confirmed.");
      setChecked(false);
      router.push("/account");
      router.refresh();
    } catch {
      setError("Your confirmation could not be saved. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (alreadyAccepted && !reackRequired) {
    return (
      <section className="rounded-2xl border border-[#136F48]/40 bg-[#136F48]/10 p-4">
        <p className="text-sm leading-6 text-[#B6E3C9]">
          You confirmed that you read the current legal documents. Your acknowledgement is saved with the exact
          document versions you reviewed.
        </p>
        <button type="button" className="btn btn-gold mt-3" onClick={() => router.push("/account")}>
          Continue to dashboard
        </button>
      </section>
    );
  }

  if (!canAccept) {
    return (
      <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
        <p className="text-sm leading-6 text-[#9FB3C8]">
          {documentCount < 1
            ? "MIRAI staff have not published the legal documents yet. Please try again later or contact the team."
            : "This step becomes available when your application reaches the commitment stage. Open My commitment to see your current step. You must review the documents and confirm this yourself; MIRAI staff cannot confirm on your behalf."}
        </p>
      </section>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
      {reackRequired && (
        <p className="mb-3 rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
          MIRAI published updated legal documents. Read the new versions and confirm again before you sign your
          agreement or before staff can approve your application. Your earlier acknowledgements stay on record.
        </p>
      )}
      <label className="flex items-start gap-3 text-sm leading-6 text-white">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 accent-[#C9A45C]"
          checked={checked}
          onChange={(event) => setChecked(event.target.checked)}
          disabled={busy || documentCount < 1}
        />
        <span>
          {reackRequired
            ? "I confirm that I read and understood the updated legal documents listed above."
            : "I confirm that I have read and understood the legal documents listed above."}
        </span>
      </label>
      <p className="mt-2 text-xs leading-5 text-[#8CA3BA]">
        Your confirmation is recorded against your buyer account, application and the exact document version, with the
        time and IP address. Staff cannot complete this confirmation for you.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-[#FFB4B4]">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mt-3 text-sm text-[#B6E3C9]">
          {message}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" className="btn btn-gold" disabled={busy || !checked || documentCount < 1}>
          {busy ? "Saving..." : reackRequired ? "Confirm updated documents" : "Continue"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => router.push("/account")} disabled={busy}>
          Cancel
        </button>
      </div>
      <p className="mt-3 text-xs leading-5 text-[#8CA3BA]">
        Download or print the documents for your own files. The reservation agreement you sign next builds on them.
      </p>
    </form>
  );
}
