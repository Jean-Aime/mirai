"use client";

import { useState, type FormEvent } from "react";

type ReservationStatus =
  | "REQUESTED"
  | "UNDER_REVIEW"
  | "AGREEMENT_READY"
  | "SIGNED"
  | "APPROVED"
  | "PAYMENT_IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

type Payment = {
  id: string;
  label: string;
  amountUsd: number;
  status: string;
  receiptReference: string | null;
  paidAt: string | null;
};

type BuyerDocument = {
  id: string;
  type: string;
  title: string;
  status: string;
  originalName: string | null;
  createdAt: string;
};

type UnassignedDocument = BuyerDocument & {
  buyerId: string;
  buyer: { name: string; email: string };
};

type Reservation = {
  id: string;
  status: ReservationStatus;
  priceUsd: number;
  confirmedAmountUsd: number;
  createdAt: string;
  buyer: { id: string; name: string; email: string; phone: string | null; country: string | null };
  residence: { id: string; bedrooms: number; floorLabel: string; status: string };
  payments: Payment[];
  documents: BuyerDocument[];
};

const STATUSES: ReservationStatus[] = [
  "REQUESTED",
  "UNDER_REVIEW",
  "AGREEMENT_READY",
  "SIGNED",
  "APPROVED",
  "PAYMENT_IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
];
const TRANSITIONS: Record<ReservationStatus, ReservationStatus[]> = {
  REQUESTED: ["UNDER_REVIEW", "CANCELLED"],
  UNDER_REVIEW: ["AGREEMENT_READY", "CANCELLED"],
  AGREEMENT_READY: ["SIGNED", "CANCELLED"],
  SIGNED: ["APPROVED"],
  APPROVED: ["PAYMENT_IN_PROGRESS"],
  PAYMENT_IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};

function money(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);
}

