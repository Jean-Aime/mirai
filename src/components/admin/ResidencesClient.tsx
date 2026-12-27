"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Drawer } from "@/components/admin/Drawer";
import { ConfirmDialog } from "@/components/admin/Modal";
import { Notice, PageHeader } from "@/components/admin/ui";
import { StatusBadge } from "@/components/StatusBadge";
import { apiRequest, errorMessage } from "@/lib/client";
import { cx, formatUsd, formatUsdCompact, isoToLocalInput } from "@/lib/format";
import {
  CRM_LABELS,
  STATUS_META,
  UNIT_STATUSES,
  UNIT_TYPE_LABELS,
  UNIT_TYPE_SHORT,
  type Actor,
  type CrmStatus,
  type ResidenceDTO,
  type UnitStatus,
  type UnitType,
} from "@/lib/types";

interface LeadOption {
  id: string;
  fullName: string;
  crmStatus: CrmStatus;
  unitId: string | null;
}

interface UnitForm {
  status: UnitStatus;
  priceUsd: string;
  aspect: string;
  viewLabel: string;
  bedrooms: string;
  bathrooms: string;
  areaSqm: string;
  thumbnailUrl: string;
  floorPlanUrl: string;
  internalNotes: string;
  linkedEnquiryId: string;
  reservationExpiresAt: string;
  id: string;
  type: UnitType;
  floor: string;
  floorLabel: string;
  columnSlot: string;
  meshNodeName: string;
}

interface PendingConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  run: () => Promise<void>;
}

const COLS = ["A", "B", "C", "D"];
const FLOORS = [8, 7, 6, 5, 4, 3, 2, 1];

function unitToForm(unit: ResidenceDTO): UnitForm {
  return {
    status: unit.status,
    priceUsd: unit.priceUsd !== null ? String(unit.priceUsd) : "",
    aspect: unit.aspect,
    viewLabel: unit.viewLabel,
    bedrooms: String(unit.bedrooms),
    bathrooms: String(unit.bathrooms),
    areaSqm: String(unit.areaSqm),
    thumbnailUrl: unit.thumbnailUrl ?? "",
    floorPlanUrl: unit.floorPlanUrl ?? "",
    internalNotes: unit.internalNotes ?? "",
    linkedEnquiryId: unit.linkedEnquiryId ?? "",
    reservationExpiresAt: isoToLocalInput(unit.reservationExpiresAt),
    id: unit.id,
    type: unit.type,
    floor: String(unit.floor),
    floorLabel: unit.floorLabel,
    columnSlot: unit.columnSlot,
    meshNodeName: unit.meshNodeName,
  };
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <div className="label">{label}</div>
      {children}
      {hint && <div className="mt-1.5 text-[11px] leading-relaxed text-[#5C7288]">{hint}</div>}
    </div>
  );
}

