"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const nextPath = nextParam && nextParam.startsWith("/admin") && !nextParam.startsWith("/admin/login") ? nextParam : "/admin";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    try {
      const result = await signIn("credentials", {
        email: email.trim(),
        password,
        redirect: false,
      });
      if (!result || result.error) {
        setError("Email or password is incorrect, or the account is inactive.");
        return;
      }
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card w-full max-w-md p-8 shadow-2xl">
      <div className="mb-8 flex items-center gap-3">
        <span className="display text-[22px] tracking-[0.26em] text-[#C9A45C]">ALMASI</span>
        <span className="rounded border border-white/15 px-1.5 py-0.5 font-mono text-[9px] tracking-[0.18em] text-[#8CA3BA]">
          ADMIN
        </span>
      </div>

      <h1 className="display text-3xl text-white">Sign in</h1>
      <p className="mt-2 text-sm leading-relaxed text-[#8CA3BA]">
        Admin &amp; sales portal. Access is invite-only — accounts are created by a Super Admin.
      </p>

      <form onSubmit={onSubmit} className="mt-7 space-y-4" noValidate>
        <div>
          <label htmlFor="login-email" className="label">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            className="input"
            placeholder="you@almasiresidence.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={busy}
            required
          />
        </div>
        <div>
          <label htmlFor="login-password" className="label">
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            className="input"
            placeholder="••••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy}
            required
          />
        </div>

        {error && (
          <div className="rounded-xl border border-[#C82829]/50 bg-[#C82829]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#FFB4B4]">
            {error}
          </div>
        )}

        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? "Signing in…" : "Sign in to admin"}
        </button>
      </form>

      <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-5 text-xs text-[#8CA3BA]">
        <Link href="/" className="transition-colors hover:text-white">
          ← Back to the website
        </Link>
        <span>Protected area</span>
      </div>
    </div>
  );
}
