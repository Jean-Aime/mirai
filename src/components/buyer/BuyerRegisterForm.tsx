"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

export function BuyerRegisterForm({ enabled, configIssues }: { enabled: boolean; configIssues: string[] }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [devVerifyCode, setDevVerifyCode] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmittedEmail(null);
    setDevVerifyCode(null);
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/account/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, country, password }),
      });
      const result = (await response.json()) as {
        error?: string;
        devVerifyCode?: string;
      };
      if (!response.ok) {
        setError(result.error ?? "Registration could not be completed.");
        return;
      }
      setSubmittedEmail(email.trim().toLowerCase());
      setDevVerifyCode(result.devVerifyCode ?? null);
      setPassword("");
      setConfirm("");
    } catch {
      setError("Registration could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const response = await fetch("/api/account/email/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: submittedEmail, code: verificationCode }),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "That code could not be verified. Check it and try again.");
        return;
      }
      setEmailVerified(true);
      setError(null);
    } catch {
      setError("Verification could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    if (!submittedEmail) return;
    setError(null);
    setBusy(true);
    try {
      const response = await fetch("/api/account/email/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: submittedEmail }),
      });
      const result = (await response.json()) as {
        error?: string;
        devVerifyCode?: string;
      };
      if (!response.ok) {
        setError(result.error ?? "A new code could not be sent. Please try again.");
        return;
      }
      setDevVerifyCode(result.devVerifyCode ?? null);
      setVerificationCode("");
    } catch {
      setError("A new code could not be sent. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) {
    return (
      <>
        <p className="eyebrow">MIRAI ACCOUNT</p>
        <h1 className="display mt-1.5 text-2xl text-white sm:text-3xl">Create your account</h1>
        <p className="mt-1.5 hidden text-sm leading-5 text-[#9FB3C8] sm:block">
          Verify your email, complete your profile and track your case online.
        </p>
        <div className="mt-7 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-4 text-sm leading-6 text-[#E7D3A8]">
          <p className="font-medium">Registration is unavailable until configuration is complete.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
            {configIssues.length ? (
              configIssues.map((issue) => <li key={issue}>{issue}</li>)
            ) : (
              <li>Registration is not enabled in this environment.</li>
            )}
          </ul>
        </div>
      </>
    );
  }

  return (
    <>
      <p className="eyebrow">{submittedEmail ? "EMAIL VERIFICATION" : "MIRAI ACCOUNT"}</p>
      <h1 className="display mt-1.5 text-2xl text-white sm:text-3xl">
        {submittedEmail ? (emailVerified ? "Email verified" : "Verify your email") : "Create your account"}
      </h1>
      {!submittedEmail && (
        <p className="mt-1.5 hidden text-sm leading-5 text-[#9FB3C8] sm:block">
          Verify your email, complete your profile and track your case online.
        </p>
      )}
      {submittedEmail ? (
        emailVerified ? (
          <section className="mt-4 space-y-4 rounded-2xl border border-[#136F48]/50 bg-[#136F48]/10 p-4">
            <p className="text-sm leading-6 text-[#B6E3C9]">
              Your email is verified. You can now sign in to your account.
            </p>
            <Link className="btn btn-gold w-full" href="/account/login?verified=1">
              Sign in
            </Link>
          </section>
        ) : (
          <section className="mt-4 space-y-3 rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
            <p className="text-sm text-[#C6D3E0]">
              Enter the 6-digit code sent to <span className="font-medium text-white">{submittedEmail}</span>.
            </p>
            <form onSubmit={verifyEmail} className="space-y-3">
              <label className="block">
                <span className="label">Verification code</span>
                <input
                  className="input text-center text-lg tracking-[0.35em]"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="000000"
                  required
                  value={verificationCode}
                  onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  disabled={busy}
                />
              </label>
              {devVerifyCode && (
                <p className="text-xs text-[#9FB3C8]">
                  Local development code: <strong className="tracking-widest text-[#E7D3A8]">{devVerifyCode}</strong>
                </p>
              )}
              {error && <p role="alert" className="text-sm text-[#FFB4B4]">{error}</p>}
              <button className="btn btn-gold w-full" type="submit" disabled={busy || verificationCode.length !== 6}>
                {busy ? "Verifying..." : "Verify email"}
              </button>
            </form>
            <button className="w-full py-2 text-sm text-[#E7D3A8] hover:text-white" type="button" onClick={resendCode} disabled={busy}>
              {busy ? "Please wait..." : "Send a new code"}
            </button>
          </section>
        )
      ) : (
    <form onSubmit={onSubmit} className="mt-4 space-y-3" noValidate>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label !mb-1 !text-[10px] !leading-4 !tracking-[0.06em] sm:!text-[11px] sm:!tracking-[0.12em]">Full name</span>
          <input className="input" autoComplete="name" placeholder="Your full name" required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} disabled={busy} />
        </label>
        <label className="block">
          <span className="label !mb-1 !text-[10px] !leading-4 !tracking-[0.06em] sm:!text-[11px] sm:!tracking-[0.12em]">Email</span>
          <input className="input" type="email" autoComplete="email" placeholder="name@site.com" required maxLength={160} value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy} />
        </label>
        <label className="block">
          <span className="label !mb-1 !text-[10px] !leading-4 !tracking-[0.06em] sm:!text-[11px] sm:!tracking-[0.12em]">Phone · optional</span>
          <input className="input" type="tel" autoComplete="tel" placeholder="+250 7xx..." maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} disabled={busy} />
        </label>
        <label className="block">
          <span className="label !mb-1 !text-[10px] !leading-4 !tracking-[0.06em] sm:!text-[11px] sm:!tracking-[0.12em]">Country · optional</span>
          <input className="input" autoComplete="country-name" placeholder="Rwanda" maxLength={80} value={country} onChange={(event) => setCountry(event.target.value)} disabled={busy} />
        </label>
        <label className="block">
          <span className="label !mb-1 !text-[10px] !leading-4 !tracking-[0.06em] sm:!text-[11px] sm:!tracking-[0.12em]">Password</span>
          <input className="input" type="password" autoComplete="new-password" placeholder="12+ characters" required minLength={12} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} />
        </label>
        <label className="block">
          <span className="label !mb-1 !text-[10px] !leading-4 !tracking-[0.06em] sm:!text-[11px] sm:!tracking-[0.12em]">Confirm password</span>
          <input className="input" type="password" autoComplete="new-password" placeholder="Re-enter" required minLength={12} maxLength={72} value={confirm} onChange={(event) => setConfirm(event.target.value)} disabled={busy} />
        </label>
      </div>
      <p className="text-[10px] leading-4 text-[#8CA3BA] sm:text-[11px]">
        Verify your email before signing in. Passwords must be 12–72 characters with at least one letter and one number.
      </p>
      {error && (
        <p role="alert" className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/5 p-3 text-sm text-[#FFB4B4]">
          {error}
        </p>
      )}
      <button className="btn btn-gold w-full" type="submit" disabled={busy}>
        {busy ? "Creating account..." : "Create account"}
      </button>
      <p className="text-center text-[10px] leading-4 text-[#8CA3BA] sm:text-[11px]">
        Registration starts a draft case; it does not verify identity, reserve a home, approve a purchase or transfer ownership.{" "}
        <Link href="/privacy" className="text-[#E7D3A8] hover:text-white">Privacy</Link>
      </p>
      <p className="text-center text-sm text-[#9FB3C8]">
        Already registered?{" "}
        <Link className="text-[#E7D3A8] hover:text-white" href="/account/login">
          Sign in
        </Link>
      </p>
    </form>
      )}
    </>
  );
}
