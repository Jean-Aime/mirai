"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

interface InvitationPreview {
  email: string;
  name: string;
  expiresAt: string;
}

export function BuyerInvitationForm({ enabled }: { enabled: boolean }) {
  const [token, setToken] = useState("");
  const [invitation, setInvitation] = useState<InvitationPreview | null>(null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const params = new URLSearchParams(window.location.hash.slice(1));
    const invitationToken = params.get("token") ?? "";
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
    if (!/^[A-Za-z0-9_-]{43}$/.test(invitationToken)) {
      setError("This invitation link is missing or invalid. Ask the MIRAI team for a new link.");
      return;
    }

    setToken(invitationToken);
    void fetch("/api/account/invitations/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: invitationToken }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = (await response.json()) as InvitationPreview & { error?: string };
        if (!response.ok) throw new Error(result.error ?? "This invitation could not be verified.");
        setInvitation(result);
        setName(result.name);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "This invitation could not be verified.");
        }
      });
    return () => controller.abort();
  }, [enabled]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/account/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, name, password }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Your invitation could not be accepted.");
      setToken("");
      setPassword("");
      setConfirmPassword("");
      setSuccess(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your invitation could not be accepted.");
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) {
    return (
      <p className="mt-7 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-4 text-sm leading-6 text-[#E7D3A8]">
        Buyer invitations are disabled outside local development until email verification and account recovery are implemented.
      </p>
    );
  }

  if (success) {
    return (
      <div className="mt-7 rounded-xl border border-[#136F48]/50 bg-[#136F48]/10 p-5">
        <p className="font-medium text-[#B6E3C9]">Your buyer access is ready.</p>
        <p className="mt-2 text-sm leading-6 text-[#C6D3E0]">
          Sign in with your new password. You will be guided to enable two-factor authentication before opening the portal.
        </p>
        <Link href="/account/login" className="btn btn-gold mt-4 w-full">Continue to sign in</Link>
      </div>
    );
  }

  if (!invitation) {
    return (
      <div className="mt-7 space-y-3">
        {error ? (
          <p role="alert" className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/5 p-4 text-sm leading-6 text-[#FFB4B4]">{error}</p>
        ) : (
          <p className="rounded-xl border border-white/10 bg-[#0A1622]/50 p-4 text-sm text-[#9FB3C8]">Checking your invitation…</p>
        )}
        {error && <p className="text-xs leading-5 text-[#8CA3BA]">For your safety, invitation links are one-time and expire after 48 hours.</p>}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-7 space-y-4">
      <div className="rounded-xl border border-white/10 bg-[#0A1622]/50 p-4 text-sm">
        <p className="text-xs text-[#8CA3BA]">Invitation for</p>
        <p className="mt-1 text-white">{invitation.email}</p>
        <p className="mt-2 text-xs text-[#8CA3BA]">
          Expires {new Date(invitation.expiresAt).toLocaleString()}
        </p>
      </div>
      <label className="block">
        <span className="label">Full name</span>
        <input className="input" autoComplete="name" required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} disabled={busy} />
      </label>
      <label className="block">
        <span className="label">Create password</span>
        <input className="input" type="password" autoComplete="new-password" required minLength={12} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} />
        <span className="mt-1 block text-xs text-[#8CA3BA]">Use 12 to 72 characters.</span>
      </label>
      <label className="block">
        <span className="label">Confirm password</span>
        <input className="input" type="password" autoComplete="new-password" required minLength={12} maxLength={72} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} disabled={busy} />
      </label>
      {error && <p role="alert" className="text-sm text-[#FFB4B4]">{error}</p>}
      <button className="btn btn-gold w-full" type="submit" disabled={busy}>
        {busy ? "Creating secure access…" : "Accept invitation"}
      </button>
    </form>
  );
}
