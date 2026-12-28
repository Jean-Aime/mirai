"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function BuyerProfileForm({
  name,
  email,
  phone,
  country,
}: {
  name: string;
  email: string;
  phone: string | null;
  country: string | null;
}) {
  const router = useRouter();
  const [formName, setFormName] = useState(name);
  const [formPhone, setFormPhone] = useState(phone ?? "");
  const [formCountry, setFormCountry] = useState(country ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: formName, phone: formPhone, country: formCountry }),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "Profile could not be updated.");
        return;
      }
      setMessage(result.message ?? "Profile updated.");
      router.refresh();
    } catch {
      setError("Profile could not be updated. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-white/10 bg-[#0D1D2B] p-5 sm:p-6">
      <label className="block"><span className="label">Full name</span><input className="input" minLength={2} maxLength={100} required value={formName} onChange={(event) => setFormName(event.target.value)} disabled={busy} /></label>
      <label className="block"><span className="label">Email</span><input className="input opacity-70" type="email" value={email} readOnly /><span className="mt-1 block text-xs text-[#8CA3BA]">Contact MIRAI staff if you need to change your email.</span></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block"><span className="label">Phone</span><input className="input" type="tel" maxLength={40} value={formPhone} onChange={(event) => setFormPhone(event.target.value)} disabled={busy} /></label>
        <label className="block"><span className="label">Country</span><input className="input" maxLength={80} value={formCountry} onChange={(event) => setFormCountry(event.target.value)} disabled={busy} /></label>
      </div>
      {error && <p role="alert" className="text-sm text-[#FFB4B4]">{error}</p>}
      {message && <p role="status" className="text-sm text-[#B6E3C9]">{message}</p>}
      <button className="btn btn-gold" type="submit" disabled={busy}>{busy ? "Saving..." : "Save profile"}</button>
    </form>
  );
}
