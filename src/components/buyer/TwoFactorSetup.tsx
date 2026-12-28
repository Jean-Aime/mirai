"use client";

import { useEffect, useState, type FormEvent } from "react";
import { signOut } from "next-auth/react";

type SetupPayload = { qrCodeDataUrl: string; secret: string; accountLabel: string };

export function TwoFactorSetup() {
  const [setup, setSetup] = useState<SetupPayload | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/account/two-factor/setup", { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as SetupPayload & { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not start two-factor setup.");
        setSetup(result);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not start setup."));
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/account/two-factor/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const result = (await response.json()) as { recoveryCodes?: string[]; error?: string };
      if (!response.ok || !result.recoveryCodes) {
        setError(result.error ?? "That code could not be verified.");
        return;
      }
      setCodes(result.recoveryCodes);
    } catch {
      setError("Verification could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copyCodes() {
    if (!codes) return;
    await navigator.clipboard.writeText(codes.join("\n"));
    setCopied(true);
  }

  if (codes) {
    return (
      <section className="space-y-5">
        <div className="rounded-2xl border border-[#136F48]/50 bg-[#136F48]/10 p-5">
          <h2 className="display text-xl text-white">Two-factor authentication enabled</h2>
          <p className="mt-2 text-sm leading-6 text-[#B6E3C9]">
            Save these recovery codes somewhere private. Each code can be used once if you lose access to your authenticator.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-[#07111A] p-5 font-mono text-sm text-[#E7D3A8] sm:grid-cols-5">
          {codes.map((recoveryCode) => <code key={recoveryCode}>{recoveryCode}</code>)}
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-ghost" onClick={copyCodes}>{copied ? "Copied" : "Copy recovery codes"}</button>
          <button
            type="button"
            className="btn btn-gold"
            onClick={async () => {
              await signOut({ redirect: false });
              window.location.assign("/account/login?enabled=1");
            }}
          >
            I saved them — continue
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="grid gap-7 lg:grid-cols-[1fr_0.9fr]">
      <div>
        <p className="eyebrow">ACCOUNT SECURITY</p>
        <h1 className="display mt-2 text-3xl text-white">Enable two-factor authentication</h1>
        <p className="mt-3 text-sm leading-6 text-[#9FB3C8]">
          Scan the QR code with an authenticator app such as Google Authenticator, Microsoft Authenticator, or 1Password. Enter the current six-digit code to finish.
        </p>
        <ol className="mt-6 space-y-3 text-sm text-[#C6D3E0]">
          <li>1. Open your authenticator app and add a new account.</li>
          <li>2. Scan this MIRAI QR code or enter the setup key manually.</li>
          <li>3. Confirm a fresh six-digit code from the app.</li>
        </ol>
      </div>
      <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-6">
        {setup ? (
          <>
            <img className="mx-auto rounded-xl bg-white p-2" src={setup.qrCodeDataUrl} alt="Authenticator setup QR code" width={240} height={240} />
            <p className="mt-4 text-center text-xs text-[#9FB3C8]">Account: {setup.accountLabel}</p>
            <details className="mt-4">
              <summary className="cursor-pointer text-sm text-[#E7D3A8]">Enter setup key manually</summary>
              <code className="mt-2 block break-all rounded-lg bg-[#07111A] p-3 text-center text-sm text-white">{setup.secret}</code>
            </details>
            <form onSubmit={onSubmit} className="mt-5 space-y-3">
              <label className="block">
                <span className="label">6-digit verification code</span>
                <input className="input text-center font-mono tracking-[0.3em]" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} disabled={busy} />
              </label>
              {error && <p role="alert" className="text-sm text-[#FFB4B4]">{error}</p>}
              <button className="btn btn-gold w-full" type="submit" disabled={busy}>{busy ? "Verifying..." : "Verify and enable"}</button>
            </form>
          </>
        ) : (
          <p role="status" className={error ? "text-sm text-[#FFB4B4]" : "text-sm text-[#9FB3C8]"}>
            {error ?? "Preparing your secure setup..."}
          </p>
        )}
      </div>
    </div>
  );
}
