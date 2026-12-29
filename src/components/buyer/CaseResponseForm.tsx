"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function CaseResponseForm({ caseId }: { caseId: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/account/case/${encodeURIComponent(caseId)}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "Your response could not be sent.");
        return;
      }
      setMessage(result.message ?? "Your response was sent.");
      setBody("");
      router.refresh();
    } catch {
      setError("Your response could not be sent. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block">
        <span className="label">Your response to the MIRAI team</span>
        <textarea className="input min-h-24" required minLength={2} maxLength={4000} value={body} onChange={(event) => setBody(event.target.value)} disabled={busy} />
      </label>
      {error && <p role="alert" className="text-sm text-[#FFB4B4]">{error}</p>}
      {message && <p role="status" className="text-sm text-[#B6E3C9]">{message}</p>}
      <button className="btn btn-gold" type="submit" disabled={busy}>
        {busy ? "Sending..." : "Send response"}
      </button>
    </form>
  );
}
