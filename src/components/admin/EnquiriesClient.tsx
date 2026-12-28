"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Drawer } from "@/components/admin/Drawer";
import { ConfirmDialog } from "@/components/admin/Modal";
import { Notice, PageHeader } from "@/components/admin/ui";
import { StatusBadge } from "@/components/StatusBadge";
import { apiRequest, errorMessage } from "@/lib/client";
import {
  cx,
  digitsOnly,
  formatDateTime,
  formatDay,
  formatUsd,
  isOverdue24h,
  timeAgo,
} from "@/lib/format";
import {
  CRM_LABELS,
  CRM_STATUSES,
  INTENT_COLORS,
  INTENT_LABELS,
  REACH_LABELS,
  TIME_LABELS,
  TIMES_OF_DAY,
  type Actor,
  type AgentRow,
  type CallNote,
  type CrmStatus,
  type LeadRow,
  type TimeOfDay,
} from "@/lib/types";

type TabKey = "ALL" | CrmStatus;

interface PendingConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  run: () => Promise<void>;
}

export function EnquiriesClient({
  actor,
  leads,
  agents,
  initialLeadId,
  buyerInvitationsEnabled,
}: {
  actor: Actor;
  leads: LeadRow[];
  agents: AgentRow[];
  initialLeadId: string | null;
  buyerInvitationsEnabled: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("ALL");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialLeadId && leads.some((l) => l.id === initialLeadId) ? initialLeadId : null
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [stage, setStage] = useState<CrmStatus | "">("");
  const [assignee, setAssignee] = useState("");
  const [noteText, setNoteText] = useState("");
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState<TimeOfDay>("MORNING");
  const [expiry, setExpiry] = useState("");
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);
  const [inviteUrl, setInviteUrl] = useState("");
  const [inviteExpiresAt, setInviteExpiresAt] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);

  const selected = leads.find((l) => l.id === selectedId) ?? null;

  useEffect(() => {
    if (selected) {
      setStage(selected.crmStatus);
      setAssignee(selected.assignedToId ?? "");
      setRescheduleDate(selected.preferredDate ?? "");
      setRescheduleTime((selected.timeOfDay as TimeOfDay | null) ?? "MORNING");
      setNoteText("");
      setExpiry("");
      setError(null);
      setNotice(null);
      setInviteUrl("");
      setInviteExpiresAt("");
      setInviteCopied(false);
    }
    // Only reset the local form controls when a different lead is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const counts = useMemo(() => {
    const base: Record<TabKey, number> = {
      ALL: leads.length,
      NEW: 0,
      CONTACTED: 0,
      VIEWING_SCHEDULED: 0,
      RESERVATION_DISCUSSED: 0,
      CLOSED: 0,
    };
    for (const l of leads) base[l.crmStatus] += 1;
    return base;
  }, [leads]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return leads.filter((l) => {
      if (tab !== "ALL" && l.crmStatus !== tab) return false;
      if (!q) return true;
      return (
        l.fullName.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        (l.unitId ?? "").toLowerCase().includes(q)
      );
    });
  }, [leads, tab, query]);

  const exportHref = useMemo(() => {
    const params = new URLSearchParams();
    if (tab !== "ALL") params.set("status", tab);
    if (query.trim()) params.set("q", query.trim());
    const qs = params.toString();
    return `/api/admin/enquiries/export${qs ? `?${qs}` : ""}`;
  }, [tab, query]);

  async function patch(body: Record<string, unknown>, successMessage?: string) {
    if (!selected) return false;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/admin/enquiries/${selected.id}`, { method: "PATCH", body });
      if (
        (typeof body.crmStatus === "string" && body.crmStatus !== "RESERVATION_DISCUSSED") ||
        body.confirmViewing === true ||
        body.reschedule
      ) {
        setInviteUrl("");
        setInviteExpiresAt("");
        setInviteCopied(false);
      }
      if (successMessage) setNotice(successMessage);
      router.refresh();
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveCrm() {
    if (!selected || !stage) return;
    await patch(
      { crmStatus: stage, assignedToId: assignee || null },
      "CRM stage and assignment saved."
    );
  }

  async function addNote() {
    if (!noteText.trim()) {
      setError("Write a note first.");
      return;
    }
    const ok = await patch({ addNote: noteText.trim() }, "Call note added.");
    if (ok) setNoteText("");
  }

  async function confirmViewing() {
    await patch({ confirmViewing: true }, "Viewing confirmed.");
  }

  async function reschedule() {
    if (!rescheduleDate) {
      setError("Choose a preferred day first.");
      return;
    }
    await patch(
      { reschedule: { preferredDate: rescheduleDate, timeOfDay: rescheduleTime } },
      "Viewing rescheduled and sent back to the viewing queue."
    );
  }

  async function createBuyerInvitation() {
    if (!selected) return;
    setInviteBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiRequest<{ token: string; expiresAt: string }>(
        `/api/admin/enquiries/${encodeURIComponent(selected.id)}/buyer-invitation`,
        { method: "POST" }
      );
      setInviteUrl(`${window.location.origin}/account/invite#token=${encodeURIComponent(result.token)}`);
      setInviteExpiresAt(result.expiresAt);
      setInviteCopied(false);
      setNotice("Invitation link created. Copy and deliver it directly to the qualified buyer; it will be shown only in this drawer.");
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setInviteBusy(false);
    }
  }

  async function copyBuyerInvitation() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setInviteCopied(true);
    } catch {
      setError("Could not copy the invitation link. Select and copy the link manually.");
    }
  }

  async function markReserved() {
    if (!selected || !selected.unit) return;
    const lead = selected;
    const unit = lead.unit!;
    const body = {
      status: "RESERVED",
      linkedEnquiryId: lead.id,
      reservationExpiresAt: expiry ? new Date(expiry).toISOString() : null,
    };
    const run = async () => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        await apiRequest(`/api/admin/residences/${encodeURIComponent(unit.id)}`, {
          method: "PATCH",
          body,
        });
        setConfirm(null);
        setNotice(`Unit ${unit.id} is now Reserved and linked to ${lead.fullName}.`);
        router.refresh();
      } catch (e) {
        setError(errorMessage(e));
        setConfirm(null);
      } finally {
        setBusy(false);
      }
    };
    if (unit.status === "SOLD") {
      setConfirm({
        title: "Reserve a sold residence?",
        message: `Unit ${unit.id} is currently Sold. Moving it to Reserved reopens it in the active pipeline and on the public site.`,
        confirmLabel: "Mark Reserved",
        run,
      });
      return;
    }
    await run();
  }

  const waText = selected
    ? `Hello ${selected.fullName}, this is ${actor.name} from MIRAI Golf View Apartment. Thank you for your enquiry${selected.unitId ? ` about unit ${selected.unitId}` : ""}. When would be a good time to talk?`
    : "";
  const waHref = selected
    ? `https://wa.me/${digitsOnly(selected.phone)}?text=${encodeURIComponent(waText)}`
    : "#";
  const mailHref = selected
    ? `mailto:${selected.email}?subject=${encodeURIComponent("Your MIRAI Golf View Apartment enquiry")}&body=${encodeURIComponent(waText)}`
    : "#";

  const notes: CallNote[] = Array.isArray(selected?.internalNotes) ? selected!.internalNotes! : [];

  return (
    <div>
      <PageHeader
        eyebrow="Sales CRM"
        title="Enquiries, viewings & reservations"
        description="Every submission from /enquire, /location, /amenities, /buying and /3d-design lands here with a 24-hour first-response target."
        actions={
          <a href={exportHref} className="btn btn-ghost btn-sm" download>
            Export CSV
          </a>
        }
      />

      {/* Filter tabs */}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {(["ALL", ...CRM_STATUSES] as TabKey[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cx(
              "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
              tab === key
                ? "border-[#9FD0F2]/60 bg-[#9FD0F2]/15 text-[#D6ECFC]"
                : "border-white/10 text-[#8CA3BA] hover:border-white/25 hover:text-white"
            )}
          >
            {key === "ALL" ? "All" : CRM_LABELS[key]}
            <span className="ml-1.5 text-[10px] opacity-70">{counts[key]}</span>
          </button>
        ))}
      </div>

      <div className="card mb-5 flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[200px] flex-1">
          <div className="label">Search leads</div>
          <input
            className="input"
            placeholder="Name, email, phone or unit code"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="pb-1 text-xs text-[#8CA3BA]">
          Showing <span className="font-semibold text-white">{filtered.length}</span> of {leads.length}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-[10px] uppercase tracking-[0.14em] text-[#5C7288]">
                <th className="px-4 py-3 font-semibold">Lead</th>
                <th className="px-4 py-3 font-semibold">Intent</th>
                <th className="px-4 py-3 font-semibold">Stage</th>
                <th className="px-4 py-3 font-semibold">Residence</th>
                <th className="px-4 py-3 font-semibold">Preferred viewing</th>
                <th className="px-4 py-3 font-semibold">Assigned</th>
                <th className="px-4 py-3 font-semibold">Received</th>
                <th className="px-4 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((lead) => {
                const overdue = lead.crmStatus === "NEW" && isOverdue24h(lead.createdAt);
                return (
                  <tr
                    key={lead.id}
                    onClick={() => setSelectedId(lead.id)}
                    className="cursor-pointer border-b border-white/[0.05] transition-colors last:border-0 hover:bg-white/[0.03]"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">{lead.fullName}</div>
                      <div className="text-[11px] text-[#8CA3BA]">{lead.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-medium"
                        style={{ color: INTENT_COLORS[lead.intent] }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: INTENT_COLORS[lead.intent] }}
                        />
                        {INTENT_LABELS[lead.intent]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="chip">{CRM_LABELS[lead.crmStatus]}</span>
                    </td>
                    <td className="px-4 py-3">
                      {lead.unitId ? (
                        <span className="chip">Unit {lead.unitId}</span>
                      ) : (
                        <span className="text-xs text-[#5C7288]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#C9D6E4]">
                      {lead.preferredDate ? (
                        <>
                          <div>{formatDay(lead.preferredDate)}</div>
                          <div className="text-[#8CA3BA]">
                            {lead.timeOfDay
                              ? TIME_LABELS[lead.timeOfDay as TimeOfDay] ?? lead.timeOfDay
                              : "Time flexible"}
                            {lead.viewingConfirmedAt ? " · Confirmed ✓" : ""}
                          </div>
                        </>
                      ) : (
                        <span className="text-[#5C7288]">Not scheduled</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#C9D6E4]">
                      {lead.assignedTo?.name ?? <span className="text-[#5C7288]">Unassigned</span>}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="text-[#C9D6E4]">{timeAgo(lead.createdAt)}</div>
                      {overdue && (
                        <div className="mt-1 inline-flex items-center gap-1 rounded-full border border-[#C82829]/50 bg-[#C82829]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FFB4B4]">
                          24h SLA overdue
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId(lead.id);
                        }}
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-[#8CA3BA]">
                    No leads match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Lead drawer */}
      <Drawer
        open={!!selected}
        onClose={() => {
          if (busy || inviteBusy) return;
          setSelectedId(null);
          setError(null);
          setNotice(null);
        }}
        title={selected?.fullName ?? "Lead"}
        subtitle={
          selected ? (
            <span className="flex flex-wrap items-center gap-2">
              <span
                className="font-medium"
                style={{ color: INTENT_COLORS[selected.intent] }}
              >
                {INTENT_LABELS[selected.intent]}
              </span>
              <span className="text-white/20">·</span>
              <span>{formatDateTime(selected.createdAt)}</span>
              <span className="text-white/20">·</span>
              <span>{selected.sourcePath}</span>
            </span>
          ) : undefined
        }
      >
        {selected && (
          <div className="space-y-6">
            {error && <Notice>{error}</Notice>}
            {notice && <Notice kind="success">{notice}</Notice>}

            {/* Contact */}
            <section className="grid gap-3 rounded-2xl border border-white/[0.07] bg-[#0A1622]/50 p-4 sm:grid-cols-2">
              <div>
                <div className="label">Email</div>
                <a href={`mailto:${selected.email}`} className="text-sm text-[#9FD0F2] hover:underline">
                  {selected.email}
                </a>
              </div>
              <div>
                <div className="label">Phone</div>
                <a href={`tel:${selected.phone}`} className="text-sm text-[#E8EEF5] hover:underline">
                  {selected.phone}
                </a>
              </div>
              <div>
                <div className="label">Prefers contact by</div>
                <div className="text-sm text-[#C9D6E4]">
                  {selected.reachBy
                    ? REACH_LABELS[selected.reachBy as keyof typeof REACH_LABELS] ?? selected.reachBy
                    : "Not specified"}
                </div>
              </div>
              <div>
                <div className="label">Linked residence</div>
                <div className="flex items-center gap-2 text-sm text-[#C9D6E4]">
                  {selected.unit ? (
                    <>
                      <span className="font-medium text-white">{selected.unit.id}</span>
                      <StatusBadge status={selected.unit.status} />
                      <span className="text-xs text-[#8CA3BA]">{formatUsd(selected.unit.priceUsd)}</span>
                    </>
                  ) : (
                    <span className="text-[#5C7288]">No unit linked</span>
                  )}
                </div>
              </div>
            </section>

            {/* Message */}
            <section>
              <div className="label">Message from the buyer</div>
              <div className="rounded-2xl border border-white/[0.07] bg-[#0A1622]/50 p-4 text-sm leading-relaxed text-[#C9D6E4]">
                {selected.notes ? selected.notes : <span className="text-[#5C7288]">No message included.</span>}
              </div>
            </section>

            {/* One-click actions */}
            <section>
              <div className="label">Quick actions</div>
              <div className="flex flex-wrap gap-2">
                <a href={waHref} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                  Open WhatsApp ↗
                </a>
                <a href={mailHref} className="btn btn-ghost btn-sm">
                  Send email
                </a>
              </div>
              <div className="mt-3 rounded-2xl border border-white/[0.07] bg-[#0A1622]/50 p-4">
                <div className="text-sm font-medium text-white">Temporary internal hold</div>
                {selected.unit ? (
                  <>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#8CA3BA]">
                      This changes public availability and is only an internal hold, not buyer approval or a confirmed sale. You can add an expiry.
                    </p>
                    <div className="mt-3 flex flex-wrap items-end gap-2">
                      <div className="min-w-[200px] flex-1">
                        <div className="label">Hold expiry (optional)</div>
                        <input
                          type="datetime-local"
                          className="input"
                          value={expiry}
                          onChange={(e) => setExpiry(e.target.value)}
                          disabled={busy}
                        />
                      </div>
                      <button
                        type="button"
                        className="btn btn-gold btn-sm"
                        onClick={() => void markReserved()}
                        disabled={busy || selected.unit.status === "RESERVED"}
                      >
                        {selected.unit.status === "RESERVED" ? "Already on hold" : `Place hold on ${selected.unit.id}`}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="mt-1 text-[11px] leading-relaxed text-[#8CA3BA]">
                    This lead is not linked to a residence. Link one from the Enquiries form on the public
                    site, or open the unit in Residences and pick this lead there.
                  </p>
                )}
              </div>
            </section>

            {(selected.buyerInvitation || selected.crmStatus === "RESERVATION_DISCUSSED") && (
              <section>
                <div className="label">Buyer portal access</div>
                <div className="rounded-2xl border border-[#C9A45C]/20 bg-[#0A1622]/50 p-4">
                  {selected.buyerInvitation?.acceptedAt ? (
                    <p className="text-sm text-[#B6E3C9]">Invitation accepted. Buyer account is active; reservation review remains a separate step.</p>
                  ) : selected.buyerInvitation?.revokedAt ? (
                    <p className="text-sm text-[#C9D6E4]">Previous invitation was revoked.</p>
                  ) : selected.buyerInvitation ? (
                    <p className="text-sm text-[#C9D6E4]">
                      Invitation {new Date(selected.buyerInvitation.expiresAt) <= new Date() ? "expired" : "issued"} · expires {formatDateTime(selected.buyerInvitation.expiresAt)}.
                      {inviteUrl ? " A fresh link is available below." : " Reissuing creates a new link and invalidates the previous one."}
                    </p>
                  ) : (
                    <p className="text-sm text-[#C9D6E4]">
                      Invite only after you have spoken with and qualified this lead. Their enquiry will not be treated as an approved sale.
                    </p>
                  )}
                  {!selected.buyerInvitation?.acceptedAt && (
                    <>
                      <button
                        type="button"
                        className="btn btn-gold btn-sm mt-3"
                        onClick={() => void createBuyerInvitation()}
                        disabled={inviteBusy || busy || selected.crmStatus !== "RESERVATION_DISCUSSED" || !buyerInvitationsEnabled}
                      >
                        {inviteBusy
                          ? "Creating link…"
                          : selected.buyerInvitation
                            ? "Create new invitation link"
                            : "Invite to buyer portal"}
                      </button>
                      {selected.crmStatus !== "RESERVATION_DISCUSSED" && (
                        <p className="mt-2 text-xs text-[#8CA3BA]">Save the CRM stage as “Reservation discussed” before creating an invitation.</p>
                      )}
                      {!buyerInvitationsEnabled && (
                        <p className="mt-2 text-xs text-[#8CA3BA]">Invitations are currently available in local development only.</p>
                      )}
                    </>
                  )}
                  {inviteUrl && (
                    <div className="mt-4 border-t border-white/10 pt-4">
                      <label className="label" htmlFor="buyer-invitation-url">One-time invitation link</label>
                      <input id="buyer-invitation-url" className="input text-xs" readOnly value={inviteUrl} onFocus={(event) => event.currentTarget.select()} />
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copyBuyerInvitation()}>
                          {inviteCopied ? "Copied" : "Copy link"}
                        </button>
                        <span className="text-xs text-[#8CA3BA]">
                          Expires {inviteExpiresAt ? formatDateTime(inviteExpiresAt) : "in 48 hours"}. Deliver it directly and securely; it is not emailed automatically.
                        </span>
                      </div>
                    </div>
                  )}
                  <p className="mt-3 text-xs leading-5 text-[#8CA3BA]">
                    Accepting the invite creates portal access, not an approved reservation. Staff review, agreement and payment steps remain separate.
                  </p>
                </div>
              </section>
            )}

            {/* CRM stage */}
            <section>
              <div className="label">Pipeline</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="label">Stage</div>
                  <select
                    className="input"
                    value={stage}
                    onChange={(e) => setStage(e.target.value as CrmStatus)}
                    disabled={busy}
                  >
                    {CRM_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {CRM_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="label">Assigned agent</div>
                  <select
                    className="input"
                    value={assignee}
                    onChange={(e) => setAssignee(e.target.value)}
                    disabled={busy}
                  >
                    <option value="">Unassigned</option>
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.role === "SUPER_ADMIN" ? "Super Admin" : "Sales Manager"})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm mt-3"
                onClick={() => void saveCrm()}
                disabled={busy}
              >
                {busy ? "Saving…" : "Save pipeline"}
              </button>
            </section>

            {/* Viewing */}
            <section>
              <div className="label">Viewing</div>
              <div className="rounded-2xl border border-white/[0.07] bg-[#0A1622]/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-[#C9D6E4]">
                    {selected.preferredDate ? (
                      <>
                        {formatDay(selected.preferredDate)}
                        {selected.timeOfDay
                          ? ` · ${TIME_LABELS[selected.timeOfDay as TimeOfDay] ?? selected.timeOfDay}`
                          : ""}
                      </>
                    ) : (
                      <span className="text-[#5C7288]">No preferred slot yet</span>
                    )}
                  </div>
                  {selected.viewingConfirmedAt ? (
                    <span className="chip border-[#136F48]/50 bg-[#136F48]/15 text-[#9BE3C1]">
                      Confirmed {formatDateTime(selected.viewingConfirmedAt)}
                    </span>
                  ) : selected.preferredDate ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => void confirmViewing()}
                      disabled={busy}
                    >
                      Confirm viewing
                    </button>
                  ) : null}
                </div>

                <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-white/[0.06] pt-4">
                  <div>
                    <div className="label">New day</div>
                    <input
                      type="date"
                      className="input"
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      disabled={busy}
                    />
                  </div>
                  <div>
                    <div className="label">Time of day</div>
                    <select
                      className="input"
                      value={rescheduleTime}
                      onChange={(e) => setRescheduleTime(e.target.value as TimeOfDay)}
                      disabled={busy}
                    >
                      {TIMES_OF_DAY.map((t) => (
                        <option key={t} value={t}>
                          {TIME_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void reschedule()}
                    disabled={busy}
                  >
                    {selected.viewingConfirmedAt ? "Reschedule viewing" : "Set / reschedule"}
                  </button>
                </div>
              </div>
            </section>

            {/* Internal notes */}
            <section>
              <div className="label">Internal call notes</div>
              {notes.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 px-4 py-4 text-xs text-[#8CA3BA]">
                  No internal notes yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {notes
                    .slice()
                    .reverse()
                    .map((n, i) => (
                      <li key={`${n.at}-${i}`} className="rounded-xl border border-white/[0.07] bg-[#0A1622]/50 px-3.5 py-3">
                        <div className="text-sm leading-relaxed text-[#E8EEF5]">{n.text}</div>
                        <div className="mt-1 text-[11px] text-[#8CA3BA]">
                          {n.by} · {formatDateTime(n.at)}
                        </div>
                      </li>
                    ))}
                </ul>
              )}
              <div className="mt-3">
                <textarea
                  className="input min-h-[76px]"
                  placeholder="Log a call, a follow-up or a buyer preference…"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  disabled={busy}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm mt-2"
                  onClick={() => void addNote()}
                  disabled={busy || !noteText.trim()}
                >
                  Add note
                </button>
              </div>
            </section>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title ?? ""}
        message={confirm?.message ?? ""}
        confirmLabel={confirm?.confirmLabel}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm) void confirm.run();
        }}
      />
    </div>
  );
}
