"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function BuyerProfileForm({
  initialFirstName,
  initialLastName,
  initialPhone,
  initialCountry,
}: {
  initialFirstName: string;
  initialLastName: string;
  initialPhone: string;
  initialCountry: string;
}) {
  const router = useRouter();
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [phone, setPhone] = useState(initialPhone);
  const [country, setCountry] = useState(initialCountry);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName, lastName, phone, country }),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "Your profile could not be updated.");
        return;
      }
      setMessage(result.message ?? "Profile updated.");
      router.refresh();
    } catch {
      setError("Your profile could not be updated. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">First name</span>
          <input className="input" autoComplete="given-name" required maxLength={60} value={firstName} onChange={(event) => setFirstName(event.target.value)} disabled={busy} />
        </label>
        <label className="block">
          <span className="label">Last name</span>
          <input className="input" autoComplete="family-name" required maxLength={60} value={lastName} onChange={(event) => setLastName(event.target.value)} disabled={busy} />
        </label>
        <label className="block">
          <span className="label">Phone number</span>
          <input className="input" type="tel" autoComplete="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} disabled={busy} />
        </label>
        <label className="block">
          <span className="label">Country of residence</span>
          <input className="input" autoComplete="country-name" maxLength={80} value={country} onChange={(event) => setCountry(event.target.value)} disabled={busy} />
        </label>
      </div>
      <p className="text-xs leading-5 text-[#8CA3BA]">
        Your name is also confirmed when you sign the reservation agreement and when you complete the commitment-letter
        form. Check the legal spelling carefully.
      </p>
      {error && (
        <p role="alert" className="text-sm text-[#FFB4B4]">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-[#B6E3C9]">
          {message}
        </p>
      )}
      <button type="submit" className="btn btn-gold" disabled={busy}>
        {busy ? "Saving..." : "Save profile"}
      </button>
    </form>
  );
}
