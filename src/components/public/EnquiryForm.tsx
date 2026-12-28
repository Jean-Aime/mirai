"use client";

import { useState, type FormEvent } from "react";
import { INTENT_COLORS, INTENT_LABELS, ENQUIRY_INTENTS, TIME_LABELS, TIMES_OF_DAY, REACH_LABELS, REACH_OPTIONS, type EnquiryIntent, type ReachBy, type TimeOfDay } from "@/lib/types";
import { cx } from "@/lib/format";

interface UnitOption {
  id: string;
  label: string;
}

export function EnquiryForm({
  sourcePath,
  idPrefix,
  units,
  defaultUnitId,
  defaultIntent = "VIEWING",
  whatsapp,
  frontendOnly,
}: {
  sourcePath: string;
  idPrefix?: string;
  units: UnitOption[];
  defaultUnitId?: string | null;
  defaultIntent?: EnquiryIntent;
  whatsapp: string;
  frontendOnly: boolean;
}) {
  const initialUnit = defaultUnitId && units.some((u) => u.id === defaultUnitId) ? defaultUnitId : "";
  const fieldPrefix = idPrefix ?? sourcePath;

  const [intent, setIntent] = useState<EnquiryIntent>(defaultIntent);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [unitId, setUnitId] = useState(initialUnit);
  const [preferredDate, setPreferredDate] = useState("");
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay | "">("");
  const [reachBy, setReachBy] = useState<ReachBy | "">("WHATSAPP");
  const [notes, setNotes] = useState("");
  const [company, setCompany] = useState(""); // honeypot
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const today = new Date().toISOString().slice(0, 10);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (frontendOnly) return;

    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (phone.trim().length < 6) {
      setError("Please enter a valid phone number.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/enquire", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent,
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          unitId: unitId || undefined,
          preferredDate: preferredDate || undefined,
          timeOfDay: timeOfDay || undefined,
          reachBy: reachBy || undefined,
          notes: notes.trim() || undefined,
          sourcePath,
          company,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          data && typeof data.error === "string"
            ? data.error
            : "We could not send your enquiry. Please try again or message us on WhatsApp."
        );
      }
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setSent(false);
    setNotes("");
    setPreferredDate("");
    setTimeOfDay("");
    setUnitId(initialUnit);
  }

  if (sent) {
    return (
      <div className="card p-7 text-center sm:p-9">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#136F48] text-xl text-white">
          ✓
        </div>
        <h3 className="display mt-5 text-2xl text-white">Thank you, {fullName.trim().split(/\s+/)[0]}.</h3>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#B9C8D8]">
          Your enquiry has reached our sales team. We reply within one working day. For a faster
          answer, message us on WhatsApp and mention your name.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <a
            href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(
              `Hello MIRAI Golf View Apartment, I am ${fullName.trim()}. I just sent an enquiry on your website.`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-gold btn-sm"
          >
            Message us on WhatsApp
          </a>
          <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>
            Send another enquiry
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card p-6 sm:p-7" noValidate>
      {frontendOnly && (
        <div
          role="status"
          className="mb-5 rounded-xl border border-[#C9A45C]/40 bg-[#C9A45C]/10 px-4 py-3 text-sm text-[#E7D3A8]"
        >
          This is a visual preview. Enquiry submissions are not connected yet.
        </div>
      )}

      {/* Honeypot: hidden from humans, tempting for bots. */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor={`company-${fieldPrefix}`}>Company</label>
        <input
          id={`company-${fieldPrefix}`}
          tabIndex={-1}
          autoComplete="off"
          value={company}
          onChange={(e) => setCompany(e.target.value)}
        />
      </div>

      <div className="label">I would like to</div>
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Enquiry type">
        {ENQUIRY_INTENTS.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={intent === option}
            onClick={() => setIntent(option)}
            disabled={frontendOnly}
            className={cx(
              "flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left text-[13px] font-medium transition-colors",
              intent === option
                ? "border-[#9FD0F2]/70 bg-[#9FD0F2]/10 text-white"
                : "border-white/10 text-[#B9C8D8] hover:border-white/25"
            )}
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: INTENT_COLORS[option] }}
            />
            {INTENT_LABELS[option]}
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`name-${fieldPrefix}`}>Full name *</label>
          <input
            id={`name-${fieldPrefix}`}
            className="input"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
            autoComplete="name"
            disabled={busy || frontendOnly}
            required
          />
        </div>
        <div>
          <label className="label" htmlFor={`email-${fieldPrefix}`}>Email *</label>
          <input
            id={`email-${fieldPrefix}`}
            type="email"
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            disabled={busy || frontendOnly}
            required
          />
        </div>
        <div>
          <label className="label" htmlFor={`phone-${fieldPrefix}`}>Phone / WhatsApp *</label>
          <input
            id={`phone-${fieldPrefix}`}
            type="tel"
            className="input"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+250 7…"
            autoComplete="tel"
            disabled={busy || frontendOnly}
            required
          />
        </div>
        <div>
          <label className="label" htmlFor={`unit-${fieldPrefix}`}>Residence of interest</label>
          <select
            id={`unit-${fieldPrefix}`}
            className="input"
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            disabled={busy || frontendOnly}
          >
            <option value="">Not sure yet</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-white/[0.07] bg-[#0A1622]/40 p-4">
        <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8CA3BA]">
          Preferred viewing (optional)
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor={`date-${fieldPrefix}`}>Day</label>
            <input
              id={`date-${fieldPrefix}`}
              type="date"
              className="input"
              min={today}
              value={preferredDate}
              onChange={(e) => setPreferredDate(e.target.value)}
              disabled={busy || frontendOnly}
            />
          </div>
          <div>
            <label className="label" htmlFor={`time-${fieldPrefix}`}>Time of day</label>
            <select
              id={`time-${fieldPrefix}`}
              className="input"
              value={timeOfDay}
              onChange={(e) => setTimeOfDay(e.target.value as TimeOfDay | "")}
              disabled={busy || frontendOnly}
            >
              <option value="">Any time</option>
              {TIMES_OF_DAY.map((t) => (
                <option key={t} value={t}>
                  {TIME_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor={`reach-${fieldPrefix}`}>Reach me by</label>
            <select
              id={`reach-${fieldPrefix}`}
              className="input"
              value={reachBy}
              onChange={(e) => setReachBy(e.target.value as ReachBy | "")}
              disabled={busy || frontendOnly}
            >
              <option value="">No preference</option>
              {REACH_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {REACH_LABELS[r]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="mt-5">
        <label className="label" htmlFor={`notes-${fieldPrefix}`}>Message</label>
        <textarea
          id={`notes-${fieldPrefix}`}
          className="input min-h-[96px]"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Tell us what you are looking for — budget, floor, view, timing, or any question."
          disabled={busy || frontendOnly}
        />
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-[#C82829]/50 bg-[#C82829]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#FFB4B4]">
          {error}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xs text-[11px] leading-relaxed text-[#5C7288]">
          By sending this form you agree to our{" "}
          <a href="/privacy" className="text-[#9FD0F2] hover:underline">
            privacy policy
          </a>
          . We never share your details.
        </p>
        <button type="submit" className="btn btn-primary" disabled={busy || frontendOnly}>
          {frontendOnly ? "Enquiries coming soon" : busy ? "Sending…" : "Send enquiry"}
        </button>
      </div>
    </form>
  );
}
