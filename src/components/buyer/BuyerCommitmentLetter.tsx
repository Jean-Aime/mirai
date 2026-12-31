"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { SignaturePad } from "./SignaturePad";
import { BuyerModal } from "./BuyerModal";

export interface WireInstructions {
  beneficiaryName: string;
  bankName: string;
  accountNumber: string;
  swiftCode: string;
  routingNumber: string;
  referenceMemo: string;
  draft: boolean;
}

export interface LetterDefaults {
  firstName: string;
  lastName: string;
  nationality: string;
  amountLabel: string;
  reference: string | null;
  wire: WireInstructions | null;
}

function StepDot({ done, active, number }: { done: boolean; active?: boolean; number: number }) {
  return (
    <span
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
        done
          ? "border-[#136F48]/60 bg-[#136F48]/25 text-[#B6E3C9]"
          : active
            ? "border-[#C9A45C]/60 bg-[#C9A45C]/15 text-[#E7D3A8]"
            : "border-white/15 bg-white/[0.03] text-[#8CA3BA]"
      }`}
    >
      {done ? (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" className="h-3 w-3" aria-hidden="true">
          <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        number
      )}
    </span>
  );
}

export function BuyerCommitmentLetter({
  defaults,
  readyForLetter,
  letterMissing,
  draftProgram,
}: {
  defaults: LetterDefaults;
  readyForLetter: boolean;
  letterMissing: string[];
  draftProgram: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [firstName, setFirstName] = useState(defaults.firstName);
  const [lastName, setLastName] = useState(defaults.lastName);
  const [nationality, setNationality] = useState(defaults.nationality);
  const [documentType, setDocumentType] = useState("Passport");
  const [idNumber, setIdNumber] = useState("");
  const [expectedFundingDate, setExpectedFundingDate] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [busy, setBusy] = useState<"code" | "letter" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const hasLetter = Boolean(defaults.reference);
  const isDraft = draftProgram || Boolean(defaults.wire?.draft);
  const placeholderMode = draftProgram && letterMissing.length > 0;

  function openModal() {
    setError(null);
    setMessage(null);
    setSuccessMessage(null);
    setCode("");
    setCodeSent(false);
    setDevCode(null);
    setSignature(null);
    setOpen(true);
  }

  function closeModal() {
    if (busy !== null) return;
    setOpen(false);
  }

  async function sendCode() {
    setBusy("code");
    setError(null);
    setMessage(null);
    setDevCode(null);
    try {
      const response = await fetch("/api/account/pledge/commitment-code", { method: "POST" });
      const result = (await response.json()) as { message?: string; error?: string; devCode?: string };
      if (!response.ok) {
        setError(result.error ?? "The verification code could not be sent.");
        return;
      }
      setCodeSent(true);
      setMessage(result.message ?? "Verification code sent. It expires in 30 minutes.");
      setDevCode(result.devCode ?? null);
    } catch {
      setError("The verification code could not be sent. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (code.length !== 6) {
      setError("Enter the 6-digit verification code from your email.");
      return;
    }
    if (!signature) {
      setError("Draw your signature before generating the commitment letter.");
      return;
    }
    setBusy("letter");
    try {
      const response = await fetch("/api/account/pledge/commitment-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          firstName,
          lastName,
          nationality,
          documentType,
          idNumber,
          expectedFundingDate,
          signature,
        }),
      });
      const result = (await response.json()) as {
        message?: string;
        error?: string;
        reference?: string;
        draft?: boolean;
      };
      if (!response.ok) {
        setError(result.error ?? "The commitment letter could not be generated.");
        return;
      }
      setSuccessMessage(result.message ?? "Commitment letter generated. Download the PDF and give it to your bank.");
      setCode("");
      setSignature(null);
      setOpen(false);
      router.refresh();
    } catch {
      setError("The commitment letter could not be generated. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  if (!readyForLetter) {
    return (
      <section className="step-panel step-panel-gold">
        <p className="eyebrow text-[10px]">STEP 8 · COMMITMENT LETTER</p>
        <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Commitment letter</h2>
        <div className="mt-4 rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-4 text-sm leading-6 text-[#E7D3A8]">
          <p className="font-medium">The official letter is not available yet.</p>
          <p className="mt-1 text-xs leading-5">
            MIRAI staff have not finished entering the company signatory and bank remittance details. The official
            letter cannot be generated until these fields are filled in the buyer program settings:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
            {letterMissing.map((field) => (
              <li key={field}>{field}</li>
            ))}
          </ul>
          <p className="mt-2 text-xs">Do not send any wire transfer until your own generated letter shows the verified account.</p>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="step-panel step-panel-gold">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-[10px]">STEP 8 · COMMITMENT LETTER</p>
            <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Bank verification letter</h2>
          </div>
          <span
            className={`chip border ${
              hasLetter
                ? isDraft
                  ? "border-[#C9A45C]/40 bg-[#C9A45C]/10 text-[#E7D3A8]"
                  : "border-[#136F48]/50 bg-[#136F48]/15 text-[#B6E3C9]"
                : "border-white/15 text-[#C6D3E0]"
            }`}
          >
            {hasLetter ? (isDraft ? "Draft ready" : "Letter ready") : "Not generated"}
          </span>
        </div>
        <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">
          Your bank may ask for proof of the source and purpose of your wire. Generate your personal 2-page commitment
          letter showing the locked amount, designated account and payment reference.
        </p>

        <div className="mt-4 flex items-start gap-3 rounded-xl border border-white/10 bg-[#0A1622]/60 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/10 text-[#E7D3A8]">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4" aria-hidden="true">
              <path d="M7 3.5h7l5 5V20a1 1 0 01-1 1H7a1 1 0 01-1-1V4.5a1 1 0 011-1z" strokeLinejoin="round" />
              <path d="M14 3.5v5h5M9 12h6M9 15.5h6M9 19h4" strokeLinecap="round" />
            </svg>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white">Commitment Confirmation Letter · 2 pages</p>
            <p className="mt-0.5 text-[11px] leading-5 text-[#8CA3BA]">
              Page 1: investor and commitment details, remittance account and signatures. Page 2: Annex A payment
              summary and bank instructions.
            </p>
          </div>
        </div>

        <ol className="mt-4 grid grid-cols-3 gap-2">
          {[
            { label: "Verify email", done: codeSent || hasLetter, active: !hasLetter },
            { label: "Fill details", done: hasLetter, active: !hasLetter && codeSent },
            { label: "Generate PDF", done: hasLetter, active: false },
          ].map((step, index) => (
            <li key={step.label} className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#0A1622]/40 px-2 py-2">
              <StepDot done={step.done} active={step.active} number={index + 1} />
              <span className={`text-[11px] font-medium leading-4 ${step.done ? "text-[#B6E3C9]" : "text-[#C6D3E0]"}`}>
                {step.label}
              </span>
            </li>
          ))}
        </ol>

        {isDraft && (
          <p className="mt-4 rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
            <span className="font-semibold">DRAFT:</span> MIRAI staff have not recorded that legal review is complete.
            Your letter is watermarked DRAFT and must not be presented to a bank until staff confirm the final company
            and bank details.
            {placeholderMode && (
              <span className="mt-1 block">
                Missing official settings (shown as placeholders in the draft): {letterMissing.join(", ")}.
              </span>
            )}
          </p>
        )}

        {successMessage && (
          <p role="status" className="mt-4 rounded-xl border border-[#136F48]/50 bg-[#136F48]/10 p-3 text-xs leading-5 text-[#B6E3C9]">
            {successMessage}
          </p>
        )}

        {hasLetter ? (
          <div className="mt-4 rounded-xl border border-[#136F48]/30 bg-[#136F48]/[0.07] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8CA3BA]">Letter reference</p>
                <p className="mt-1 break-all font-mono text-sm text-white">{defaults.reference}</p>
                <p className="mt-1 text-[11px] leading-5 text-[#9FB3C8]">
                  Always give your bank the latest download. Regenerating creates a new reference.
                </p>
              </div>
              <span className="rounded-full border border-[#136F48]/40 bg-[#136F48]/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#B6E3C9]">
                PDF ready
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <a href="/api/account/pledge/commitment-letter" className="btn btn-gold btn-sm">
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-3.5 w-3.5" aria-hidden="true">
                  <path d="M10 3v9m0 0l-3.5-3.5M10 12l3.5-3.5M4 15.5h12" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Download letter PDF
              </a>
              <button type="button" className="btn btn-ghost btn-sm" onClick={openModal} disabled={busy !== null}>
                Regenerate letter
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <button type="button" className="btn btn-gold w-full sm:w-auto" onClick={openModal} disabled={busy !== null}>
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4" aria-hidden="true">
                <path d="M10 3v9m0 0l-3.5-3.5M10 12l3.5-3.5M4 15.5h12" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Generate commitment letter
            </button>
            <p className="mt-2 text-[11px] leading-5 text-[#8CA3BA]">
              Takes about 2 minutes. You need a 6-digit code sent to your email and your drawn signature.
            </p>
          </div>
        )}

        <div className="mt-auto pt-4">
          <p className="text-[11px] leading-5 text-[#8CA3BA]">
            The commitment letter is not password-protected. Keep it private and share it only with your bank.
          </p>
        </div>

        {hasLetter && defaults.wire && (
          <div className="mt-5 border-t border-white/10 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-sans text-sm font-semibold text-white">Designated remittance account</h3>
              <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wider text-[#8CA3BA]">
                From your letter
              </span>
            </div>
            <dl className="mt-3 grid gap-2 sm:grid-cols-2">
              {[
                ["Beneficiary name", defaults.wire.beneficiaryName],
                ["Bank name", defaults.wire.bankName],
                ["Account number / IBAN", defaults.wire.accountNumber],
                ["SWIFT / BIC", defaults.wire.swiftCode],
                ...(defaults.wire.routingNumber ? [["ABA routing number", defaults.wire.routingNumber]] : []),
                ["Payment reference / memo", defaults.wire.referenceMemo],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-white/10 bg-[#0A1622]/60 px-3 py-2">
                  <dt className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#8CA3BA]">{label}</dt>
                  <dd className="mt-0.5 break-all font-mono text-xs text-white">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/[0.06] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E7D3A8]">Stop-check before paying</p>
              <ul className="mt-1.5 space-y-1 text-[11px] leading-5 text-[#C6D3E0]">
                <li>• Amount in the letter equals your approved locked amount ({defaults.amountLabel}).</li>
                <li>• Account matches the one printed in your own generated letter.</li>
                <li>• Payment reference / memo is included as instructed.</li>
                <li>• Never send money to a different account or use another person&apos;s letter.</li>
              </ul>
            </div>
          </div>
        )}
      </section>

      <BuyerModal
        open={open}
        onClose={closeModal}
        eyebrow={hasLetter ? "STEP 8 · REGENERATE LETTER" : "STEP 8 · COMMITMENT LETTER"}
        title={hasLetter ? "Regenerate your commitment letter" : "Generate your commitment letter"}
        subtitle="Verify your email, complete the details printed on the letter, and sign. The code expires after 30 minutes."
      >
        <form onSubmit={generate} className="space-y-5">
          <section className="rounded-xl border border-white/10 bg-[#0A1622]/60 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#C9A45C]">1 · Email verification</p>
                <p className="mt-1 text-sm text-white">Request a 6-digit code</p>
                <p className="mt-0.5 text-xs leading-5 text-[#8CA3BA]">
                  We send the code to the email address on your buyer account.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-gold btn-sm"
                onClick={() => void sendCode()}
                disabled={busy !== null}
              >
                {busy === "code" ? "Sending..." : codeSent ? "Send a new code" : "Send verification code"}
              </button>
            </div>
            {devCode && (
              <p className="mt-3 rounded-lg border border-white/10 bg-[#0D1D2B] px-3 py-2 text-xs text-[#9FB3C8]">
                Local development code: <strong className="tracking-[0.3em] text-[#E7D3A8]">{devCode}</strong>
              </p>
            )}
            {message && !error && (
              <p role="status" className="mt-3 rounded-lg border border-[#136F48]/40 bg-[#136F48]/10 px-3 py-2 text-xs text-[#B6E3C9]">
                {message}
              </p>
            )}
            <label className="mt-3 block max-w-[220px]">
              <span className="label">Verification code</span>
              <input
                className="input text-center text-lg tracking-[0.3em]"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="000000"
                required
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                disabled={busy !== null}
              />
            </label>
          </section>

          {isDraft && (
            <p className="rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
              <span className="font-semibold">DRAFT:</span> legal review is not marked complete. The letter is
              watermarked DRAFT.
              {placeholderMode && (
                <span className="mt-1 block">Placeholders will show for: {letterMissing.join(", ")}.</span>
              )}
            </p>
          )}

          <section>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#C9A45C]">2 · Letter details</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Amount (USD) — locked</span>
                <input className="input opacity-80" value={defaults.amountLabel} readOnly disabled />
              </label>
              <label className="block">
                <span className="label">Document type</span>
                <select className="input" value={documentType} onChange={(event) => setDocumentType(event.target.value)} disabled={busy !== null}>
                  <option value="Passport">Passport</option>
                  <option value="National ID">National ID</option>
                  <option value="Driving licence">Driving licence</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <label className="block">
                <span className="label">First name (legal spelling)</span>
                <input className="input" required maxLength={60} value={firstName} onChange={(event) => setFirstName(event.target.value)} disabled={busy !== null} />
              </label>
              <label className="block">
                <span className="label">Last name (legal spelling)</span>
                <input className="input" required maxLength={60} value={lastName} onChange={(event) => setLastName(event.target.value)} disabled={busy !== null} />
              </label>
              <label className="block">
                <span className="label">Nationality / country of residence</span>
                <input className="input" required maxLength={80} value={nationality} onChange={(event) => setNationality(event.target.value)} disabled={busy !== null} />
              </label>
              <label className="block">
                <span className="label">ID number</span>
                <input className="input" required maxLength={60} value={idNumber} onChange={(event) => setIdNumber(event.target.value)} disabled={busy !== null} />
              </label>
              <label className="block sm:col-span-2">
                <span className="label">Expected funding date</span>
                <input className="input sm:max-w-xs" type="date" required value={expectedFundingDate} onChange={(event) => setExpectedFundingDate(event.target.value)} disabled={busy !== null} />
              </label>
            </div>
          </section>

          <section>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#C9A45C]">3 · Sign and generate</p>
            <div className="mt-3">
              <SignaturePad onChange={setSignature} disabled={busy !== null} height={150} />
            </div>
          </section>

          {error && (
            <p role="alert" className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/5 p-3 text-sm text-[#FFB4B4]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-4">
            <button type="button" className="btn btn-ghost" onClick={closeModal} disabled={busy !== null}>
              Cancel
            </button>
            <button type="submit" className="btn btn-gold" disabled={busy !== null || code.length !== 6}>
              {busy === "letter" ? "Generating..." : hasLetter ? "Regenerate commitment letter" : "Generate commitment letter"}
            </button>
          </div>
          {hasLetter && (
            <p className="text-right text-[11px] text-[#8CA3BA]">
              Regenerating replaces the earlier letter with a new reference.
            </p>
          )}
        </form>
      </BuyerModal>
    </>
  );
}
