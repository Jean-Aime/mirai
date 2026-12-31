"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Drawer } from "@/components/admin/Drawer";
import { ConfirmDialog } from "@/components/admin/Modal";
import { Notice, PageHeader } from "@/components/admin/ui";
import { StatusBadge } from "@/components/StatusBadge";
import { BuyerOpsPanel, type BuyerOpsSummary } from "@/components/admin/BuyerOpsPanel";
import { apiRequest, errorMessage } from "@/lib/client";
import { formatDay, formatUsd, formatUsdCompact, isOverdue24h, timeAgo } from "@/lib/format";
import {
  CRM_LABELS,
  INTENT_COLORS,
  INTENT_LABELS,
  STATUS_META,
  TIME_LABELS,
  UNIT_STATUSES,
  UNIT_TYPE_LABELS,
  type CrmStatus,
  type EnquiryIntent,
  type Role,
  type TimeOfDay,
  type UnitStatus,
  type UnitType,
} from "@/lib/types";
import type { DashboardKpis } from "@/lib/kpis";

interface MiniUnit {
  id: string;
  status: UnitStatus;
  type: UnitType;
  floor: number;
  columnSlot: string;
  priceUsd: number | null;
  floorLabel: string;
}

interface UpcomingViewing {
  id: string;
  fullName: string;
  unitId: string | null;
  preferredDate: string | null;
  timeOfDay: TimeOfDay | null;
  viewingConfirmedAt: string | null;
  phone: string;
}

interface RecentLead {
  id: string;
  fullName: string;
  intent: EnquiryIntent;
  crmStatus: CrmStatus;
  createdAt: string;
  unitId: string | null;
}

const COLS = ["A", "B", "C", "D"];
const FLOORS = [8, 7, 6, 5, 4, 3, 2, 1];

