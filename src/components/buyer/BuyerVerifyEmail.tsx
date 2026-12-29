"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

export function BuyerVerifyEmail({ token, enabled }: { token: string; enabled: boolean }) {
  const [state, setState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [devVerifyCode, setDevVerifyCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token || !enabled) return;
    let cancelled = false;
    setState("working");
    fetch("/api/account/email/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        const result = (await response.json()) as { message?: string; error?: string };
        if (cancelled) return;
        if (!response.ok) {
          setState("error");
          setMessage(result.error ?? "This verification link could not be used.");
          return;
        }
        setState("done");
        setMessage(result.message ?? "Your email address is verified.");
      })
      .catch(() => {
        if (!cancelled) {
          setState("error");
          setMessage("Verification could not be completed. Please try again.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, enabled]);

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    setDevVerifyCode(null);
    try {
      const response = await fetch("/api/account/email/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = (await response.json()) as { message?: string; error?: string; devVerifyCode?: string };
      if (!response.ok) {
        setMessage(result.error ?? "A verification code could not be sent.");
        return;
      }
      setCodeSent(true);
      setCode("");
      setDevVerifyCode(result.devVerifyCode ?? null);
      setMessage(result.message ?? "If an unverified account exists, we sent a verification code.");
    } catch {
      setMessage("A verification code could not be sent. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/account/email/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setMessage(result.error ?? "That code could not be verified.");
        return;
      }
      setState("done");
      setMessage(result.message ?? "Your email address is verified.");
    } catch {
      setMessage("Verification could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) {
    return (
      <p className="mt-7 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-4 text-sm leading-6 text-[#E7D3A8]">
        Email verification is disabled until buyer portal configuration is complete.
      </p>
    );
  }

  return (
    <div className="mt-7 space-y-5">
      {token && (
        <div
          role="status"
          className={`rounded-xl border p-4 text-sm leading-6 ${
            state === "error"
              ? "border-[#FF6B6B]/25 bg-[#FF6B6B]/5 text-[#FFB4B4]"
              : state === "done"
                ? "border-[#136F48]/50 bg-[#136F48]/10 text-[#B6E3C9]"
                : "border-white/10 bg-[#0A1622]/50 text-[#9FB3C8]"
          }`}
        >
          {state === "working" && "Verifying your email address..."}
          {(state === "done" || state === "error") && message}
          {state === "idle" && "Verification link"}
        </div>
      )}
      {state === "done" ? (
        <Link href="/account/login?verified=1" className="btn btn-gold w-full">
          Continue to sign in
        </Link>
      ) : (
        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
          <form onSubmit={sendCode} className="space-y-3">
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
            <button className="btn btn-ghost w-full" type="submit" disabled={busy}>
              {busy ? "Sending..." : codeSent ? "Send a new code" : "Send verification code"}
            </button>
          </form>
          {codeSent && (
            <form onSubmit={verifyCode} className="space-y-3">
              <label className="block">
                <span className="label">6-digit verification code</span>
                <input
                  className="input text-center text-lg tracking-[0.35em]"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="000000"
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  disabled={busy}
                />
              </label>
              {devVerifyCode && (
                <p className="text-xs text-[#9FB3C8]">
                  Local development code: <strong className="tracking-widest text-[#E7D3A8]">{devVerifyCode}</strong>
                </p>
              )}
              <button className="btn btn-gold w-full" type="submit" disabled={busy || code.length !== 6}>
                Verify email
              </button>
            </form>
          )}
          {message && !token && (
            <p role="status" className="text-sm text-[#B6E3C9]">{message}</p>
          )}
          {message && token && state === "error" && (
            <p role="alert" className="text-sm text-[#FFB4B4]">{message}</p>
          )}
        </div>
      )}
      <p className="text-center text-xs leading-5 text-[#8CA3BA]">
        Back to{" "}
        <Link className="text-[#E7D3A8] hover:text-white" href="/account/login">
          sign in
        </Link>{" "}
        or{" "}
        <Link className="text-[#E7D3A8] hover:text-white" href="/account/register">
          create an account
        </Link>
        .
      </p>
    </div>
  );
}
