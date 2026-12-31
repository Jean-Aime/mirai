"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BuyerModal } from "./BuyerModal";

function formatUsd(amount: number | null) {
  if (amount === null) return "Locked amount";
  return `USD ${new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)}`;
}

export function BuyerPaymentProofUpload({
  disabled,
  disabledReason,
  expectedAmountUsd,
  notice,
}: {
  disabled: boolean;
  disabledReason?: string | null;
  expectedAmountUsd: number | null;
  notice?: string | null;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [amountUsd, setAmountUsd] = useState(expectedAmountUsd !== null ? String(expectedAmountUsd) : "");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [transactionReference, setTransactionReference] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openModal() {
    setError(null);
    setOpen(true);
  }

  function closeModal() {
    if (busy) return;
    setOpen(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError("Select your bank payment confirmation or wire receipt.");
      return;
    }
    if (!amountUsd.trim() || !Number.isFinite(Number(amountUsd)) || !Number.isInteger(Number(amountUsd)) || Number(amountUsd) <= 0) {
      setError("Enter the amount you sent in whole US dollars.");
      return;
    }
    if (!paymentDate) {
      setError("Enter the date of the wire payment.");
      return;
    }
    if (transactionReference.trim().length < 3) {
      setError("Enter the bank transaction reference (at least 3 characters).");
      return;
    }
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append("amountUsd", amountUsd.trim());
      formData.append("paymentDate", paymentDate);
      formData.append("transactionReference", transactionReference.trim());
      formData.append("file", file);
      const response = await fetch("/api/account/pledge/payment-proof", {
        method: "POST",
        body: formData,
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "The payment proof could not be uploaded.");
        return;
      }
      setOpen(false);
      if (fileRef.current) fileRef.current.value = "";
      setFileName(null);
      setTransactionReference("");
      router.refresh();
    } catch {
      setError("The payment proof could not be uploaded. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="step-panel step-panel-green">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-[10px]">STEP 8 · PAYMENT PROOF</p>
            <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Wire payment proof</h2>
          </div>
          <span
            className={`chip border ${
              disabled
                ? "border-white/15 bg-white/[0.03] text-[#9FB3C8]"
                : "border-[#9FD0F2]/40 bg-[#9FD0F2]/10 text-[#CDE7FA]"
            }`}
          >
            {disabled ? "Locked" : "Ready to upload"}
          </span>
        </div>
        <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">
          Send the exact committed amount to the designated account in your commitment letter, quoting the payment
          reference. Then upload your bank receipt here for staff verification.
        </p>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-white/10 bg-[#0A1622]/60 px-3 py-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#8CA3BA]">Expected amount</p>
            <p className="mt-1 text-sm font-semibold text-white">{formatUsd(expectedAmountUsd)}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0A1622]/60 px-3 py-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#8CA3BA]">File types</p>
            <p className="mt-1 text-sm font-semibold text-white">PDF · JPG · PNG</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0A1622]/60 px-3 py-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#8CA3BA]">Max size</p>
            <p className="mt-1 text-sm font-semibold text-white">10 MB</p>
          </div>
        </div>

        <ol className="mt-4 space-y-2 rounded-xl border border-white/10 bg-[#0A1622]/40 p-3">
          {[
            { label: "Send the wire from your bank", done: !disabled, active: false },
            { label: "Upload your receipt and bank reference", done: false, active: !disabled },
            { label: "MIRAI staff verify and complete", done: false, active: false },
          ].map((step, index) => (
            <li key={step.label} className="flex items-center gap-2.5">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                  step.done
                    ? "border-[#136F48]/60 bg-[#136F48]/25 text-[#B6E3C9]"
                    : step.active
                      ? "border-[#9FD0F2]/50 bg-[#9FD0F2]/10 text-[#CDE7FA]"
                      : "border-white/15 text-[#8CA3BA]"
                }`}
              >
                {step.done ? (
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" className="h-3 w-3" aria-hidden="true">
                    <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  index + 1
                )}
              </span>
              <span className={`text-xs ${step.done ? "text-[#B6E3C9]" : step.active ? "text-white" : "text-[#9FB3C8]"}`}>
                {step.label}
              </span>
            </li>
          ))}
        </ol>

        {notice && (
          <p className="mt-4 rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
            {notice}
          </p>
        )}

        {disabled ? (
          <div className="mt-4 rounded-xl border border-white/10 bg-[#0A1622]/60 p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-[#8CA3BA]">
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-4 w-4" aria-hidden="true">
                  <rect x="4.5" y="9" width="11" height="8" rx="1.5" />
                  <path d="M7 9V6.5a3 3 0 016 0V9" strokeLinecap="round" />
                </svg>
              </span>
              <div>
                <p className="text-sm font-medium text-white">Upload unlocks after your letter</p>
                <p className="mt-1 text-xs leading-5 text-[#9FB3C8]">
                  {disabledReason ?? "Generate your commitment letter and check the designated account before uploading proof."}
                </p>
              </div>
            </div>
            <button type="button" className="btn btn-ghost mt-3 w-full" disabled>
              Upload payment proof
            </button>
          </div>
        ) : (
          <div className="mt-4">
            <button type="button" className="btn btn-gold w-full sm:w-auto" onClick={openModal}>
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4" aria-hidden="true">
                <path d="M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5M4 15.5h12" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Upload payment proof
            </button>
            <p className="mt-2 text-[11px] leading-5 text-[#8CA3BA]">
              Have your receipt ready with the amount sent, payment date and bank transaction reference.
            </p>
          </div>
        )}

        <div className="mt-auto pt-4">
          <p className="text-[11px] leading-5 text-[#8CA3BA]">
            Bank fees and value timing are handled by your bank. Uploading proof does not confirm payment; MIRAI staff
            verify each receipt.
          </p>
        </div>
      </section>

      <BuyerModal
        open={open}
        onClose={closeModal}
        eyebrow="STEP 8 · PAYMENT PROOF"
        title="Upload payment proof"
        subtitle="Enter the wire details shown on your bank receipt, then attach the receipt file."
        maxWidth="max-w-xl"
      >
        <form onSubmit={submit} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/[0.06] px-3.5 py-3">
            <span className="text-xs text-[#E7D3A8]">Amount expected in your commitment letter</span>
            <span className="font-mono text-sm font-semibold text-white">{formatUsd(expectedAmountUsd)}</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="label">Amount sent (USD)</span>
              <input
                className="input"
                type="number"
                min="1"
                step="1"
                required
                value={amountUsd}
                onChange={(event) => setAmountUsd(event.target.value)}
                disabled={busy}
              />
            </label>
            <label className="block">
              <span className="label">Payment date</span>
              <input
                className="input"
                type="date"
                required
                max={new Date().toISOString().slice(0, 10)}
                value={paymentDate}
                onChange={(event) => setPaymentDate(event.target.value)}
                disabled={busy}
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Bank transaction reference</span>
              <input
                className="input"
                required
                minLength={3}
                maxLength={120}
                value={transactionReference}
                onChange={(event) => setTransactionReference(event.target.value)}
                disabled={busy}
                placeholder="Reference printed on your bank receipt"
              />
            </label>
          </div>

          <div>
            <span className="label">Bank receipt or wire confirmation</span>
            <input
              ref={fileRef}
              id="buyer-payment-proof-file"
              className="sr-only"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              disabled={busy}
              onChange={(event) => setFileName(event.target.files?.[0]?.name ?? null)}
            />
            <label
              htmlFor="buyer-payment-proof-file"
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition-colors ${
                fileName
                  ? "border-[#136F48]/50 bg-[#136F48]/10"
                  : "border-white/20 bg-[#0A1622]/60 hover:border-[#C9A45C]/50 hover:bg-[#0A1622]"
              } ${busy ? "pointer-events-none opacity-60" : ""}`}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[#E7D3A8]">
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4" aria-hidden="true">
                  <path d="M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5M4 15.5h12" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="mt-2 text-sm font-medium text-white">
                {fileName ?? "Choose a file or click to browse"}
              </span>
              <span className="mt-1 text-[11px] text-[#8CA3BA]">PDF, JPG or PNG · maximum 10 MB</span>
            </label>
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/5 p-3 text-sm text-[#FFB4B4]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-4">
            <button type="button" className="btn btn-ghost" onClick={closeModal} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn btn-gold" disabled={busy}>
              {busy ? "Uploading..." : "Submit payment proof"}
            </button>
          </div>
        </form>
      </BuyerModal>
    </>
  );
}