export function DashboardClient({
  actorRole,
  leadsAllowed,
  canEditUnits,
  kpis,
  units,
  upcoming,
  recentLeads,
  buyerOps = null,
}: {
  actorRole: Role;
  leadsAllowed: boolean;
  canEditUnits: boolean;
  kpis: DashboardKpis;
  units: MiniUnit[];
  upcoming: UpcomingViewing[];
  recentLeads: RecentLead[];
  buyerOps?: BuyerOpsSummary | null;
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [confirmSold, setConfirmSold] = useState<MiniUnit | null>(null);

  const selected = units.find((u) => u.id === selectedId) ?? null;
  const byCell = new Map(units.map((u) => [`${u.floor}:${u.columnSlot}`, u]));

  async function applyStatus(unit: MiniUnit, status: UnitStatus) {
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/admin/residences/${encodeURIComponent(unit.id)}`, {
        method: "PATCH",
        body: { status },
      });
      setConfirmSold(null);
      setSelectedId(null);
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
      setConfirmSold(null);
    } finally {
      setBusy(false);
    }
  }

  function quickStatus(unit: MiniUnit, status: UnitStatus) {
    if (status === unit.status) return;
    if (unit.status === "SOLD" && status === "AVAILABLE") {
      setConfirmSold(unit);
      return;
    }
    void applyStatus(unit, status);
  }

  async function confirmViewing(lead: UpcomingViewing) {
    setQueueError(null);
    try {
      await apiRequest(`/api/admin/enquiries/${lead.id}`, {
        method: "PATCH",
        body: { confirmViewing: true },
      });
      router.refresh();
    } catch (e) {
      setQueueError(errorMessage(e));
    }
  }

  const pipelinePct = kpis.total ? Math.min(100, Math.round((kpis.available / kpis.total) * 100)) : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Executive overview"
        title="Operations dashboard"
        description="Live buyer onboarding, payment verification and property inventory in one place. Every change here updates the buyer portal and public site immediately."
        actions={
          <>
            <Link href="/admin/buyers/settings" className="btn btn-ghost btn-sm">
              Program settings
            </Link>
            <Link href="/admin/residences" className="btn btn-primary btn-sm">
              Manage residences
            </Link>
          </>
        }
      />

      {buyerOps && <BuyerOpsPanel ops={buyerOps} />}

      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow text-[10px]" style={{ color: "#8E7038" }}>PROPERTY & SALES</p>
          <h2 className="display mt-1.5 text-[22px] leading-tight text-[#202321]" style={{ color: "#202321" }}>Inventory and enquiries</h2>
        </div>
        <Link href="/admin/enquiries" className="text-[11.5px] font-semibold text-[#244A3B] hover:underline" style={{ color: "#244A3B" }}>
          Open CRM →
        </Link>
      </div>

      {/* KPI strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="label mb-0">Available units</span>
            <span className="chip">{pipelinePct}% of inventory</span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="display text-[40px] leading-none text-white">{kpis.available}</span>
            <span className="text-lg text-[#5C7288]">/ {kpis.total}</span>
          </div>
          <div className="mt-3 text-xs text-[#8CA3BA]">
            {kpis.availableByType.TWO_BR} × 2BR · {kpis.availableByType.THREE_BR} × 3BR ·{" "}
            {kpis.availableByType.PENTHOUSE} × PH
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-[#136F48]"
              style={{ width: `${pipelinePct}%` }}
            />
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="label mb-0">Sold &amp; booked</span>
            <span className="chip">of {kpis.total} units</span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="display text-[40px] leading-none text-white">{kpis.soldBookedPct}%</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#8CA3BA]">
            <span>{kpis.booked} Booked</span>
            <span>{kpis.sold} Sold</span>
            <span>{kpis.reserved} Reserved</span>
          </div>
          <div className="mt-3 flex gap-1.5">
            {UNIT_STATUSES.map((status) => (
              <div
                key={status}
                className="h-1.5 flex-1 rounded-full"
                style={{
                  backgroundColor: STATUS_META[status].color,
                  opacity: kpis[status.toLowerCase() as "available" | "reserved" | "booked" | "sold" | "unavailable"] > 0 ? 1 : 0.25,
                }}
                title={`${STATUS_META[status].label}: ${kpis[status.toLowerCase() as "available" | "reserved" | "booked" | "sold" | "unavailable"]}`}
              />
            ))}
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="label mb-0">Active pipeline value</span>
            <span className="chip">USD</span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="display text-[40px] leading-none text-white">
              {formatUsdCompact(kpis.pipelineValueUsd)}
            </span>
          </div>
          <div className="mt-3 text-xs text-[#8CA3BA]">
            Available + Reserved + Booked · {formatUsd(kpis.pipelineValueUsd)}
          </div>
          <div className="mt-3 text-[11px] text-[#5C7288]">
            Excludes Sold and Unavailable units.
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="label mb-0">Open enquiries</span>
            {leadsAllowed ? (
              kpis.overdueEnquiries > 0 ? (
                <span
                  className="chip border-[#C82829]/50 bg-[#C82829]/15 text-[#FFB4B4]"
                  title="New leads older than 24 hours"
                >
                  24h SLA · {kpis.overdueEnquiries} overdue
                </span>
              ) : (
                <span className="chip border-[#136F48]/50 bg-[#136F48]/15 text-[#9BE3C1]">
                  SLA on track
                </span>
              )
            ) : (
              <span className="chip">Restricted</span>
            )}
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="display text-[40px] leading-none text-white">
              {leadsAllowed ? kpis.openEnquiries : "—"}
            </span>
          </div>
          <div className="mt-3 text-xs text-[#8CA3BA]">
            {leadsAllowed
              ? "New + Viewing scheduled leads."
              : "Lead visibility is limited to Sales and Super Admin."}
          </div>
        </div>
      </div>

      {/* Matrix + side column */}
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        <section className="card p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="display text-xl text-white">Building matrix</h2>
              <p className="mt-0.5 text-xs text-[#8CA3BA]">
                Click a cell to change its status. Floors 8 down to 1.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {UNIT_STATUSES.map((status) => (
                <span key={status} className="inline-flex items-center gap-1.5 text-[11px] text-[#8CA3BA]">
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: STATUS_META[status].color }}
                  />
                  {STATUS_META[status].label}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-[52px_repeat(4,minmax(0,1fr))] gap-1.5 sm:grid-cols-[68px_repeat(4,minmax(0,1fr))]">
            <div />
            {COLS.map((col) => (
              <div key={col} className="pb-1 text-center text-[10px] font-semibold uppercase tracking-[0.16em] text-[#5C7288]">
                Wing {col}
              </div>
            ))}
            {FLOORS.map((floor) => (
              <div key={floor} className="contents">
                <div className="flex items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5C7288]">
                  {floor === 8 ? "PH" : `Fl ${floor}`}
                </div>
                {COLS.map((col) => {
                  const unit = byCell.get(`${floor}:${col}`);
                  if (!unit) {
                    return (
                      <div
                        key={`${floor}-${col}`}
                        className="flex h-10 items-center justify-center rounded-lg border border-dashed border-white/[0.06] text-[10px] text-white/15"
                      >
                        ·
                      </div>
                    );
                  }
                  return (
                    <button
                      key={unit.id}
                      type="button"
                      onClick={() => {
                        setError(null);
                        setSelectedId(unit.id);
                      }}
                      className="flex h-10 items-center justify-center rounded-lg text-[11px] font-semibold text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9FD0F2]"
                      style={{ backgroundColor: STATUS_META[unit.status].color }}
                      title={`${unit.id} · ${STATUS_META[unit.status].label} · ${formatUsd(unit.priceUsd)}`}
                    >
                      {unit.id}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </section>

        <div className="space-y-6">
          {/* Upcoming viewings */}
          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="display text-xl text-white">Upcoming viewings</h2>
                <p className="mt-0.5 text-xs text-[#8CA3BA]">Next {upcoming.length || 0} scheduled slots</p>
              </div>
              {leadsAllowed && (
                <Link href="/admin/enquiries" className="text-xs font-medium text-[#9FD0F2] hover:underline">
                  View CRM →
                </Link>
              )}
            </div>

            {!leadsAllowed ? (
              <Notice kind="info">Viewing details are visible to the Sales Manager and Super Admin.</Notice>
            ) : upcoming.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-[#8CA3BA]">
                No scheduled viewings yet. Leads marked “Viewing scheduled” appear here.
              </p>
            ) : (
              <div className="space-y-2.5">
                {upcoming.map((lead) => (
                  <div
                    key={lead.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0A1622]/50 px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-white">{lead.fullName}</span>
                        {lead.unitId && <span className="chip">Unit {lead.unitId}</span>}
                      </div>
                      <div className="mt-1 text-[11px] text-[#8CA3BA]">
                        {formatDay(lead.preferredDate)}
                        {lead.timeOfDay ? ` · ${TIME_LABELS[lead.timeOfDay]}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {lead.viewingConfirmedAt ? (
                        <span className="chip border-[#136F48]/50 bg-[#136F48]/15 text-[#9BE3C1]">
                          Confirmed ✓
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => void confirmViewing(lead)}
                        >
                          Confirm viewing
                        </button>
                      )}
                      <Link
                        href={`/admin/enquiries?lead=${lead.id}`}
                        className="text-[11px] font-medium text-[#9FD0F2] hover:underline"
                      >
                        Open
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {queueError && (
              <div className="mt-3">
                <Notice>{queueError}</Notice>
              </div>
            )}
          </section>

          {/* Recent enquiries */}
          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="display text-xl text-white">Recent enquiries</h2>
                <p className="mt-0.5 text-xs text-[#8CA3BA]">Latest five submissions</p>
              </div>
            </div>
            {!leadsAllowed ? (
              <Notice kind="info">Lead details are visible to the Sales Manager and Super Admin.</Notice>
            ) : recentLeads.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-[#8CA3BA]">
                No enquiries yet.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {recentLeads.map((lead) => (
                  <Link
                    key={lead.id}
                    href={`/admin/enquiries?lead=${lead.id}`}
                    className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:text-white"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-[#E8EEF5]">{lead.fullName}</span>
                        {lead.unitId && <span className="chip">Unit {lead.unitId}</span>}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px]">
                        <span
                          className="font-medium"
                          style={{ color: INTENT_COLORS[lead.intent] }}
                        >
                          {INTENT_LABELS[lead.intent]}
                        </span>
                        <span className="text-[#5C7288]">· {timeAgo(lead.createdAt)}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="chip">{CRM_LABELS[lead.crmStatus]}</span>
                      {lead.crmStatus === "NEW" && isOverdue24h(lead.createdAt) && (
                        <span className="text-[10px] font-semibold text-[#FF9B9B]">Over 24h</span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Quick status drawer */}
      <Drawer
        open={!!selected}
        onClose={() => {
          setSelectedId(null);
          setError(null);
        }}
        title={selected ? `Unit ${selected.id}` : "Unit"}
        subtitle={
          selected
            ? `${UNIT_TYPE_LABELS[selected.type]} · ${selected.floorLabel} · ${formatUsd(selected.priceUsd)}`
            : undefined
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <StatusBadge status={selected.status} />
              <span className="text-xs text-[#8CA3BA]">{formatUsd(selected.priceUsd)}</span>
            </div>

            {canEditUnits ? (
              <div>
                <div className="label">Quick status</div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {UNIT_STATUSES.map((status) => (
                    <button
                      key={status}
                      type="button"
                      disabled={busy || status === selected.status}
                      onClick={() => quickStatus(selected, status)}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0A1622]/60 px-3.5 py-3 text-left text-sm font-medium text-white transition hover:border-white/25 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: STATUS_META[status].color }}
                        />
                        {STATUS_META[status].label}
                      </span>
                      {status === selected.status && <span className="text-[10px] text-[#8CA3BA]">Current</span>}
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-[#8CA3BA]">
                  Marking a unit Available requires a price of at least $50,000 — set it in Residences
                  first if the price is empty.
                </p>
              </div>
            ) : (
              <Notice kind="info">
                Read-only: the {actorRole === "CONTENT_EDITOR" ? "Content Editor" : "Viewer"} role cannot
                change unit status or pricing.
              </Notice>
            )}

            {error && <Notice>{error}</Notice>}

            <div className="flex flex-wrap gap-2">
              <Link
                href={`/admin/residences?unit=${encodeURIComponent(selected.id)}`}
                className="btn btn-ghost btn-sm"
                onClick={() => setSelectedId(null)}
              >
                Open full editor
              </Link>
              <a href="/residences" target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                View on public site ↗
              </a>
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={!!confirmSold}
        title="Reopen a sold residence?"
        message={
          confirmSold
            ? `Unit ${confirmSold.id} is marked Sold. Changing it back to Available will make it purchasable on the public site and 3D tour. This is logged in the audit trail.`
            : ""
        }
        confirmLabel="Mark Available"
        busy={busy}
        onCancel={() => setConfirmSold(null)}
        onConfirm={() => {
          if (confirmSold) void applyStatus(confirmSold, "AVAILABLE");
        }}
      />
    </div>
  );
}
