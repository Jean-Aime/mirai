"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function CancelReservationButton({ id }: { id: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function cancel() {
    if (!window.confirm("Cancel this residence request? The request and its history will be retained.")) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/account/reservations/${encodeURIComponent(id)}`, { method: "DELETE" });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "This request could not be cancelled.");
        return;
      }
      router.refresh();
    } catch {
      setError("This request could not be cancelled. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button className="btn btn-ghost" type="button" onClick={cancel} disabled={busy}>{busy ? "Cancelling..." : "Cancel request"}</button>
      {error && <p role="alert" className="mt-2 text-xs text-[#FFB4B4]">{error}</p>}
    </div>
  );
}
