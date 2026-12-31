"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { REFERRAL_SOURCES } from "@/lib/buyer-workflow";

export interface RegisterResidenceOption {
  id: string;
  label: string;
  priceUsd: number;
}

function money(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);
}

export function BuyerRegisterForm({
  enabled,
  configIssues,
  residences,
}: {
  enabled: boolean;
  configIssues: string[];
  residences: RegisterResidenceOption[];
}) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("");
  const [residenceId, setResidenceId] = useState("");
  const [source, setSource] = useState("");
  const [sourceOther, setSourceOther] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(null);

  const selectedResidence = residences.find((item) => item.id === residenceId) ?? null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!enabled) return;
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/account/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          email,
          phone,
          country,
          residenceId,
          source,
          sourceOther: source === "OTHER" ? sourceOther : "",
          password,
          confirmPassword: confirm,
        }),
      });
      const result = (await response.json()) as {
        error?: string;
        message?: string;
        devVerifyUrl?: string;
      };
      if (!response.ok) {
        setError(result.error ?? "Registration could not be completed.");
        return;
      }
      setSubmittedEmail(email.trim().toLowerCase());
      setNotice(result.message ?? "Check your email for the verification link.");
      setDevVerifyUrl(result.devVerifyUrl ?? null);
      setPassword("");
      setConfirm("");
    } catch {
      setError("Registration could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!submittedEmail) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setDevVerifyUrl(null);
    try {
      const response = await fetch("/api/account/email/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: submittedEmail }),
      });
      const result = (await response.json()) as {
        error?: string;
        message?: string;
        devVerifyUrl?: string;
      };
      if (!response.ok) {
        setError(result.error ?? "A new verification link could not be sent.");
        return;
      }
      setNotice(result.message ?? "If an unverified account exists, we sent a new verification link.");
      setDevVerifyUrl(result.devVerifyUrl ?? null);
    } catch {
      setError("A new verification link could not be sent. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) {
    return (
      <>
        <p className="eyebrow">MIRAI BUYER PORTAL</p>
        <h1 className="display mt-1.5 text-2xl text-white sm:text-3xl">Register your interest</h1>
        <div className="mt-7 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-4 text-sm leading-6 text-[#E7D3A8]">
          <p className="font-medium">Registration is unavailable until configuration is complete.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
            {(configIssues.length ? configIssues : ["Registration is not enabled in this environment."]).map(
              (issue) => (
                <li key={issue}>{issue}</li>
              )
            )}
          </ul>
        </div>
      </>
    );
  }

  if (submittedEmail) {
    return (
      <>
        <p className="eyebrow">EMAIL VERIFICATION</p>
        <h1 className="display mt-1.5 text-2xl text-white sm:text-3xl">Check your email</h1>
        <section className="mt-4 space-y-4 rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <p className="text-sm leading-6 text-[#C6D3E0]">
            We sent a verification link to <span className="font-medium text-white">{submittedEmail}</span>. Open the
            link within 24 hours. After verification, sign in to the buyer portal where your commitment is ready, then
            read the legal documents, complete the KYC step, sign your reservation agreement and upload payment proof
            after staff approval.
          </p>
          {notice && (
            <p role="status" className="rounded-xl border border-[#136F48]/50 bg-[#136F48]/10 p-3 text-sm text-[#B6E3C9]">
              {notice}
            </p>
          )}
          {devVerifyUrl && (
            <p className="break-all text-xs text-[#9FB3C8]">
              Local development verification link:{" "}
              <Link href={devVerifyUrl} className="text-[#E7D3A8] underline hover:text-white">
                {devVerifyUrl}
              </Link>
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-[#FFB4B4]">
              {error}
            </p>
          )}
          <button type="button" className="btn btn-gold w-full" onClick={() => void resend()} disabled={busy}>
            {busy ? "Sending..." : "Send a new verification link"}
          </button>
          <p className="text-center text-xs leading-5 text-[#8CA3BA]">
            Wrong email?{" "}
            <button
              type="button"
              className="text-[#E7D3A8] underline hover:text-white"
              onClick={() => {
                setSubmittedEmail(null);
                setNotice(null);
                setDevVerifyUrl(null);
                setError(null);
              }}
            >
              Edit registration
            </button>{" "}
            or{" "}
            <Link href="/account/login" className="text-[#E7D3A8] hover:text-white">
              sign in
            </Link>
            .
          </p>
        </section>
      </>
    );
  }

  return (
    <>
      <p className="eyebrow">MIRAI BUYER PORTAL</p>
      <h1 className="display mt-1.5 text-2xl text-white sm:text-3xl">Register your interest</h1>
      <p className="mt-1.5 text-sm leading-6 text-[#9FB3C8]">
        All fields are required. Choose an available residence. The amount shown for that residence is your committed
        amount and can be changed before staff approval.
      </p>
      <form onSubmit={onSubmit} className="mt-5 space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">First name *</span>
            <input className="input" autoComplete="given-name" required maxLength={60} value={firstName} onChange={(e) => setFirstName(e.target.value)} disabled={busy} />
          </label>
          <label className="block">
            <span className="label">Last name *</span>
            <input className="input" autoComplete="family-name" required maxLength={60} value={lastName} onChange={(e) => setLastName(e.target.value)} disabled={busy} />
          </label>
          <label className="block">
            <span className="label">Email address *</span>
            <input className="input" type="email" autoComplete="email" required maxLength={160} value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
          </label>
          <label className="block">
            <span className="label">Phone number *</span>
            <input className="input" type="tel" autoComplete="tel" required minLength={5} maxLength={40} placeholder="+250 7xx..." value={phone} onChange={(e) => setPhone(e.target.value)} disabled={busy} />
          </label>
          <label className="block">
            <span className="label">Country of residence *</span>
            <input className="input" autoComplete="country-name" required minLength={2} maxLength={80} value={country} onChange={(e) => setCountry(e.target.value)} disabled={busy} />
          </label>
          <label className="block">
            <span className="label">Residence of interest *</span>
            <select className="input" required value={residenceId} onChange={(e) => setResidenceId(e.target.value)} disabled={busy}>
              <option value="">Choose an available residence</option>
              {residences.map((residence) => (
                <option key={residence.id} value={residence.id}>
                  {residence.id} — {residence.label} — {money(residence.priceUsd)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {residenceId && selectedResidence && (
          <div className="rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-3 text-sm text-[#E7D3A8]">
            Committed amount for {selectedResidence.id}: <strong>{money(selectedResidence.priceUsd)} USD</strong>. You
            can change the residence (and amount) before staff approval.
          </div>
        )}
        {residences.length === 0 && (
          <p className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/5 p-3 text-sm text-[#FFB4B4]">
            No residence is currently available for online registration. Please contact the MIRAI team.
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">How did you hear about us? *</span>
            <select className="input" required value={source} onChange={(e) => setSource(e.target.value)} disabled={busy}>
              <option value="">Select one</option>
              {REFERRAL_SOURCES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          {source === "OTHER" && (
            <label className="block">
              <span className="label">Tell us more *</span>
              <input className="input" required maxLength={120} value={sourceOther} onChange={(e) => setSourceOther(e.target.value)} disabled={busy} />
            </label>
          )}
          <label className="block">
            <span className="label">Password *</span>
            <input className="input" type="password" autoComplete="new-password" required minLength={12} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} />
            <span className="mt-1 block text-[11px] leading-4 text-[#8CA3BA]">
              At least 12 characters with an uppercase letter, a lowercase letter, a number and a special character.
            </span>
          </label>
          <label className="block">
            <span className="label">Confirm password *</span>
            <input className="input" type="password" autoComplete="new-password" required minLength={12} maxLength={72} value={confirm} onChange={(e) => setConfirm(e.target.value)} disabled={busy} />
          </label>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/5 p-3 text-sm text-[#FFB4B4]">
            {error}
          </p>
        )}
        <button className="btn btn-gold w-full" type="submit" disabled={busy || residences.length === 0}>
          {busy ? "Submitting..." : "Submit registration"}
        </button>
        <p className="text-xs leading-5 text-[#8CA3BA]">
          Submitting this form expresses your intent to proceed. It is not a final commitment: you must verify your
          email, read the legal documents, complete the KYC step, sign your reservation agreement, and receive staff
          approval before sending any wire payment. No residence is reserved by registering.{" "}
          <Link href="/privacy" className="text-[#E7D3A8] hover:text-white">
            Privacy
          </Link>
        </p>
        <p className="text-center text-sm text-[#9FB3C8]">
          Already registered?{" "}
          <Link className="text-[#E7D3A8] hover:text-white" href="/account/login">
            Sign in
          </Link>
        </p>
      </form>
    </>
  );
}
