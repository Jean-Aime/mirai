"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";

export function BuyerLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await signIn("buyer-credentials", {
        email: email.trim(),
        password,
        twoFactorCode,
        redirect: false,
      });
      if (!result || result.error) {
        setError("Sign-in details or authentication code are incorrect.");
        return;
      }
      router.push("/account");
      router.refresh();
    } catch {
      setError("Sign-in could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-7 space-y-4">
      {searchParams.get("enabled") === "1" && (
        <div className="rounded-xl border border-[#136F48]/50 bg-[#136F48]/10 px-4 py-3 text-sm text-[#B6E3C9]">
          Two-factor authentication is ready. Sign in with an authenticator or recovery code.
        </div>
      )}
      <label className="block">
        <span className="label">Email</span>
        <input
          className="input"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={busy}
        />
      </label>
      <label className="block">
        <span className="label">Password</span>
        <input
          className="input"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={busy}
        />
      </label>
      <label className="block">
        <span className="label">Authenticator or recovery code</span>
        <input
          className="input"
          type="text"
          autoComplete="one-time-code"
          placeholder="6-digit code or recovery code"
          value={twoFactorCode}
          onChange={(event) => setTwoFactorCode(event.target.value)}
          disabled={busy}
        />
        <span className="mt-1 block text-xs text-[#8CA3BA]">
          Required after two-factor authentication is enabled.
        </span>
      </label>
      {error && <p role="alert" className="text-sm text-[#FFB4B4]">{error}</p>}
      <button className="btn btn-gold w-full" type="submit" disabled={busy}>
        {busy ? "Signing in..." : "Sign in"}
      </button>
      <p className="text-center text-sm text-[#9FB3C8]">
        Portal access is invitation-only.{" "}
        <Link className="text-[#E7D3A8] hover:text-white" href="/enquire">Send an enquiry</Link>
      </p>
    </form>
  );
}
