"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

export function BuyerResetPasswordForm({ token, enabled }: { token: string; enabled: boolean }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/account/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "The password could not be reset.");
        return;
      }
      setDone(true);
      setMessage(result.message ?? "Your password was reset. Sign in with the new password.");
      setPassword("");
      setConfirm("");
    } catch {
      setError("The password could not be reset. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) {
    return (
      <p className="mt-7 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-4 text-sm leading-6 text-[#E7D3A8]">
        Password recovery is disabled until configuration is complete.
      </p>
    );
  }

  if (!token) {
    return (
      <div className="mt-7 space-y-4">
        <p className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/5 p-4 text-sm text-[#FFB4B4]">
          This reset link is missing a token. Request a new link.
        </p>
        <Link href="/account/forgot-password" className="btn btn-gold w-full">
          Request a new reset link
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="mt-7 space-y-4">
        <p role="status" className="rounded-xl border border-[#136F48]/50 bg-[#136F48]/10 p-4 text-sm text-[#B6E3C9]">
          {message}
        </p>
        <Link href="/account/login" className="btn btn-gold w-full">
          Continue to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-7 space-y-4">
      <label className="block">
        <span className="label">New password</span>
        <input className="input" type="password" autoComplete="new-password" required minLength={12} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} />
        <span className="mt-1 block text-xs text-[#8CA3BA]">At least 12 characters with an uppercase letter, a lowercase letter, a number and a special character.</span>
      </label>
      <label className="block">
        <span className="label">Confirm new password</span>
        <input className="input" type="password" autoComplete="new-password" required minLength={12} maxLength={72} value={confirm} onChange={(event) => setConfirm(event.target.value)} disabled={busy} />
      </label>
      {error && <p role="alert" className="text-sm text-[#FFB4B4]">{error}</p>}
      <button className="btn btn-gold w-full" type="submit" disabled={busy}>
        {busy ? "Saving..." : "Set new password"}
      </button>
      <p className="text-center text-xs leading-5 text-[#8CA3BA]">Resetting your password signs out existing buyer sessions.</p>
    </form>
  );
}
