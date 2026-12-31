"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

export function BuyerVerifyEmail({ token, enabled }: { token: string; enabled: boolean }) {
  const [state, setState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(null);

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
          setMessage(result.error ?? "This verification link is invalid or has expired.");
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

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setResendMessage(null);
    setDevVerifyUrl(null);
    try {
      const response = await fetch("/api/account/email/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = (await response.json()) as {
        message?: string;
        error?: string;
        devVerifyUrl?: string;
      };
      if (!response.ok) {
        setResendMessage(result.error ?? "A verification link could not be sent.");
        return;
      }
      setResendMessage(result.message ?? "If an unverified account exists, we sent a new verification link.");
      setDevVerifyUrl(result.devVerifyUrl ?? null);
    } catch {
      setResendMessage("A verification link could not be sent. Please try again.");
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
    <div className="mt-5 space-y-5">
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
          {state === "idle" && "Verification link"}
          {state === "done" && (
            <>
              <strong className="block text-base font-semibold text-white">Email Verified</strong>
              <span>Your email has been verified. You can now sign in.</span>
              <span className="mt-1 block text-xs text-[#B6E3C9]">
                After sign-in, your commitment is ready: read the legal documents, complete or skip KYC, sign your
                reservation agreement and wait for staff review.
              </span>
            </>
          )}
          {state === "error" && message}
        </div>
      )}

      {state === "done" ? (
        <Link href="/account/login?verified=1" className="btn btn-gold w-full">
          Sign In
        </Link>
      ) : (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          {state !== "working" && (
            <>
              <p className="text-sm leading-6 text-[#C6D3E0]">
                {token
                  ? "This link could not be used. Enter your email address to receive a new 24-hour verification link."
                  : "Open the verification link from your email. If it expired, enter your email address to receive a new 24-hour link."}
              </p>
              <form onSubmit={resend} className="space-y-3">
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
                  {busy ? "Sending..." : "Send a new verification link"}
                </button>
              </form>
              {resendMessage && (
                <p role="status" className="text-sm leading-6 text-[#B6E3C9]">
                  {resendMessage}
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
            </>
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
          register
        </Link>
        .
      </p>
    </div>
  );
}
