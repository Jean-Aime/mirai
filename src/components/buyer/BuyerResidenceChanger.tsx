"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export interface ResidenceOption {
  id: string;
  label: string;
  priceUsd: number;
}

function money(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);
}

export function BuyerResidenceChanger({
  currentResidenceId,
  residences,
  canChange,
  locked,
  signedNotice,
}: {
  currentResidenceId: string | null;
  residences: ResidenceOption[];
  canChange: boolean;
  locked: boolean;
  signedNotice: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [residenceId, setResidenceId] = useState(currentResidenceId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/account/pledge/residence", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ residenceId }),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "The residence could not be updated.");
        return;
      }
      setMessage(result.message ?? "Residence updated.");
      setOpen(false);
      router.refresh();
    } catch {
      setError("The residence could not be updated. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (locked) {
    return (
      <p className="text-[11px] leading-4 text-[#8CA3BA]">
        Your commitment has been approved. The amount and residence can no longer be changed online.
      </p>
    );
  }
  if (!canChange) return null;

  if (!open) {
    return (
      <div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            setResidenceId(currentResidenceId ?? "");
            setError(null);
            setOpen(true);
          }}
        >
          CHANGE
        </button>
        {message && (
          <p role="status" className="mt-2 text-xs leading-5 text-[#B6E3C9]">
            {message}
          </p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-3 w-full space-y-2 rounded-xl border border-white/10 bg-[#0A1622]/60 p-3">
      <label className="block">
        <span className="label">Change residence</span>
        <select
          className="input"
          value={residenceId}
          onChange={(event) => setResidenceId(event.target.value)}
          disabled={busy}
          required
        >
          <option value="">Select an available residence</option>
          {residences.map((residence) => (
            <option key={residence.id} value={residence.id}>
              {residence.id} — {residence.label} — {money(residence.priceUsd)}
            </option>
          ))}
        </select>
      </label>
      {signedNotice && (
        <p className="rounded-lg border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-2 text-[11px] leading-5 text-[#E7D3A8]">
          Your agreement is already signed. Changing the residence updates the amount and returns your application to
          the agreement step so you can sign the updated agreement again.
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-[#FFB4B4]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-gold btn-sm" disabled={busy || !residenceId}>
          {busy ? "Updating..." : "UPDATE"}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)} disabled={busy}>
          CANCEL
        </button>
      </div>
    </form>
  );
}
