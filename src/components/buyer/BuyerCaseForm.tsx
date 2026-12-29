"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function BuyerCaseForm({
  initialName,
  initialPhone,
  initialCountry,
  initialResidenceId,
  residences,
  canEdit,
  canSubmit,
}: {
  initialName: string;
  initialPhone: string;
  initialCountry: string;
  initialResidenceId: string;
  residences: { id: string; label: string }[];
  canEdit: boolean;
  canSubmit: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [country, setCountry] = useState(initialCountry);
  const [residenceId, setResidenceId] = useState(initialResidenceId);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(submit: boolean) {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch("/api/account/case", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone: phone.trim() || null,
          country: country.trim() || null,
          residenceId: residenceId || null,
          ...(submit ? { submit: true } : {}),
        }),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "Your profile could not be saved.");
        return;
      }
      setMessage(result.message ?? "Saved.");
      router.refresh();
    } catch {
      setError("Your profile could not be saved. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(false);
  }

  if (!canEdit) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#0A1622]/60 p-4 text-sm leading-6 text-[#9FB3C8]">
        This case is closed, so the profile and residence interest are read-only. Contact the MIRAI team if you need help.
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="block">
        <span className="label">Full name</span>
        <input className="input" required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} disabled={busy} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">Phone</span>
          <input className="input" type="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} disabled={busy} />
        </label>
        <label className="block">
          <span className="label">Country</span>
          <input className="input" maxLength={80} value={country} onChange={(event) => setCountry(event.target.value)} disabled={busy} />
        </label>
      </div>
      <label className="block">
        <span className="label">Residence of interest (optional)</span>
        <select className="input" value={residenceId} onChange={(event) => setResidenceId(event.target.value)} disabled={busy}>
          <option value="">No residence selected yet</option>
          {residences.map((residence) => (
            <option key={residence.id} value={residence.id}>
              {residence.label}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-xs leading-5 text-[#8CA3BA]">
          Interest is not a reservation. Staff confirm availability and the next step.
        </span>
      </label>
      {error && <p role="alert" className="text-sm text-[#FFB4B4]">{error}</p>}
      {message && <p role="status" className="text-sm text-[#B6E3C9]">{message}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-ghost" type="submit" disabled={busy}>
          {busy ? "Saving..." : "Save profile"}
        </button>
        {canSubmit && (
          <button className="btn btn-gold" type="button" disabled={busy} onClick={() => void save(true)}>
            {busy ? "Submitting..." : "Save and submit case"}
          </button>
        )}
      </div>
      {canSubmit && (
        <p className="text-xs leading-5 text-[#8CA3BA]">
          Submitting sends your profile to the MIRAI team for review. No meeting, viewing or document signing is required.
        </p>
      )}
    </form>
  );
}
