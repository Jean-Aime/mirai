"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function PaymentEvidenceForm({
  caseId,
  documents,
}: {
  caseId: string;
  documents: { id: string; title: string; originalName: string | null }[];
}) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/account/payments/evidence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId,
          amountUsd: Number(amount),
          receiptReference: reference,
          note,
          ...(documentId ? { documentId } : {}),
        }),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "Payment evidence could not be submitted.");
        return;
      }
      setMessage(result.message ?? "Payment reported. Staff must verify it before it is confirmed.");
      setAmount("");
      setReference("");
      setNote("");
      setDocumentId("");
      router.refresh();
    } catch {
      setError("Payment evidence could not be submitted. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-3 space-y-3 rounded-xl border border-white/10 bg-[#0A1622]/60 p-4">
      <p className="text-sm font-medium text-white">Report a payment</p>
      <p className="text-xs leading-5 text-[#9FB3C8]">
        This records a payment you report. It is not confirmed and is not counted as received until authorized staff
        reconcile the receipt. Do not send funds based only on this portal; use payment instructions confirmed by the team.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Amount paid (USD)</span>
          <input className="input" type="number" min="1" step="1" required value={amount} onChange={(event) => setAmount(event.target.value)} disabled={busy} />
        </label>
        <label className="block">
          <span className="label">Transfer / receipt reference</span>
          <input className="input" maxLength={120} value={reference} onChange={(event) => setReference(event.target.value)} disabled={busy} />
        </label>
      </div>
      <label className="block">
        <span className="label">Uploaded receipt (optional if you entered a reference)</span>
        <select className="input" value={documentId} onChange={(event) => setDocumentId(event.target.value)} disabled={busy}>
          <option value="">No receipt document attached</option>
          {documents.map((document) => (
            <option key={document.id} value={document.id}>
              {document.title} {document.originalName ? `- ${document.originalName}` : ""}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-xs text-[#8CA3BA]">
          Upload a receipt first in Documents with type “Payment receipt or transfer evidence”.
        </span>
      </label>
      <label className="block">
        <span className="label">Note for staff (optional)</span>
        <input className="input" maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} disabled={busy} placeholder="For example: Reservation deposit transfer" />
      </label>
      {error && <p role="alert" className="text-sm text-[#FFB4B4]">{error}</p>}
      {message && <p role="status" className="text-sm text-[#B6E3C9]">{message}</p>}
      <button className="btn btn-gold" type="submit" disabled={busy}>
        {busy ? "Submitting..." : "Submit payment evidence"}
      </button>
    </form>
  );
}
