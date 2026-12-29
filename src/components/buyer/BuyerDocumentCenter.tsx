"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  BUYER_DOCUMENT_STATUS_LABELS,
  DOCUMENT_REQUEST_STATUS_LABELS,
  DOCUMENT_TYPE_LABELS,
} from "@/lib/buyer-workflow";

interface RequestRow {
  id: string;
  title: string;
  reason: string;
  allowedFormats: string[];
  maxSizeMb: number;
  status: string;
  documentType: string;
  staffNote: string | null;
  createdAt: string;
}

interface DocumentRow {
  id: string;
  title: string;
  type: string;
  status: string;
  originalName: string | null;
  sizeBytes: number | null;
  requestId: string | null;
  reviewNote: string | null;
  createdAt: string;
}

function acceptForFormats(formats: string[]): string {
  const exts: Record<string, string> = { pdf: ".pdf", jpg: ".jpg", jpeg: ".jpeg", png: ".png" };
  return formats.map((format) => exts[format.toLowerCase()] ?? `.${format}`).join(",");
}

export function BuyerDocumentCenter({
  requests,
  documents,
  fileDescription,
  uploadEnabled,
  blockedReason,
  canUpload,
}: {
  requests: RequestRow[];
  documents: DocumentRow[];
  fileDescription: string;
  uploadEnabled: boolean;
  blockedReason?: string | null;
  canUpload: boolean;
}) {
  const router = useRouter();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [type, setType] = useState("IDENTITY");
  const [showGeneralUpload, setShowGeneralUpload] = useState(false);

  const outstanding = requests.filter((request) => ["REQUESTED", "NEEDS_ACTION"].includes(request.status));
  const submitted = requests.filter((request) => !["REQUESTED", "NEEDS_ACTION"].includes(request.status));

  async function upload(key: string, formData: FormData) {
    setBusyKey(key);
    setErrors((value) => ({ ...value, [key]: "" }));
    setMessages((value) => ({ ...value, [key]: "" }));
    try {
      const response = await fetch("/api/account/documents", { method: "POST", body: formData });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setErrors((value) => ({ ...value, [key]: result.error ?? "Upload failed." }));
        return;
      }
      setMessages((value) => ({ ...value, [key]: result.message ?? "Document uploaded. Status: Awaiting review." }));
      router.refresh();
    } catch {
      setErrors((value) => ({ ...value, [key]: "Upload could not be completed. Please try again." }));
    } finally {
      setBusyKey(null);
    }
  }

  function uploadRequest(event: FormEvent<HTMLFormElement>, request: RequestRow) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setErrors((value) => ({ ...value, [request.id]: "Choose a file to upload." }));
      return;
    }
    data.set("requestId", request.id);
    void upload(request.id, data).then(() => form.reset());
  }

  function uploadGeneral(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setErrors((value) => ({ ...value, general: "Choose a file to upload." }));
      return;
    }
    data.set("type", type);
    void upload("general", data).then(() => form.reset());
  }

  return (
    <div className="space-y-4">
      {!uploadEnabled && (
        <div className="rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-4 text-sm leading-6 text-[#E7D3A8]">
          Document upload is disabled until private storage and account recovery are configured.
          {blockedReason ? ` ${blockedReason}` : ""}
        </div>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-sans text-xl font-semibold tracking-tight text-white">Submitted files</h2>
            <p className="mt-1 text-xs text-[#9FB3C8]">{fileDescription}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#8CA3BA]">{documents.length} file{documents.length === 1 ? "" : "s"}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowGeneralUpload((visible) => !visible)}>
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                <path d="M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5M4 12.5v3A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5v-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {showGeneralUpload ? "Close upload" : "Upload document"}
            </button>
          </div>
        </div>
        {documents.length ? (
          <div className="mt-3 space-y-2">
            {documents.map((document) => (
              <div key={document.id} className="rounded-xl border border-white/10 bg-[#0A1622]/60 px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-white">{document.title}</p>
                    <p className="mt-1 text-xs text-[#8CA3BA]">
                      {DOCUMENT_TYPE_LABELS[document.type] ?? document.type} · {document.originalName ?? "file"}
                      {document.sizeBytes ? ` · ${Math.ceil(document.sizeBytes / 1024)} KB` : ""} ·{" "}
                      {new Date(document.createdAt).toLocaleDateString("en-US", { dateStyle: "medium" })}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="chip border-[#C9A45C]/25 bg-[#C9A45C]/10 text-[#E7D3A8]">
                      {BUYER_DOCUMENT_STATUS_LABELS[document.status] ?? document.status}
                    </span>
                    <a
                      className="text-xs text-[#9FD0F2] hover:text-white"
                      href={`/api/account/documents/${encodeURIComponent(document.id)}/download`}
                    >
                      Download
                    </a>
                  </div>
                </div>
                {document.reviewNote && (
                  <p className="mt-2 rounded-lg border border-white/10 bg-[#0A1622]/60 px-3 py-2 text-xs leading-5 text-[#C6D3E0]">
                    Staff review note: {document.reviewNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 rounded-xl border border-white/10 bg-[#0A1622]/60 p-4 text-sm text-[#9FB3C8]">
            No documents uploaded yet.
          </p>
        )}
        <p className="mt-3 text-[11px] leading-5 text-[#8CA3BA]">
          Accepted formats: PDF, JPG or PNG up to 10 MB per file. Staff review determines verification status.
        </p>
        {showGeneralUpload && (
          <div className="mt-4 border-t border-white/10 pt-4">
            <h3 className="font-sans text-sm font-semibold text-white">Add a supporting document</h3>
            <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
              PDF, JPEG or PNG up to 10 MB. Uploading alone does not verify identity.
            </p>
            <form onSubmit={uploadGeneral} className="mt-3 grid gap-3 md:grid-cols-[1fr_1.5fr_auto] md:items-end">
              <label className="block">
                <span className="label">Document type</span>
                <select className="input" value={type} onChange={(event) => setType(event.target.value)} disabled={!uploadEnabled || !canUpload || busyKey === "general"}>
                  <option value="IDENTITY">{DOCUMENT_TYPE_LABELS.IDENTITY}</option>
                  <option value="PROOF_OF_ADDRESS">{DOCUMENT_TYPE_LABELS.PROOF_OF_ADDRESS}</option>
                  <option value="PAYMENT_RECEIPT">{DOCUMENT_TYPE_LABELS.PAYMENT_RECEIPT}</option>
                  <option value="OTHER">{DOCUMENT_TYPE_LABELS.OTHER}</option>
                </select>
              </label>
              <label className="block">
                <span className="label">File (PDF, JPEG or PNG; max 10 MB)</span>
                <input
                  className="input file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-xs file:text-white"
                  type="file"
                  name="file"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  required
                  disabled={!uploadEnabled || !canUpload || busyKey === "general"}
                />
              </label>
              <button className="btn btn-gold" type="submit" disabled={!uploadEnabled || !canUpload || busyKey === "general"}>
                {busyKey === "general" ? "Uploading..." : "Upload securely"}
              </button>
              {errors.general && <p role="alert" className="text-sm text-[#FFB4B4] md:col-span-3">{errors.general}</p>}
              {messages.general && <p role="status" className="text-sm text-[#B6E3C9] md:col-span-3">{messages.general}</p>}
            </form>
          </div>
        )}
      </section>

      {outstanding.length > 0 && (
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow">ACTION REQUIRED</p>
              <h2 className="display mt-1 text-xl text-white">Requested documents</h2>
            </div>
            <span className="grid h-7 min-w-7 place-items-center rounded-full bg-white/10 px-2 text-xs text-[#C6D3E0]">
              {outstanding.length}
            </span>
          </div>
          <div className="mt-3 space-y-4">
            {outstanding.map((request) => (
              <form
                key={request.id}
                id={`request-${request.id}`}
                onSubmit={(event) => uploadRequest(event, request)}
                className="rounded-xl border border-[#C9A45C]/30 bg-[#0A1622]/60 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="eyebrow">DOCUMENT REQUESTED</p>
                    <h3 className="display mt-1 text-lg text-white">{request.title}</h3>
                  </div>
                  <span className="rounded-full border border-white/15 px-3 py-1 text-xs text-[#E7D3A8]">
                    {DOCUMENT_REQUEST_STATUS_LABELS[request.status] ?? request.status}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-6 text-[#C6D3E0]">{request.reason}</p>
                {request.staffNote && (
                  <p className="mt-2 text-xs leading-5 text-[#9FB3C8]">Staff note: {request.staffNote}</p>
                )}
                <p className="mt-2 text-xs text-[#8CA3BA]">
                  Allowed formats: {request.allowedFormats.join(", ").toUpperCase()} · Maximum size: {request.maxSizeMb} MB
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <label className="block">
                    <span className="label">File</span>
                    <input
                      className="input file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-xs file:text-white"
                      type="file"
                      name="file"
                      accept={acceptForFormats(request.allowedFormats)}
                      required
                      disabled={!uploadEnabled || !canUpload || busyKey === request.id}
                    />
                  </label>
                  <button className="btn btn-gold" type="submit" disabled={!uploadEnabled || !canUpload || busyKey === request.id}>
                    {busyKey === request.id ? "Uploading..." : "Upload securely"}
                  </button>
                </div>
                {errors[request.id] && <p role="alert" className="mt-2 text-sm text-[#FFB4B4]">{errors[request.id]}</p>}
                {messages[request.id] && <p role="status" className="mt-2 text-sm text-[#B6E3C9]">{messages[request.id]}</p>}
              </form>
            ))}
          </div>
        </section>
      )}

      {submitted.length > 0 && (
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <h2 className="display text-xl text-white">Previous document requests</h2>
          <div className="mt-3 overflow-hidden rounded-2xl border border-white/10">
            {submitted.map((request) => (
              <div key={request.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0A1622]/50 px-4 py-3 last:border-b-0">
                <div>
                  <p className="text-sm text-white">{request.title}</p>
                  <p className="mt-1 text-xs text-[#8CA3BA]">{request.reason}</p>
                </div>
                <span className="text-xs text-[#E7D3A8]">{DOCUMENT_REQUEST_STATUS_LABELS[request.status] ?? request.status}</span>
              </div>
            ))}
          </div>
        </section>
      )}

    </div>
  );
}