export function ResidencesClient({
  actor,
  units,
  leads,
  canEdit,
  canEditStructural,
  canDelete,
  initialUnitId,
}: {
  actor: Actor;
  units: ResidenceDTO[];
  leads: LeadOption[];
  canEdit: boolean;
  canEditStructural: boolean;
  canDelete: boolean;
  initialUnitId: string | null;
}) {
  const router = useRouter();
  const [view, setView] = useState<"table" | "matrix">("table");
  const [statusFilter, setStatusFilter] = useState<"ALL" | UnitStatus>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | UnitType>("ALL");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialUnitId && units.some((u) => u.id === initialUnitId) ? initialUnitId : null
  );
  const [form, setForm] = useState<UnitForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);

  const selected = units.find((u) => u.id === selectedId) ?? null;

  useEffect(() => {
    if (selected) {
      setForm(unitToForm(selected));
      setError(null);
    } else {
      setForm(null);
    }
    // Reset the form only when the selected unit changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const counts = useMemo(() => {
    const base: Record<"ALL" | UnitStatus, number> = {
      ALL: units.length,
      AVAILABLE: 0,
      RESERVED: 0,
      BOOKED: 0,
      SOLD: 0,
      UNAVAILABLE: 0,
    };
    for (const u of units) base[u.status] += 1;
    return base;
  }, [units]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return units.filter((u) => {
      if (statusFilter !== "ALL" && u.status !== statusFilter) return false;
      if (typeFilter !== "ALL" && u.type !== typeFilter) return false;
      if (q && !u.id.toLowerCase().includes(q) && !u.viewLabel.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [units, statusFilter, typeFilter, query]);

  const byCell = new Map(units.map((u) => [`${u.floor}:${u.columnSlot}`, u]));
  const filteredIds = new Set(filtered.map((u) => u.id));

  function set<K extends keyof UnitForm>(key: K, value: UnitForm[K]) {
    setForm((f) => (f ? { ...f, [key]: value } : f));
  }

  function openUnit(id: string) {
    setSelectedId(id);
  }

  function buildPayload(unit: ResidenceDTO, f: UnitForm): Record<string, unknown> | string {
    const price = f.priceUsd.trim() === "" ? null : Number(f.priceUsd);
    if (price !== null && !Number.isFinite(price)) return "Price must be a number.";
    const bedrooms = Number(f.bedrooms);
    const bathrooms = Number(f.bathrooms);
    const areaSqm = Number(f.areaSqm);
    if (!Number.isFinite(bedrooms) || !Number.isFinite(bathrooms) || !Number.isFinite(areaSqm)) {
      return "Bedrooms, bathrooms and area must be numbers.";
    }
    if (f.status === "AVAILABLE" && (price === null || price < 50000)) {
      return "Available units need a price of at least $50,000. Enter a price before saving.";
    }

    const payload: Record<string, unknown> = {
      status: f.status,
      priceUsd: price,
      aspect: f.aspect,
      viewLabel: f.viewLabel,
      bedrooms: Math.round(bedrooms),
      bathrooms: Math.round(bathrooms),
      areaSqm: Math.round(areaSqm),
      thumbnailUrl: f.thumbnailUrl.trim() || null,
      floorPlanUrl: f.floorPlanUrl.trim() || null,
      internalNotes: f.internalNotes.trim() || null,
      linkedEnquiryId: f.linkedEnquiryId || null,
      reservationExpiresAt:
        (f.status === "RESERVED" || f.status === "BOOKED") && f.reservationExpiresAt
          ? new Date(f.reservationExpiresAt).toISOString()
          : null,
    };

    if (canEditStructural) {
      if (f.id.trim() !== unit.id) payload.id = f.id.trim();
      if (f.type !== unit.type) payload.type = f.type;
      if (Number(f.floor) !== unit.floor) payload.floor = Math.round(Number(f.floor));
      if (f.floorLabel.trim() !== unit.floorLabel) payload.floorLabel = f.floorLabel.trim();
      if (f.columnSlot.trim() !== unit.columnSlot) payload.columnSlot = f.columnSlot.trim();
      if (f.meshNodeName.trim() !== unit.meshNodeName) payload.meshNodeName = f.meshNodeName.trim();
    }

    return payload;
  }

  async function doSave(unit: ResidenceDTO, payload: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/admin/residences/${encodeURIComponent(unit.id)}`, {
        method: "PATCH",
        body: payload,
      });
      setConfirm(null);
      setSelectedId(null);
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  }

  function requestSave() {
    if (!selected || !form) return;
    const built = buildPayload(selected, form);
    if (typeof built === "string") {
      setError(built);
      return;
    }
    setError(null);
    const unit = selected;
    if (form.status === "AVAILABLE" && unit.status === "SOLD") {
      setConfirm({
        title: "Reopen a sold residence?",
        message: `Unit ${unit.id} is marked Sold. Changing it back to Available makes it purchasable on the public site and 3D tour again. This action is recorded in the audit log.`,
        confirmLabel: "Mark Available & save",
        run: async () => {
          await doSave(unit, built);
        },
      });
      return;
    }
    void doSave(unit, built);
  }

  function requestDelete() {
    if (!selected) return;
    const unit = selected;
    setConfirm({
      title: `Delete unit ${unit.id}?`,
      message: `This permanently removes unit ${unit.id} from the inventory, public site, 3D view and reports. This cannot be undone.`,
      confirmLabel: "Delete permanently",
      run: async () => {
        setBusy(true);
        setError(null);
        try {
          await apiRequest(`/api/admin/residences/${encodeURIComponent(unit.id)}`, { method: "DELETE" });
          setConfirm(null);
          setSelectedId(null);
          router.refresh();
        } catch (e) {
          setError(errorMessage(e));
          setConfirm(null);
        } finally {
          setBusy(false);
        }
      },
    });
  }

  return (
    <div>
      <PageHeader
        eyebrow="Inventory"
        title="28-Residence Inventory"
        description="Edit status, pricing and descriptions. Saves revalidate the public site, buying page and 3D view within a second."
        actions={
          <>
            <a href="/residences" target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
              View public matrix ↗
            </a>
            <div className="flex rounded-full border border-white/12 bg-[#0F1E2E] p-1">
              <button
                type="button"
                onClick={() => setView("table")}
                className={cx(
                  "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  view === "table" ? "bg-[#9FD0F2] text-[#0A1622]" : "text-[#8CA3BA] hover:text-white"
                )}
              >
                Table view
              </button>
              <button
                type="button"
                onClick={() => setView("matrix")}
                className={cx(
                  "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  view === "matrix" ? "bg-[#9FD0F2] text-[#0A1622]" : "text-[#8CA3BA] hover:text-white"
                )}
              >
                Building matrix
              </button>
            </div>
          </>
        }
      />

      {!canEdit && (
        <div className="mb-5">
          <Notice kind="info">
            Read-only: your role can inspect the inventory but cannot edit status or pricing.
          </Notice>
        </div>
      )}

      {/* Filters */}
      <div className="card mb-5 flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[160px] flex-1">
          <div className="label">Search</div>
          <input
            className="input"
            placeholder="Unit code or view (e.g. C1, hills)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="w-[170px]">
          <div className="label">Status</div>
          <select
            className="input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "ALL" | UnitStatus)}
          >
            <option value="ALL">All statuses ({counts.ALL})</option>
            {UNIT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s].label} ({counts[s]})
              </option>
            ))}
          </select>
        </div>
        <div className="w-[170px]">
          <div className="label">Type</div>
          <select
            className="input"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as "ALL" | UnitType)}
          >
            <option value="ALL">All types</option>
            {(Object.keys(UNIT_TYPE_LABELS) as UnitType[]).map((t) => (
              <option key={t} value={t}>
                {UNIT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div className="pb-1 text-xs text-[#8CA3BA]">
          Showing <span className="font-semibold text-white">{filtered.length}</span> of {units.length}
        </div>
      </div>

      {view === "table" ? (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-[0.14em] text-[#5C7288]">
                  <th className="px-4 py-3 font-semibold">Unit</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Floor</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Price (USD)</th>
                  <th className="px-4 py-3 font-semibold">Aspect / view</th>
                  <th className="px-4 py-3 font-semibold">Updated</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => (
                  <tr
                    key={u.id}
                    onClick={() => openUnit(u.id)}
                    className="cursor-pointer border-b border-white/[0.05] transition-colors last:border-0 hover:bg-white/[0.03]"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white">{u.id}</div>
                      <div className="text-[11px] text-[#5C7288]">{u.meshNodeName}</div>
                    </td>
                    <td className="px-4 py-3 text-[#C9D6E4]">
                      <div>{UNIT_TYPE_LABELS[u.type]}</div>
                      <div className="text-[11px] text-[#5C7288]">
                        {u.bedrooms} bed · {u.bathrooms} bath · {u.areaSqm} m²
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#C9D6E4]">{u.floorLabel}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="px-4 py-3 font-medium text-white">
                      {u.priceUsd !== null ? formatUsd(u.priceUsd) : <span className="text-[#5C7288]">—</span>}
                    </td>
                    <td className="px-4 py-3 text-[#C9D6E4]">
                      <div>{u.viewLabel}</div>
                      <div className="text-[11px] text-[#5C7288]">
                        {u.aspect} · Wing {u.columnSlot}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#8CA3BA]">{u.updatedAt.slice(0, 10)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          openUnit(u.id);
                        }}
                      >
                        {canEdit ? "Edit" : "Inspect"}
                      </button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-sm text-[#8CA3BA]">
                      No residences match these filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap gap-3">
            {UNIT_STATUSES.map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5 text-[11px] text-[#8CA3BA]">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: STATUS_META[s].color }} />
                {STATUS_META[s].label} ({counts[s]})
              </span>
            ))}
          </div>
          <div className="grid grid-cols-[52px_repeat(4,minmax(0,1fr))] gap-2 sm:grid-cols-[76px_repeat(4,minmax(0,1fr))]">
            <div />
            {COLS.map((col) => (
              <div
                key={col}
                className="pb-1 text-center text-[10px] font-semibold uppercase tracking-[0.16em] text-[#5C7288]"
              >
                Wing {col}
              </div>
            ))}
            {FLOORS.map((floor) => (
              <div key={floor} className="contents">
                <div className="flex items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5C7288]">
                  {floor === 8 ? "PH" : `Floor ${floor}`}
                </div>
                {COLS.map((col) => {
                  const unit = byCell.get(`${floor}:${col}`);
                  if (!unit) {
                    return (
                      <div
                        key={`${floor}-${col}`}
                        className="flex h-16 items-center justify-center rounded-xl border border-dashed border-white/[0.06] text-[10px] text-white/15"
                      >
                        ·
                      </div>
                    );
                  }
                  const dim = !filteredIds.has(unit.id);
                  return (
                    <button
                      key={unit.id}
                      type="button"
                      onClick={() => openUnit(unit.id)}
                      className={cx(
                        "flex h-16 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] transition hover:brightness-110 sm:h-20",
                        dim && "opacity-25"
                      )}
                      style={{ backgroundColor: STATUS_META[unit.status].color }}
                      title={`${unit.id} · ${STATUS_META[unit.status].label} · ${formatUsd(unit.priceUsd)}`}
                    >
                      <span className="text-sm font-semibold">{unit.id}</span>
                      <span className="text-[10px] opacity-80">{UNIT_TYPE_SHORT[unit.type]}</span>
                      <span className="text-[10px] font-medium opacity-90">
                        {unit.priceUsd !== null ? formatUsdCompact(unit.priceUsd) : "—"}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Editor drawer */}
      <Drawer
        open={!!selected && !!form}
        onClose={() => {
          if (busy) return;
          setSelectedId(null);
          setError(null);
        }}
        title={selected ? `Unit ${selected.id}` : "Unit"}
        subtitle={
          selected
            ? `${UNIT_TYPE_LABELS[selected.type]} · ${selected.floorLabel} · Wing ${selected.columnSlot}`
            : undefined
        }
        footer={
          form ? (
            <div className="space-y-3">
              {error && <Notice>{error}</Notice>}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {canDelete ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm text-[#FFB4B4]"
                    onClick={requestDelete}
                    disabled={busy}
                  >
                    Delete unit
                  </button>
                ) : (
                  <span className="text-[11px] text-[#5C7288]">Deleting units requires Super Admin.</span>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setSelectedId(null)}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={requestSave}
                    disabled={busy || !canEdit}
                  >
                    {busy ? "Saving…" : "Save changes"}
                  </button>
                </div>
              </div>
            </div>
          ) : null
        }
      >
        {selected && form && (
          <div className="space-y-6">
            {!canEdit && (
              <Notice kind="info">Read-only: your role cannot edit this residence.</Notice>
            )}

            <section>
              <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C9A45C]">
                Availability &amp; pricing
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Status">
                  <select
                    className="input"
                    value={form.status}
                    onChange={(e) => set("status", e.target.value as UnitStatus)}
                    disabled={!canEdit}
                  >
                    {UNIT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_META[s].label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Price (USD)" hint="Available units need a price of at least $50,000.">
                  <input
                    type="number"
                    className="input"
                    min={50000}
                    step={1000}
                    placeholder="e.g. 185000"
                    value={form.priceUsd}
                    onChange={(e) => set("priceUsd", e.target.value)}
                    disabled={!canEdit}
                  />
                </Field>
                <Field label="Link to enquiry lead (optional)">
                  <select
                    className="input"
                    value={form.linkedEnquiryId}
                    onChange={(e) => set("linkedEnquiryId", e.target.value)}
                    disabled={!canEdit || leads.length === 0}
                  >
                    <option value="">No linked lead</option>
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.fullName} · {CRM_LABELS[l.crmStatus]}
                        {l.unitId ? ` · ${l.unitId}` : ""}
                      </option>
                    ))}
                  </select>
                </Field>
                {(form.status === "RESERVED" || form.status === "BOOKED") && (
                  <Field label="Reservation expiry (optional)">
                    <input
                      type="datetime-local"
                      className="input"
                      value={form.reservationExpiresAt}
                      onChange={(e) => set("reservationExpiresAt", e.target.value)}
                      disabled={!canEdit}
                    />
                  </Field>
                )}
              </div>
            </section>

            <section>
              <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C9A45C]">
                Residence details
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Aspect">
                  <input
                    className="input"
                    value={form.aspect}
                    onChange={(e) => set("aspect", e.target.value)}
                    disabled={!canEdit}
                  />
                </Field>
                <Field label="View label">
                  <input
                    className="input"
                    value={form.viewLabel}
                    onChange={(e) => set("viewLabel", e.target.value)}
                    disabled={!canEdit}
                  />
                </Field>
                <div className="grid grid-cols-3 gap-3 sm:col-span-2">
                  <Field label="Bedrooms">
                    <input
                      type="number"
                      className="input"
                      min={0}
                      value={form.bedrooms}
                      onChange={(e) => set("bedrooms", e.target.value)}
                      disabled={!canEdit}
                    />
                  </Field>
                  <Field label="Bathrooms">
                    <input
                      type="number"
                      className="input"
                      min={1}
                      value={form.bathrooms}
                      onChange={(e) => set("bathrooms", e.target.value)}
                      disabled={!canEdit}
                    />
                  </Field>
                  <Field label="Area (m²)">
                    <input
                      type="number"
                      className="input"
                      min={20}
                      value={form.areaSqm}
                      onChange={(e) => set("areaSqm", e.target.value)}
                      disabled={!canEdit}
                    />
                  </Field>
                </div>
                <Field label="Thumbnail URL">
                  <input
                    className="input"
                    placeholder="/images/mirai-living.webp or https://…"
                    value={form.thumbnailUrl}
                    onChange={(e) => set("thumbnailUrl", e.target.value)}
                    disabled={!canEdit}
                  />
                </Field>
                <Field label="Floor plan URL">
                  <input
                    className="input"
                    placeholder="e.g. /images/floorplans/c1.webp"
                    value={form.floorPlanUrl}
                    onChange={(e) => set("floorPlanUrl", e.target.value)}
                    disabled={!canEdit}
                  />
                </Field>
                {form.thumbnailUrl && (
                  <div className="sm:col-span-2">
                    <div className="label">Thumbnail preview</div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={form.thumbnailUrl}
                      alt=""
                      className="h-28 w-44 rounded-xl border border-white/10 object-cover"
                    />
                  </div>
                )}
                <div className="sm:col-span-2">
                  <Field label="Internal notes (not shown publicly)">
                    <textarea
                      className="input min-h-[84px]"
                      value={form.internalNotes}
                      onChange={(e) => set("internalNotes", e.target.value)}
                      disabled={!canEdit}
                      placeholder="Sales context, reservation details, buyer preferences…"
                    />
                  </Field>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[#C82829]/25 bg-[#C82829]/[0.05] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FFB4B4]">
                  Structural fields · Super Admin only
                </h3>
                <span className="text-[10px] text-[#8CA3BA]">{actor.role}</span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#8CA3BA]">
                These values tie a unit to the 3D scene and public links. Changing the unit code or mesh
                node name affects 3D raycasting. Sales Managers see them read-only.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Unit code (id)">
                  <input
                    className="input"
                    value={form.id}
                    onChange={(e) => set("id", e.target.value)}
                    disabled={!canEditStructural}
                  />
                </Field>
                <Field label="Type">
                  <select
                    className="input"
                    value={form.type}
                    onChange={(e) => set("type", e.target.value as UnitType)}
                    disabled={!canEditStructural}
                  >
                    {(Object.keys(UNIT_TYPE_LABELS) as UnitType[]).map((t) => (
                      <option key={t} value={t}>
                        {UNIT_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Floor">
                  <input
                    type="number"
                    className="input"
                    value={form.floor}
                    onChange={(e) => set("floor", e.target.value)}
                    disabled={!canEditStructural}
                  />
                </Field>
                <Field label="Floor label">
                  <input
                    className="input"
                    value={form.floorLabel}
                    onChange={(e) => set("floorLabel", e.target.value)}
                    disabled={!canEditStructural}
                  />
                </Field>
                <Field label="Column slot">
                  <input
                    className="input"
                    value={form.columnSlot}
                    onChange={(e) => set("columnSlot", e.target.value)}
                    disabled={!canEditStructural}
                  />
                </Field>
                <Field label="3D mesh node name">
                  <input
                    className="input"
                    value={form.meshNodeName}
                    onChange={(e) => set("meshNodeName", e.target.value)}
                    disabled={!canEditStructural}
                  />
                </Field>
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
