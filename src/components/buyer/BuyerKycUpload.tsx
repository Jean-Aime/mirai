"use client";

import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KYC_DOCUMENT_TYPES } from "@/lib/buyer-workflow";

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function BuyerKycUpload({
  canUpload,
  canSkip,
  kycRequiredBeforeApproval,
  blockedReason,
}: {
  canUpload: boolean;
  canSkip: boolean;
  kycRequiredBeforeApproval: boolean;
  blockedReason?: string | null;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [documentType, setDocumentType] = useState<string>("Passport");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<"upload" | "skip" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function pickFile(next: File | null) {
    setError(null);
    if (next && next.size > 10 * 1024 * 1024) {
      setError("This file is larger than 10 MB. Choose a smaller document.");
      return;
    }
    setFile(next);
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    if (busy !== null) return;
    const dropped = event.dataTransfer.files?.[0] ?? null;
    if (dropped) pickFile(dropped);
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!file) {
      setError("Select a government-issued identity document to upload.");
      return;
    }
    setBusy("upload");
    try {
      const formData = new FormData();
      formData.append("documentType", documentType);
      formData.append("file", file);
      const response = await fetch("/api/account/kyc", { method: "POST", body: formData });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "The KYC document could not be uploaded.");
        return;
      }
      setMessage(result.message ?? "KYC document uploaded. Status: Awaiting review.");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } catch {
      setError("The KYC document could not be uploaded. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function skip() {
    setError(null);
    setMessage(null);
    const proceed =
      typeof window === "undefined" ||
      window.confirm(
        kycRequiredBeforeApproval
          ? "Skip KYC for now? You can still sign your agreement, but MIRAI staff require a KYC document before approval, and you will need to upload it later."
          : "Skip KYC and continue to sign your reservation agreement? You can still upload a KYC document later."
      );
    if (!proceed) return;
    setBusy("skip");
    try {
      const response = await fetch("/api/account/pledge/kyc/skip", { method: "POST" });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "KYC could not be skipped.");
        return;
      }
      setMessage(result.message ?? "KYC skipped.");
      router.push("/account/agreement");
      router.refresh();
    } catch {
      setError("KYC could not be skipped. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  if (!canUpload) {
    return blockedReason ? (
      <section className="ui-surface flex items-start gap-3 p-5 text-sm leading-6 text-[#4D554F]">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#E0D2B5] bg-[#FBF6EC] text-[#8E7038]">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-4 w-4" aria-hidden="true">
            <path d="M10 6v5m0 3h.01M10 2.5l7 3v4.8c0 3.9-2.7 6.7-7 8.2-4.3-1.5-7-4.3-7-8.2V5.5l7-3z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <p>{blockedReason}</p>
      </section>
    ) : null;
  }

  return (
    <section className="ui-surface p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow text-[10px]">IDENTITY VERIFICATION</p>
          <h2 className="display mt-1.5 text-[24px] text-[#202321]">Upload your identity document</h2>
          <p className="mt-1.5 max-w-2xl text-[13px] leading-6 text-[#6E746F]">
            Choose a document type, then drag and drop your file or browse. You can upload a new version later if staff
            ask for changes.
          </p>
        </div>
        <span className="ui-badge">Step 4 of 9</span>
      </div>

      <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
        {[
          { title: "Encrypted storage", detail: "Files are encrypted at rest and served only through secure routes." },
          { title: "Staff-only review", detail: "Only authorised MIRAI staff can review your document." },
          { title: "Accepted formats", detail: "PDF, JPG, PNG or HEIC · maximum 10 MB." },
        ].map((item) => (
          <div key={item.title} className="ui-surface-muted flex items-start gap-2.5 p-3.5">
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#E8EFEA] text-[#244A3B]">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3 w-3" aria-hidden="true">
                <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span>
              <span className="block text-[12px] font-semibold text-[#202321]">{item.title}</span>
              <span className="mt-0.5 block text-[11px] leading-4 text-[#6E746F]">{item.detail}</span>
            </span>
          </div>
        ))}
      </div>

      <form onSubmit={upload} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
          <label className="block">
            <span className="label">Document type</span>
            <select
              className="input"
              value={documentType}
              onChange={(event) => setDocumentType(event.target.value)}
              disabled={busy !== null}
            >
              {KYC_DOCUMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <span className="mt-2 block text-[11px] leading-5 text-[#7A827C]">
              Upload a clear photo or scan of the photo page. Never upload another person&apos;s identity document.
            </span>
          </label>

          <div>
            <span className="label">Identity document file</span>
            <input
              ref={fileRef}
              id="kyc-document-file"
              className="sr-only"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.heic,.heif,application/pdf,image/jpeg,image/png,image/heic,image/heif"
              disabled={busy !== null}
              onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
            />
            <label
              htmlFor="kyc-document-file"
              onDragOver={(event) => {
                event.preventDefault();
                if (busy === null) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={`flex min-h-[132px] cursor-pointer flex-col items-center justify-center rounded-[14px] border border-dashed px-4 py-5 text-center transition-all ${
                dragging
                  ? "border-[#244A3B] bg-[#EAF2EC]"
                  : file
                    ? "border-[#9DBDA9] bg-[#F0F6F2]"
                    : "border-[#C9D2C6] bg-[#FAFBF8] hover:border-[#244A3B]/50 hover:bg-[#F5F8F4]"
              } ${busy !== null ? "pointer-events-none opacity-60" : ""}`}
            >
              <span className={`grid h-10 w-10 place-items-center rounded-full border ${file ? "border-[#BBD9C9] bg-white text-[#244A3B]" : "border-[#E0E5DD] bg-white text-[#8E7038]"}`}>
                {file ? (
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true">
                    <path d="M4.5 10.5l3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4" aria-hidden="true">
                    <path d="M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5M4 15.5h12" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </span>
              <span className="mt-2 text-[13px] font-semibold text-[#202321]">
                {file ? file.name : dragging ? "Drop your document here" : "Drag and drop your file, or click to browse"}
              </span>
              <span className="mt-1 text-[11px] text-[#7A827C]">
                {file ? `${formatBytes(file.size)} · ready to upload` : "PDF, JPG, PNG or HEIC · maximum 10 MB"}
              </span>
            </label>
            {file && busy === null && (
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  if (fileRef.current) fileRef.current.value = "";
                }}
                className="mt-2 text-[11px] font-medium text-[#7A827C] underline decoration-[#C9D2C6] underline-offset-2 hover:text-[#202321]"
              >
                Remove selected file
              </button>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-[#E5BEBE] bg-[#FBEFEF] p-3 text-sm text-[#A13F3F]">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="rounded-xl border border-[#BBD9C9] bg-[#EDF6F1] p-3 text-sm text-[#26654A]">
            {message}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-[#ECEFE9] pt-4">
          <button type="submit" className="btn btn-gold" disabled={busy !== null || !file}>
            {busy === "upload" ? "Uploading securely..." : "Upload KYC document"}
          </button>
          {canSkip && (
            <button type="button" className="btn btn-ghost" onClick={() => void skip()} disabled={busy !== null}>
              {busy === "skip" ? "Skipping..." : "Skip KYC for now"}
            </button>
          )}
        </div>
        <p className="text-[11.5px] leading-5 text-[#7A827C]">
          {kycRequiredBeforeApproval
            ? "MIRAI staff currently require an approved KYC document before approving a commitment. Skipping KYC lets you sign the agreement now, but you will need to upload KYC before approval."
            : "Uploading a KYC document helps identity checks. MIRAI staff currently do not block approval if KYC is skipped; you can still upload KYC later."}
        </p>
      </form>
    </section>
  );
}
