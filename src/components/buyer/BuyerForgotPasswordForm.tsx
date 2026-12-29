"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

export function BuyerForgotPasswordForm({ enabled, configIssues }: { enabled: boolean; configIssues: string[] }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    setDevResetUrl(null);
    try {
      const response = await fetch("/api/account/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = (await response.json()) as {
        message?: string;
        error?: string;
        devResetUrl?: string;
      };
      if (!response.ok) {
        setError(result.error ?? "The reset email could not be sent.");
        return;
      }
      setMessage(result.message ?? "Check your inbox for a reset link.");
      setDevResetUrl(result.devResetUrl ?? null);
    } catch {
      setError("The reset email could not be sent. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) {
    return (
      <p className="mt-7 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-4 text-sm leading-6 text-[#E7D3A8]">
        Password recovery is disabled until configuration is complete.
        {configIssues.length > 0 && <span className="mt-2 block text-xs">{configIssues.join(" ")}</span>}
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-7 space-y-4">
      <label className="block">
        <span className="label">Email</span>
        <input className="input" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy} />
      </label>
      {message && (
        <p role="status" className="rounded-xl border border-[#136F48]/50 bg-[#136F48]/10 p-3 text-sm text-[#B6E3C9]">
          {message}
          {devResetUrl && (
            <>
              {" "}
              <Link className="underline" href={devResetUrl}>
                Open local reset link
              </Link>
            </>
          )}
        </p>
      )}
      {error && <p role="alert" className="text-sm text-[#FFB4B4]">{error}</p>}
      <button className="btn btn-gold w-full" type="submit" disabled={busy}>
        {busy ? "Sending..." : "Send reset link"}
      </button>
      <p className="text-center text-sm text-[#9FB3C8]">
        <Link className="text-[#E7D3A8] hover:text-white" href="/account/login">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
