"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function DocumentUpload() {
  const router = useRouter();
  const [type, setType] = useState("IDENTITY");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!file) {
      setError("Choose a file to upload.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const body = new FormData();
      body.set("type", type);
      body.set("file", file);
      const response = await fetch("/api/account/documents", { method: "POST", body });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "Upload failed.");
        return;
      }
      setMessage(result.message ?? "Document uploaded.");
      setFile(null);
      form.reset();
      router.refresh();
    } catch {
      setError("Upload could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3 rounded-2xl border border-white/10 bg-[#0D1D2B] p-5 md:grid-cols-[1fr_1.5fr_auto] md:items-end">
      <label className="block">
        <span className="label">Document type</span>
        <select className="input" value={type} onChange={(event) => setType(event.target.value)} disabled={busy}>
          <option value="IDENTITY">Identity document</option>
          <option value="PROOF_OF_ADDRESS">Proof of address</option>
          <option value="OTHER">Other supporting document</option>
        </select>
      </label>
      <label className="block">
        <span className="label">File (PDF, JPEG or PNG; max 10 MB)</span>
        <input className="input file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-xs file:text-white" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} disabled={busy} />
      </label>
      <button className="btn btn-gold" type="submit" disabled={busy}>{busy ? "Uploading..." : "Upload securely"}</button>
      {error && <p role="alert" className="text-sm text-[#FFB4B4] md:col-span-3">{error}</p>}
      {message && <p role="status" className="text-sm text-[#B6E3C9] md:col-span-3">{message}</p>}
    </form>
  );
}
