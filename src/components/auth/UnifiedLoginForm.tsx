"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSession, signIn } from "next-auth/react";

export function UnifiedLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await signIn("credentials", {
        email: email.trim(),
        password,
        redirect: false,
      });

      if (!result || result.error) {
        setError("Sign-in failed. Check your email and password.");
        return;
      }

      const session = await getSession();
      if (session?.user?.accountType === "STAFF") {
        const nextParam = searchParams.get("next");
        const nextPath =
          nextParam === "/admin" ||
          (nextParam?.startsWith("/admin/") && !nextParam.includes("\\"))
            ? nextParam
            : "/admin";
        router.push(nextPath);
      } else if (session?.user?.accountType === "BUYER" && session.user.buyerEmailVerified) {
        router.push("/account");
      } else {
        setError("Sign-in could not be completed. Please try again.");
        return;
      }
      router.refresh();
    } catch {
      setError("Sign-in could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <p className="eyebrow hidden sm:block">MIRAI ACCOUNT</p>
      <h1 className="display mt-0 text-2xl text-white sm:mt-1.5 sm:text-3xl">Sign in</h1>
      <p className="mt-1.5 hidden text-sm leading-5 text-[#9FB3C8] sm:block">
        Enter your account credentials to continue.
      </p>

      {searchParams.get("verified") === "1" && (
        <div role="status" className="mt-3 rounded-xl border border-[#136F48]/50 bg-[#136F48]/10 px-4 py-3 text-sm text-[#B6E3C9]">
          Your email address is verified. Sign in to continue.
        </div>
      )}
      {searchParams.get("verify") === "1" && (
        <div role="alert" className="mt-3 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 px-4 py-3 text-sm text-[#E7D3A8]">
          Verify your email before signing in.{" "}
          <Link href="/account/verify-email" className="underline">Request a verification code</Link>.
        </div>
      )}
      {searchParams.get("enabled") === "1" && (
        <div role="status" className="mt-3 rounded-xl border border-[#136F48]/50 bg-[#136F48]/10 px-4 py-3 text-sm text-[#B6E3C9]">
          Security setup is complete. Sign in to continue.
        </div>
      )}

      <form id="account-login-form" onSubmit={onSubmit} className="mt-2 space-y-2 sm:mt-4 sm:space-y-3">
        <label className="block">
          <span className="label">Email</span>
          <input
            className="input"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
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
            placeholder="Enter your password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
          />
        </label>
        {error && <p role="alert" className="text-sm text-[#FFB4B4]">{error}</p>}
        <button className="btn btn-gold w-full" type="submit" disabled={busy}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>

      <div className="mt-3 flex flex-wrap justify-center gap-x-2 gap-y-1 text-center text-xs leading-5 text-[#9FB3C8] sm:mt-4">
        <Link className="text-[#E7D3A8] hover:text-white" href="/account/register">Create an account</Link>
        <span aria-hidden="true">·</span>
        <Link className="text-[#E7D3A8] hover:text-white" href="/account/forgot-password">Forgot password?</Link>
        <span aria-hidden="true">·</span>
        <Link className="text-[#E7D3A8] hover:text-white" href="/account/verify-email">Resend verification</Link>
      </div>
    </section>
  );
}