export function BuyerReservationManager({
  initialRows,
  initialUnassignedDocuments,
}: {
  initialRows: Reservation[];
  initialUnassignedDocuments: UnassignedDocument[];
}) {
  const [rows, setRows] = useState(initialRows);
  const [unassignedDocuments, setUnassignedDocuments] = useState(initialUnassignedDocuments);
  const [draftStatuses, setDraftStatuses] = useState<Record<string, ReservationStatus>>({});
  const [paymentDrafts, setPaymentDrafts] = useState<Record<string, { label: string; amount: string; reference: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function reload() {
    const response = await fetch("/api/admin/buyer-reservations", { cache: "no-store" });
    const result = (await response.json()) as {
      reservations?: Reservation[];
      unassignedDocuments?: UnassignedDocument[];
      error?: string;
    };
    if (!response.ok || !result.reservations || !result.unassignedDocuments) {
      throw new Error(result.error ?? "Could not refresh buyer requests.");
    }
    setRows(result.reservations);
    setUnassignedDocuments(result.unassignedDocuments);
  }

  async function changeStatus(id: string) {
    const row = rows.find((item) => item.id === id);
    const status = draftStatuses[id];
    if (!row || !status) return;
    setBusy(id);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/buyer-reservations/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Request status could not be updated.");
      await reload();
      setMessage(`Request status updated to ${status.replaceAll("_", " ")}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Request status could not be updated.");
    } finally {
      setBusy(null);
    }
  }

  async function addPayment(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const draft = paymentDrafts[id];
    if (!draft) return;
    setBusy(id);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/buyer-reservations/${encodeURIComponent(id)}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: draft.label,
          amountUsd: Number(draft.amount),
          receiptReference: draft.reference || null,
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Payment could not be recorded.");
      setPaymentDrafts((value) => ({ ...value, [id]: { label: "", amount: "", reference: "" } }));
      await reload();
      setMessage("Manual payment record added.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Payment could not be recorded.");
    } finally {
      setBusy(null);
    }
  }

  async function uploadAgreement(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("file");
    if (!(file instanceof File) || file.size === 0) {
      setError("Choose the prepared PDF agreement first.");
      return;
    }
    setBusy(id);
    setError(null);
    setMessage(null);
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch(`/api/admin/buyer-reservations/${encodeURIComponent(id)}/documents`, {
        method: "POST",
        body,
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Agreement upload failed.");
      form.reset();
      await reload();
      setMessage("Prepared agreement uploaded to the buyer's private documents.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Agreement upload failed.");
    } finally {
      setBusy(null);
    }
  }

  async function reviewDocument(id: string, status: "APPROVED" | "NEEDS_ACTION") {
    setBusy(id);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/buyer-documents/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Document review could not be saved.");
      await reload();
      setMessage("Document review saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Document review could not be saved.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-xl border border-[#C82829]/40 bg-[#C82829]/10 p-3 text-sm text-[#FFB4B4]">{error}</p>}
      {message && <p role="status" className="rounded-xl border border-[#136F48]/40 bg-[#136F48]/10 p-3 text-sm text-[#B6E3C9]">{message}</p>}
      {!rows.length && <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-7 text-sm text-[#9FB3C8]">No buyer requests have been submitted yet.</div>}

      {unassignedDocuments.length > 0 && (
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
          <h2 className="display text-xl text-white">Documents not linked to a request</h2>
          <p className="mt-1 text-xs text-[#8CA3BA]">These files belong to a buyer account but are not attached to an active residence request.</p>
          <div className="mt-3 divide-y divide-white/10">
            {unassignedDocuments.map((document) => (
              <div key={document.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm text-white">{document.buyer.name} · {document.title}</p>
                  <p className="mt-1 text-xs text-[#8CA3BA]">{document.buyer.email} · {document.originalName ?? ""} · {document.status.replaceAll("_", " ")}</p>
                </div>
                <div className="flex items-center gap-3">
                  <a className="text-xs text-[#9FD0F2] hover:text-white" href={`/api/admin/buyer-documents/${encodeURIComponent(document.id)}/download`}>Download</a>
                  {document.status === "PENDING_REVIEW" && (
                    <>
                      <button className="text-xs text-[#B6E3C9] hover:text-white" type="button" onClick={() => void reviewDocument(document.id, "APPROVED")} disabled={busy === document.id}>Approve</button>
                      <button className="text-xs text-[#FFB4B4] hover:text-white" type="button" onClick={() => void reviewDocument(document.id, "NEEDS_ACTION")} disabled={busy === document.id}>Needs action</button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {rows.map((row) => {
        const permittedNext = TRANSITIONS[row.status];
        const draftStatus = draftStatuses[row.id] ?? permittedNext[0];
        const canRecordPayment = row.status === "APPROVED" || row.status === "PAYMENT_IN_PROGRESS";
        const paymentDraft = paymentDrafts[row.id] ?? { label: "", amount: "", reference: "" };
        return (
          <article key={row.id} className="overflow-hidden rounded-2xl border border-white/10 bg-[#0D1D2B]">
            <header className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 p-5">
              <div>
                <p className="eyebrow">REQUEST {row.id.slice(-8).toUpperCase()} · UNIT {row.residence.id}</p>
                <h2 className="display mt-2 text-xl text-white">{row.buyer.name}</h2>
                <p className="mt-1 text-sm text-[#9FB3C8]">{row.buyer.email}{row.buyer.phone ? ` · ${row.buyer.phone}` : ""}</p>
                <p className="mt-1 text-xs text-[#8CA3BA]">{row.residence.bedrooms} bedrooms · {row.residence.floorLabel} · {row.createdAt ? new Date(row.createdAt).toLocaleDateString() : ""}</p>
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-wider text-[#8CA3BA]">Price snapshot</p>
                <p className="display mt-1 text-xl text-[#E7D3A8]">{money(row.priceUsd)}</p>
                <p className="mt-1 text-xs text-[#9FB3C8]">Confirmed: {money(row.confirmedAmountUsd)}</p>
              </div>
            </header>

            <div className="grid gap-6 p-5 xl:grid-cols-2">
              <section>
                <h3 className="text-sm font-semibold text-white">Request workflow</h3>
                <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
                  Mark SIGNED only after an agreement has been signed outside this prototype. Approval reserves the unit.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <select
                    className="input min-w-48 flex-1"
                    value={draftStatus ?? ""}
                    onChange={(event) => setDraftStatuses((value) => ({ ...value, [row.id]: event.target.value as ReservationStatus }))}
                    disabled={busy === row.id || permittedNext.length === 0}
                  >
                    {permittedNext.length ? permittedNext.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>) : <option value="">No further changes</option>}
                  </select>
                  <button className="btn btn-gold" type="button" onClick={() => void changeStatus(row.id)} disabled={busy === row.id || !draftStatus}>
                    {busy === row.id ? "Saving..." : "Update status"}
                  </button>
                </div>
                {row.status === "UNDER_REVIEW" && (
                  <form className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-white/10 p-4" onSubmit={(event) => void uploadAgreement(event, row.id)}>
                    <label className="min-w-0 flex-1">
                      <span className="label">Prepared agreement (PDF, max 10 MB)</span>
                      <input className="input" type="file" name="file" accept="application/pdf,.pdf" required disabled={busy === row.id} />
                    </label>
                    <button className="btn btn-ghost" type="submit" disabled={busy === row.id}>Share agreement</button>
                  </form>
                )}
              </section>

              <section>
                <h3 className="text-sm font-semibold text-white">Manual payment tracking</h3>
                <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">No payment gateway is connected. Record funds only after your normal finance process confirms receipt.</p>
                {canRecordPayment && (
                  <form onSubmit={(event) => void addPayment(event, row.id)} className="mt-3 grid gap-2 sm:grid-cols-2">
                    <input className="input" placeholder="Payment label" maxLength={80} required value={paymentDraft.label} onChange={(event) => setPaymentDrafts((value) => ({ ...value, [row.id]: { ...paymentDraft, label: event.target.value } }))} disabled={busy === row.id} />
                    <input className="input" type="number" min="1" step="1" placeholder="Amount (USD)" required value={paymentDraft.amount} onChange={(event) => setPaymentDrafts((value) => ({ ...value, [row.id]: { ...paymentDraft, amount: event.target.value } }))} disabled={busy === row.id} />
                    <input className="input sm:col-span-2" placeholder="Receipt reference (optional)" maxLength={120} value={paymentDraft.reference} onChange={(event) => setPaymentDrafts((value) => ({ ...value, [row.id]: { ...paymentDraft, reference: event.target.value } }))} disabled={busy === row.id} />
                    <button className="btn btn-ghost sm:col-span-2" type="submit" disabled={busy === row.id}>{busy === row.id ? "Saving..." : "Record confirmed payment"}</button>
                  </form>
                )}
                {!!row.payments.length && (
                  <ul className="mt-3 divide-y divide-white/10">
                    {row.payments.map((payment) => <li key={payment.id} className="flex justify-between gap-2 py-2 text-xs"><span className="text-[#C6D3E0]">{payment.label}{payment.receiptReference ? ` · ${payment.receiptReference}` : ""}</span><span className="text-[#E7D3A8]">{money(payment.amountUsd)} · {payment.status.toLowerCase()}</span></li>)}
                  </ul>
                )}
              </section>

              <section className="xl:col-span-2">
                <h3 className="text-sm font-semibold text-white">Buyer documents</h3>
                {row.documents.length ? (
                  <div className="mt-3 divide-y divide-white/10 rounded-xl border border-white/10">
                    {row.documents.map((document) => (
                      <div key={document.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <div>
                          <p className="text-sm text-white">{document.title}</p>
                          <p className="mt-1 text-xs text-[#8CA3BA]">{document.type.replaceAll("_", " ")} · {document.originalName ?? ""} · {document.status.replaceAll("_", " ")}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <a className="text-xs text-[#9FD0F2] hover:text-white" href={`/api/admin/buyer-documents/${encodeURIComponent(document.id)}/download`}>Download</a>
                          {document.status === "PENDING_REVIEW" && document.type !== "AGREEMENT" && (
                            <>
                              <button className="text-xs text-[#B6E3C9] hover:text-white" type="button" onClick={() => void reviewDocument(document.id, "APPROVED")} disabled={busy === document.id}>Approve</button>
                              <button className="text-xs text-[#FFB4B4] hover:text-white" type="button" onClick={() => void reviewDocument(document.id, "NEEDS_ACTION")} disabled={busy === document.id}>Needs action</button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : <p className="mt-2 text-xs text-[#8CA3BA]">No documents uploaded.</p>}
              </section>
            </div>
          </article>
        );
      })}
    </div>
  );
}
