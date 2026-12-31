"use client";

import { useState } from "react";

export interface FinalDocumentItem {
  id: string;
  title: string;
  fileName: string;
  sha256: string | null;
  issuedAt: string;
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function BuyerFinalDocuments({
  documents,
  buyerCode,
  buyerIdLabel = "Buyer ID",
}: {
  documents: FinalDocumentItem[];
  buyerCode: string | null;
  buyerIdLabel?: string;
}) {
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; kind: "verify" | "auth"; ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function copyPassword() {
    if (!buyerCode) return;
    try {
      await navigator.clipboard.writeText(buyerCode);
      setPasswordMessage("PDF password copied to clipboard.");
    } catch {
      setPasswordMessage("Could not copy automatically. Select and copy the Buyer ID shown above.");
    }
  }

  async function verify(document: FinalDocumentItem) {
    setBusyId(document.id);
    setActiveId(document.id);
    setResult(null);
    try {
      const response = await fetch(`/api/account/documents/${document.id}/verify`, { cache: "no-store" });
      const data = (await response.json()) as {
        error?: string;
        title?: string;
        sha256?: string;
        algorithm?: string;
        issuedAt?: string;
        reference?: string;
      };
      if (!response.ok) {
        setResult({ id: document.id, kind: "verify", ok: false, text: data.error ?? "Verification failed." });
        return;
      }
      setResult({
        id: document.id,
        kind: "verify",
        ok: true,
        text: `Stored ${data.algorithm ?? "SHA-256"} fingerprint for "${data.title ?? document.title}":\n${data.sha256}\nIssued: ${data.issuedAt ? new Date(data.issuedAt).toLocaleString() : "-"}\nReference: ${data.reference ?? "-"}`,
      });
    } catch {
      setResult({ id: document.id, kind: "verify", ok: false, text: "Verification request failed. Check your connection and try again." });
    } finally {
      setBusyId(null);
    }
  }

  async function authenticate(document: FinalDocumentItem) {
    setBusyId(document.id);
    setActiveId(document.id);
    setResult(null);
    try {
      const [verifyResponse, fileResponse] = await Promise.all([
        fetch(`/api/account/documents/${document.id}/verify`, { cache: "no-store" }),
        fetch(`/api/account/documents/${document.id}/download`, { cache: "no-store" }),
      ]);
      if (!verifyResponse.ok || !fileResponse.ok) {
        setResult({
          id: document.id,
          kind: "auth",
          ok: false,
          text: "Authentication failed: the document or its stored fingerprint could not be loaded.",
        });
        return;
      }
      const meta = (await verifyResponse.json()) as { sha256?: string; error?: string };
      const bytes = await fileResponse.arrayBuffer();
      const computed = await sha256Hex(bytes);
      const expected = meta.sha256 ?? "";
      const match = Boolean(expected) && computed === expected;
      setResult({
        id: document.id,
        kind: "auth",
        ok: match,
        text: match
          ? `Authenticated: the downloaded file matches the fingerprint stored by MIRAI when it was issued.\nSHA-256: ${computed}`
          : `Not authenticated: the computed fingerprint does not match the stored fingerprint.\nComputed: ${computed}\nStored: ${expected || "(missing)"}\nDownload the file again or contact MIRAI staff.`,
      });
    } catch {
      setResult({ id: document.id, kind: "auth", ok: false, text: "Authentication failed. Check your connection and try again." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-4">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#C9A45C]">PDF password</p>
        <p className="mt-1 text-sm leading-6 text-[#E7D3A8]">
          Your final PDFs are password-protected. The password is your {buyerIdLabel} shown on My commitment. Keep it
          private and never share your password, Buyer ID or document passwords.
        </p>
        {buyerCode ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="rounded-lg border border-white/10 bg-[#07111A] px-3 py-2 font-mono text-base tracking-[0.2em] text-white">
              {buyerCode}
            </code>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copyPassword()}>
              Copy password
            </button>
            {passwordMessage && (
              <span role="status" className="text-xs text-[#B6E3C9]">
                {passwordMessage}
              </span>
            )}
          </div>
        ) : (
          <p className="mt-2 text-xs text-[#E7D3A8]">
            Your Buyer ID will appear here when it is issued. Use the Buyer ID emailed to you after email verification.
          </p>
        )}
      </div>

      {documents.length === 0 ? (
        <p className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 text-sm text-[#9FB3C8]">
          Final documents are created when staff confirm your payment.
        </p>
      ) : (
        <ul className="space-y-3">
          {documents.map((document) => (
            <li key={document.id} className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{document.title}</p>
                  <p className="mt-0.5 break-all text-xs text-[#8CA3BA]">{document.fileName}</p>
                  <p className="mt-1 text-[11px] text-[#8CA3BA]">
                    Issued {new Date(document.issuedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a className="btn btn-gold btn-sm" href={`/api/account/documents/${document.id}/download`}>
                    Download
                  </a>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void verify(document)} disabled={busyId !== null}>
                    {busyId === document.id && activeId === document.id ? "Checking..." : "Verify"}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void authenticate(document)} disabled={busyId !== null}>
                    Authenticate File
                  </button>
                </div>
              </div>
              {result && result.id === document.id && (
                <pre
                  role="status"
                  className={`mt-3 whitespace-pre-wrap break-words rounded-xl border p-3 font-mono text-[11px] leading-5 ${
                    result.ok
                      ? "border-[#136F48]/40 bg-[#136F48]/10 text-[#B6E3C9]"
                      : "border-[#FF6B6B]/30 bg-[#FF6B6B]/5 text-[#FFB4B4]"
                  }`}
                >
                  {result.text}
                </pre>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs leading-5 text-[#8CA3BA]">
        Download opens the encrypted file; your PDF reader asks for the password above. Verify shows the fingerprint
        stored by MIRAI. Authenticate File downloads the file, computes its SHA-256 fingerprint in your browser and
        compares both. Save your own copies offline as well as in the dashboard.
      </p>
    </div>
  );
}
