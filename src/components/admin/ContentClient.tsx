"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog, Modal } from "@/components/admin/Modal";
import { Notice, PageHeader } from "@/components/admin/ui";
import { apiRequest, errorMessage } from "@/lib/client";
import { cx, formatUsd } from "@/lib/format";
import { renderMarkdown } from "@/lib/markdown";
import {
  AMENITY_SLOTS,
  POI_CATEGORIES,
  POI_CATEGORY_LABELS,
  type AmenityDTO,
  type BuyingStep,
  type FaqDTO,
  type MilestoneDTO,
  type PoiCategory,
  type PoiDTO,
} from "@/lib/types";

type Tab = "buying" | "location" | "amenities" | "legal";

interface MilestoneRow {
  key: string;
  id?: string;
  percentage: string;
  title: string;
  subtitle: string;
}

interface FaqRow {
  key: string;
  id?: string;
  question: string;
  answer: string;
  isPublished: boolean;
}

interface PoiForm {
  id?: string;
  name: string;
  category: PoiCategory;
  lat: string;
  lng: string;
  driveMinutes: string;
}

const uid = () => `tmp-${Math.random().toString(36).slice(2, 10)}`;

export function ContentClient({
  canEdit,
  initialTab,
  milestones: milestoneProps,
  faqs: faqProps,
  pois,
  amenities,
  fromPrices,
  site,
  buying,
  legal,
}: {
  canEdit: boolean;
  initialTab: Tab;
  milestones: MilestoneDTO[];
  faqs: FaqDTO[];
  pois: PoiDTO[];
  amenities: AmenityDTO[];
  fromPrices: { twoBr: number; threeBr: number };
  site: { address: string; siteLat: number; siteLng: number };
  buying: {
    handoverLabel: string;
    buyingSteps: BuyingStep[];
    reservingCopy: string;
    buyingAbroadCopy: string;
  };
  legal: {
    developerName: string;
    contractorName: string;
    privacyMd: string;
    termsMd: string;
  };
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function flash(message: string) {
    setError(null);
    setNotice(message);
  }
  function fail(e: unknown) {
    setNotice(null);
    setError(errorMessage(e));
  }
  function switchTab(next: Tab) {
    setTab(next);
    setError(null);
    setNotice(null);
  }

  // -------------------------------------------------------------------------
  // Payment plan
  // -------------------------------------------------------------------------
  const [msRows, setMsRows] = useState<MilestoneRow[]>(
    milestoneProps.map((m) => ({
      key: m.id,
      id: m.id,
      percentage: String(m.percentage),
      title: m.title,
      subtitle: m.subtitle,
    }))
  );
  const [showPreview, setShowPreview] = useState(false);

  const msSum = useMemo(
    () => msRows.reduce((acc, r) => acc + (Number(r.percentage) || 0), 0),
    [msRows]
  );
  const msPctValid = msRows.every((r) => {
    const n = Number(r.percentage);
    return Number.isInteger(n) && n >= 1 && n <= 100;
  });
  const msValid =
    msRows.length >= 1 &&
    msRows.length <= 8 &&
    msSum === 100 &&
    msPctValid &&
    msRows.every((r) => r.title.trim().length > 0);

  function updateMs(key: string, patch: Partial<MilestoneRow>) {
    setMsRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }
  function moveMs(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= msRows.length) return;
    const next = [...msRows];
    [next[index], next[target]] = [next[target], next[index]];
    setMsRows(next);
  }
  function removeMs(key: string) {
    setMsRows((prev) => prev.filter((r) => r.key !== key));
  }
  function addMs() {
    setMsRows((prev) => [
      ...prev,
      { key: uid(), percentage: "1", title: "New milestone", subtitle: "" },
    ]);
  }

  async function saveMilestones() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const data = await apiRequest<{ milestones: MilestoneDTO[] }>("/api/admin/content/milestones", {
        method: "PUT",
        body: {
          milestones: msRows.map((r) => ({
            ...(r.id ? { id: r.id } : {}),
            percentage: Number(r.percentage),
            title: r.title.trim(),
            subtitle: r.subtitle.trim(),
          })),
        },
      });
      setMsRows(
        data.milestones.map((m) => ({
          key: m.id,
          id: m.id,
          percentage: String(m.percentage),
          title: m.title,
          subtitle: m.subtitle,
        }))
      );
      flash("Payment plan saved. The buying page and price previews now use the new milestones.");
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  // -------------------------------------------------------------------------
  // Buying copy
  // -------------------------------------------------------------------------
  const [handoverLabel, setHandoverLabel] = useState(buying.handoverLabel);
  const [steps, setSteps] = useState<BuyingStep[]>(buying.buyingSteps);
  const [reservingCopy, setReservingCopy] = useState(buying.reservingCopy);
  const [buyingAbroadCopy, setBuyingAbroadCopy] = useState(buying.buyingAbroadCopy);

  function updateStep(index: number, patch: Partial<BuyingStep>) {
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }
  function moveStep(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    [next[index], next[target]] = [next[target], next[index]];
    setSteps(next);
  }

  async function saveBuying() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/api/admin/content/buying", {
        method: "PATCH",
        body: {
          handoverLabel: handoverLabel.trim(),
          buyingSteps: steps.map((s) => ({ title: s.title.trim(), description: s.description.trim() })),
          reservingCopy,
          buyingAbroadCopy,
        },
      });
      flash("Buying content saved. Handover label, 5 steps and expandable blocks are live.");
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  // -------------------------------------------------------------------------
  // FAQs
  // -------------------------------------------------------------------------
  const [faqRows, setFaqRows] = useState<FaqRow[]>(
    faqProps.map((f) => ({
      key: f.id,
      id: f.id,
      question: f.question,
      answer: f.answer,
      isPublished: f.isPublished,
    }))
  );
  const faqsKey = faqProps
    .map((f) => `${f.id}:${f.orderIndex}:${f.question}:${f.answer}:${f.isPublished}`)
    .join("|");
  useEffect(() => {
    setFaqRows(
      faqProps.map((f) => ({
        key: f.id,
        id: f.id,
        question: f.question,
        answer: f.answer,
        isPublished: f.isPublished,
      }))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faqsKey]);

  const faqsDirty = useMemo(() => {
    const local = faqRows.map((r) => [r.id ?? null, r.question, r.answer, r.isPublished]);
    const server = faqProps.map((f) => [f.id, f.question, f.answer, f.isPublished]);
    return JSON.stringify(local) !== JSON.stringify(server);
  }, [faqRows, faqProps]);

  const [deletingFaq, setDeletingFaq] = useState<FaqRow | null>(null);

  function updateFaq(key: string, patch: Partial<FaqRow>) {
    setFaqRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }
  function moveFaq(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= faqRows.length) return;
    const next = [...faqRows];
    [next[index], next[target]] = [next[target], next[index]];
    setFaqRows(next);
  }

  async function saveFaqs() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/api/admin/content/faqs", {
        method: "PUT",
        body: {
          faqs: faqRows.map((r) => ({
            ...(r.id ? { id: r.id } : {}),
            question: r.question.trim(),
            answer: r.answer.trim(),
            isPublished: r.isPublished,
          })),
        },
      });
      flash("FAQ list saved. Published questions appear on the buying page.");
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function addFaq() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/api/admin/content/faqs", {
        method: "POST",
        body: {
          question: "New question for buyers",
          answer: "Add a clear answer here before publishing.",
          isPublished: true,
        },
      });
      flash("Question added at the end of the list.");
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteFaq() {
    if (!deletingFaq?.id) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/content/faqs/${deletingFaq.id}`, { method: "DELETE" });
      setDeletingFaq(null);
      flash("FAQ deleted and removed from the public buying page.");
      router.refresh();
    } catch (e) {
      setDeletingFaq(null);
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  // -------------------------------------------------------------------------
  // POIs
  // -------------------------------------------------------------------------
  const [poiEditing, setPoiEditing] = useState<PoiForm | null>(null);
  const [poiError, setPoiError] = useState<string | null>(null);
  const [deletingPoi, setDeletingPoi] = useState<PoiDTO | null>(null);

  function openNewPoi() {
    setPoiError(null);
    setPoiEditing({
      name: "",
      category: "LEISURE",
      lat: String(site.siteLat),
      lng: String(site.siteLng),
      driveMinutes: "5",
    });
  }
  function openEditPoi(poi: PoiDTO) {
    setPoiError(null);
    setPoiEditing({
      id: poi.id,
      name: poi.name,
      category: poi.category,
      lat: String(poi.lat),
      lng: String(poi.lng),
      driveMinutes: String(poi.driveMinutes),
    });
  }

  async function savePoi() {
    if (!poiEditing) return;
    const lat = Number(poiEditing.lat);
    const lng = Number(poiEditing.lng);
    const drive = Number(poiEditing.driveMinutes);
    if (!poiEditing.name.trim()) {
      setPoiError("Name is required.");
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setPoiError("Latitude and longitude must be numbers.");
      return;
    }
    if (!Number.isFinite(drive)) {
      setPoiError("Drive minutes must be a number.");
      return;
    }
    setBusy(true);
    setPoiError(null);
    try {
      const body = {
        name: poiEditing.name.trim(),
        category: poiEditing.category,
        lat,
        lng,
        driveMinutes: Math.round(drive),
      };
      if (poiEditing.id) {
        await apiRequest(`/api/admin/content/pois/${poiEditing.id}`, { method: "PATCH", body });
      } else {
        await apiRequest("/api/admin/content/pois", { method: "POST", body });
      }
      setPoiEditing(null);
      flash("Point of interest saved. Distance recalculated from the site coordinates.");
      router.refresh();
    } catch (e) {
      setPoiError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeletePoi() {
    if (!deletingPoi) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/content/pois/${deletingPoi.id}`, { method: "DELETE" });
      setDeletingPoi(null);
      flash("Point of interest deleted and removed from the location page.");
      router.refresh();
    } catch (e) {
      setDeletingPoi(null);
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  // -------------------------------------------------------------------------
  // Legal & developer
  // -------------------------------------------------------------------------
  const [developerName, setDeveloperName] = useState(legal.developerName);
  const [contractorName, setContractorName] = useState(legal.contractorName);
  const [privacyMd, setPrivacyMd] = useState(legal.privacyMd);
  const [termsMd, setTermsMd] = useState(legal.termsMd);
  const [privacyPreview, setPrivacyPreview] = useState(false);
  const [termsPreview, setTermsPreview] = useState(false);

  async function saveLegal() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/api/admin/content/legal", {
        method: "PATCH",
        body: {
          privacyMd,
          termsMd,
          developerName: developerName.trim(),
          contractorName: contractorName.trim(),
        },
      });
      flash("Legal pages and developer credits saved.");
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  const tabs: [Tab, string][] = [
    ["buying", "Payment Plan & Buying"],
    ["location", `Location & POIs (${pois.length})`],
    ["amenities", "Amenities Bento"],
    ["legal", "Developer & Legal"],
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Content management"
        title="Website content CMS"
        description="Payment plan, FAQs, Kimihurura POIs, amenities and legal pages. Each save revalidates the public pages immediately."
        actions={
          <div className="flex flex-wrap gap-1.5 rounded-full border border-white/12 bg-[#0F1E2E] p-1">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => switchTab(key)}
                className={cx(
                  "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  tab === key ? "bg-[#9FD0F2] text-[#0A1622]" : "text-[#8CA3BA] hover:text-white"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      {!canEdit && (
        <div className="mb-5">
          <Notice kind="info">
            Read-only: the Content Editor or Super Admin role is needed to change website content.
          </Notice>
        </div>
      )}
      {(error || notice) && (
        <div className="mb-5 space-y-2">
          {error && <Notice>{error}</Notice>}
          {notice && <Notice kind="success">{notice}</Notice>}
        </div>
      )}

      {/* ================================================================== */}
      {/* Payment plan & buying                                               */}
      {/* ================================================================== */}
      {tab === "buying" && (
        <div className="space-y-6">
          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="display text-xl text-white">Payment milestones</h2>
                <p className="mt-0.5 text-xs text-[#8CA3BA]">
                  Percentages must add up to exactly 100% before the plan can be saved.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowPreview((v) => !v)}
                >
                  {showPreview ? "Hide 1BR / 2BR preview" : "Show 1BR / 2BR preview"}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={addMs}
                  disabled={!canEdit || busy || msRows.length >= 8}
                >
                  + Add milestone
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {msRows.map((row, index) => (
                <div
                  key={row.key}
                  className="grid gap-3 rounded-2xl border border-white/[0.07] bg-[#0A1622]/50 p-3.5 sm:grid-cols-[84px_1fr_1.5fr_auto]"
                >
                  <div>
                    <div className="label">Percent</div>
                    <input
                      type="number"
                      className="input"
                      value={row.percentage}
                      onChange={(e) => updateMs(row.key, { percentage: e.target.value })}
                      disabled={!canEdit || busy}
                      min={1}
                      max={100}
                    />
                  </div>
                  <div>
                    <div className="label">Title</div>
                    <input
                      className="input"
                      value={row.title}
                      onChange={(e) => updateMs(row.key, { title: e.target.value })}
                      disabled={!canEdit || busy}
                    />
                  </div>
                  <div>
                    <div className="label">Sublabel</div>
                    <input
                      className="input"
                      value={row.subtitle}
                      onChange={(e) => updateMs(row.key, { subtitle: e.target.value })}
                      disabled={!canEdit || busy}
                    />
                  </div>
                  <div className="flex items-end gap-1">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => moveMs(index, -1)}
                      disabled={!canEdit || busy || index === 0}
                      aria-label="Move milestone up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => moveMs(index, 1)}
                      disabled={!canEdit || busy || index === msRows.length - 1}
                      aria-label="Move milestone down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm text-[#FFB4B4]"
                      onClick={() => removeMs(row.key)}
                      disabled={!canEdit || busy || msRows.length <= 1}
                      aria-label="Remove milestone"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] px-4 py-3">
              <div
                className={cx(
                  "text-sm font-semibold",
                  msSum === 100 && msPctValid ? "text-[#9BE3C1]" : "text-[#FFB4B4]"
                )}
              >
                Total: {msSum}%{msSum !== 100 ? " — must equal 100%" : ""}
                {!msPctValid && " · each row must be a whole number from 1 to 100"}
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void saveMilestones()}
                disabled={!canEdit || busy || !msValid}
                title={!msValid ? "Fix the total so it equals 100% before saving" : undefined}
              >
                {busy ? "Saving…" : "Save payment plan"}
              </button>
            </div>

            {showPreview && (
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {(
                  [
                    ["2 Bedrooms", fromPrices.twoBr],
                    ["3 Bedrooms", fromPrices.threeBr],
                  ] as [string, number][]
                ).map(([label, base]) => (
                  <div key={label} className="card-flat p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-white">{label}</span>
                      <span className="chip">{formatUsd(base)}</span>
                    </div>
                    <div className="mt-3 space-y-2">
                      {msRows.map((r) => {
                        const pct = Number(r.percentage) || 0;
                        return (
                          <div key={r.key} className="flex items-center justify-between gap-3 text-xs">
                            <span className="text-[#C9D6E4]">
                              {pct}% · {r.title || "Milestone"}
                            </span>
                            <span className="font-semibold text-white">
                              {formatUsd(Math.round((base * pct) / 100))}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-3 border-t border-white/10 pt-2 text-[11px] text-[#8CA3BA]">
                      Example using the current starting price of {formatUsd(base)}.
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="display text-xl text-white">Handover &amp; buying steps</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-[220px_1fr]">
              <div>
                <div className="label">Handover label</div>
                <input
                  className="input"
                  placeholder="Q3 2028"
                  value={handoverLabel}
                  onChange={(e) => setHandoverLabel(e.target.value)}
                  disabled={!canEdit || busy}
                />
              </div>
              <div className="text-xs leading-relaxed text-[#8CA3BA] sm:pt-6">
                Shown on the home page, residences page and buying page next to “Handover”.
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <div className="label">From enquiry to keys — 5 steps</div>
              {steps.map((step, index) => (
                <div
                  key={index}
                  className="grid gap-3 rounded-2xl border border-white/[0.07] bg-[#0A1622]/50 p-3.5 sm:grid-cols-[1fr_1.6fr_auto]"
                >
                  <input
                    className="input"
                    placeholder={`Step ${index + 1} title`}
                    value={step.title}
                    onChange={(e) => updateStep(index, { title: e.target.value })}
                    disabled={!canEdit || busy}
                  />
                  <textarea
                    className="input min-h-[42px]"
                    placeholder="One or two sentences"
                    value={step.description}
                    onChange={(e) => updateStep(index, { description: e.target.value })}
                    disabled={!canEdit || busy}
                  />
                  <div className="flex items-end gap-1">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => moveStep(index, -1)}
                      disabled={!canEdit || busy || index === 0}
                      aria-label="Move step up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => moveStep(index, 1)}
                      disabled={!canEdit || busy || index === steps.length - 1}
                      aria-label="Move step down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm text-[#FFB4B4]"
                      onClick={() => setSteps((prev) => prev.filter((_, i) => i !== index))}
                      disabled={!canEdit || busy || steps.length <= 1}
                      aria-label="Remove step"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setSteps((prev) => [...prev, { title: "New step", description: "" }])}
                disabled={!canEdit || busy || steps.length >= 8}
              >
                + Add step
              </button>
            </div>

            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <div>
                <div className="label">“Reserving a residence” block (Markdown)</div>
                <textarea
                  className="input min-h-[180px] font-mono text-xs"
                  value={reservingCopy}
                  onChange={(e) => setReservingCopy(e.target.value)}
                  disabled={!canEdit || busy}
                />
              </div>
              <div>
                <div className="label">“Buying from abroad” block (Markdown)</div>
                <textarea
                  className="input min-h-[180px] font-mono text-xs"
                  value={buyingAbroadCopy}
                  onChange={(e) => setBuyingAbroadCopy(e.target.value)}
                  disabled={!canEdit || busy}
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void saveBuying()}
                disabled={!canEdit || busy}
              >
                {busy ? "Saving…" : "Save buying content"}
              </button>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="display text-xl text-white">FAQ accordions</h2>
                <p className="mt-0.5 text-xs text-[#8CA3BA]">
                  Published questions appear in the buying page accordion. Reorder with the arrows,
                  then save the list.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void addFaq()}
                disabled={!canEdit || busy || faqsDirty}
                title={faqsDirty ? "Save or reload your FAQ edits before adding a question" : undefined}
              >
                + Add question
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {faqRows.map((row, index) => (
                <div
                  key={row.key}
                  className="rounded-2xl border border-white/[0.07] bg-[#0A1622]/50 p-4"
                >
                  <div className="flex flex-wrap items-start gap-3">
                    <span className="mt-2 w-5 shrink-0 font-mono text-xs text-[#5C7288]">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <input
                        className="input font-medium"
                        value={row.question}
                        onChange={(e) => updateFaq(row.key, { question: e.target.value })}
                        disabled={!canEdit || busy}
                      />
                      <textarea
                        className="input min-h-[72px]"
                        value={row.answer}
                        onChange={(e) => updateFaq(row.key, { answer: e.target.value })}
                        disabled={!canEdit || busy}
                      />
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1.5 text-[11px] text-[#C9D6E4]">
                        <input
                          type="checkbox"
                          checked={row.isPublished}
                          onChange={(e) => updateFaq(row.key, { isPublished: e.target.checked })}
                          disabled={!canEdit || busy}
                        />
                        Published
                      </label>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => moveFaq(index, -1)}
                        disabled={!canEdit || busy || index === 0}
                        aria-label="Move FAQ up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => moveFaq(index, 1)}
                        disabled={!canEdit || busy || index === faqRows.length - 1}
                        aria-label="Move FAQ down"
                      >
                        ↓
                      </button>
                      {row.id ? (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm text-[#FFB4B4]"
                          onClick={() => setDeletingFaq(row)}
                          disabled={!canEdit || busy || faqsDirty}
                          title={faqsDirty ? "Save or reload your FAQ edits before deleting" : undefined}
                        >
                          Delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm text-[#FFB4B4]"
                          onClick={() => setFaqRows((prev) => prev.filter((r) => r.key !== row.key))}
                          disabled={!canEdit || busy}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#8CA3BA]">
                {faqRows.length} questions ·{" "}
                {faqsDirty ? "Unsaved changes" : "All changes saved"}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void saveFaqs()}
                disabled={!canEdit || busy || !faqsDirty}
              >
                {busy ? "Saving…" : "Save FAQ list"}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================== */}
      {/* Location & POIs                                                     */}
      {/* ================================================================== */}
      {tab === "location" && (
        <div className="space-y-5">
          <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="text-xs leading-relaxed text-[#8CA3BA]">
              Site coordinates: <span className="font-mono text-[#C9D6E4]">{site.siteLat}, {site.siteLng}</span>{" "}
              ({site.address}). Distances are straight-line (Haversine) and are recalculated on every
              save so the list and radar map stay in sync.
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={openNewPoi} disabled={!canEdit || busy}>
              + Add POI
            </button>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase tracking-[0.14em] text-[#5C7288]">
                    <th className="px-4 py-3 font-semibold">Place</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">Coordinates</th>
                    <th className="px-4 py-3 font-semibold">Distance (auto)</th>
                    <th className="px-4 py-3 font-semibold">Drive</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pois.map((poi) => (
                    <tr key={poi.id} className="border-b border-white/[0.05] last:border-0">
                      <td className="px-4 py-3 font-medium text-white">{poi.name}</td>
                      <td className="px-4 py-3">
                        <span className="chip">{POI_CATEGORY_LABELS[poi.category]}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#8CA3BA]">
                        {poi.lat.toFixed(4)}, {poi.lng.toFixed(4)}
                      </td>
                      <td className="px-4 py-3 text-[#C9D6E4]">
                        {poi.distanceMeters < 1000
                          ? `${poi.distanceMeters} m`
                          : `${(poi.distanceMeters / 1000).toFixed(2)} km`}
                      </td>
                      <td className="px-4 py-3 text-[#C9D6E4]">{poi.driveMinutes} min</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => openEditPoi(poi)}
                            disabled={busy}
                          >
                            {canEdit ? "Edit" : "Inspect"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm text-[#FFB4B4]"
                            onClick={() => setDeletingPoi(poi)}
                            disabled={!canEdit || busy}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {pois.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#8CA3BA]">
                        No points of interest yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* Amenities bento                                                     */}
      {/* ================================================================== */}
      {tab === "amenities" && (
        <div className="grid gap-4 lg:grid-cols-2">
          {amenities.map((amenity) => (
            <AmenityCard key={amenity.id} amenity={amenity} canEdit={canEdit} />
          ))}
        </div>
      )}

      {/* ================================================================== */}
      {/* Developer & legal                                                   */}
      {/* ================================================================== */}
      {tab === "legal" && (
        <div className="space-y-6">
          <section className="card p-5 sm:p-6">
            <h2 className="display text-xl text-white">Developer credits</h2>
            <p className="mt-0.5 text-xs text-[#8CA3BA]">
              Shown in the footer and on the buying page: “Developed by … · Built by …”.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <div className="label">Developer</div>
                <input
                  className="input"
                  value={developerName}
                  onChange={(e) => setDeveloperName(e.target.value)}
                  disabled={!canEdit || busy}
                />
              </div>
              <div>
                <div className="label">Contractor / construction</div>
                <input
                  className="input"
                  value={contractorName}
                  onChange={(e) => setContractorName(e.target.value)}
                  disabled={!canEdit || busy}
                />
              </div>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="display text-xl text-white">Privacy Policy</h2>
                <p className="mt-0.5 text-xs text-[#8CA3BA]">Markdown · shown at /privacy</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setPrivacyPreview((v) => !v)}
              >
                {privacyPreview ? "Edit markdown" : "Preview"}
              </button>
            </div>
            <div className="mt-4">
              {privacyPreview ? (
                <div className="prose-almasi rounded-2xl border border-white/10 bg-[#0A1622]/60 p-5">
                  <div dangerouslySetInnerHTML={{ __html: renderMarkdown(privacyMd) }} />
                </div>
              ) : (
                <textarea
                  className="input min-h-[280px] font-mono text-xs"
                  value={privacyMd}
                  onChange={(e) => setPrivacyMd(e.target.value)}
                  disabled={!canEdit || busy}
                />
              )}
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="display text-xl text-white">Terms of Use</h2>
                <p className="mt-0.5 text-xs text-[#8CA3BA]">Markdown · shown at /terms</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setTermsPreview((v) => !v)}
              >
                {termsPreview ? "Edit markdown" : "Preview"}
              </button>
            </div>
            <div className="mt-4">
              {termsPreview ? (
                <div className="prose-almasi rounded-2xl border border-white/10 bg-[#0A1622]/60 p-5">
                  <div dangerouslySetInnerHTML={{ __html: renderMarkdown(termsMd) }} />
                </div>
              ) : (
                <textarea
                  className="input min-h-[280px] font-mono text-xs"
                  value={termsMd}
                  onChange={(e) => setTermsMd(e.target.value)}
                  disabled={!canEdit || busy}
                />
              )}
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void saveLegal()}
              disabled={!canEdit || busy}
            >
              {busy ? "Saving…" : "Save developer & legal pages"}
            </button>
          </div>
        </div>
      )}

      {/* POI modal */}
      <Modal
        open={!!poiEditing}
        onClose={() => setPoiEditing(null)}
        title={poiEditing?.id ? "Edit point of interest" : "Add point of interest"}
      >
        {poiEditing && (
          <div className="space-y-4">
            <div>
              <div className="label">Name</div>
              <input
                className="input"
                value={poiEditing.name}
                onChange={(e) => setPoiEditing({ ...poiEditing, name: e.target.value })}
                disabled={busy || !canEdit}
                placeholder="e.g. Kigali Convention Centre"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="label">Category</div>
                <select
                  className="input"
                  value={poiEditing.category}
                  onChange={(e) =>
                    setPoiEditing({ ...poiEditing, category: e.target.value as PoiCategory })
                  }
                  disabled={busy || !canEdit}
                >
                  {POI_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {POI_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="label">Drive time (minutes)</div>
                <input
                  type="number"
                  className="input"
                  min={0}
                  max={240}
                  value={poiEditing.driveMinutes}
                  onChange={(e) => setPoiEditing({ ...poiEditing, driveMinutes: e.target.value })}
                  disabled={busy || !canEdit}
                />
              </div>
              <div>
                <div className="label">Latitude</div>
                <input
                  type="number"
                  step="0.0001"
                  className="input font-mono text-xs"
                  value={poiEditing.lat}
                  onChange={(e) => setPoiEditing({ ...poiEditing, lat: e.target.value })}
                  disabled={busy || !canEdit}
                />
              </div>
              <div>
                <div className="label">Longitude</div>
                <input
                  type="number"
                  step="0.0001"
                  className="input font-mono text-xs"
                  value={poiEditing.lng}
                  onChange={(e) => setPoiEditing({ ...poiEditing, lng: e.target.value })}
                  disabled={busy || !canEdit}
                />
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-[#5C7288]">
              Straight-line distance from {site.address} ({site.siteLat}, {site.siteLng}) is computed
              automatically when you save — you do not need to enter it.
            </p>
            {poiError && <Notice>{poiError}</Notice>}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setPoiEditing(null)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void savePoi()}
                disabled={busy || !canEdit}
              >
                {busy ? "Saving…" : "Save POI"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deletingFaq}
        title="Delete this FAQ?"
        message={
          deletingFaq
            ? `“${deletingFaq.question}” will be permanently removed from the buying page accordion.`
            : ""
        }
        confirmLabel="Delete FAQ"
        busy={busy}
        onCancel={() => setDeletingFaq(null)}
        onConfirm={() => void confirmDeleteFaq()}
      />

      <ConfirmDialog
        open={!!deletingPoi}
        title={deletingPoi ? `Delete “${deletingPoi.name}”?` : "Delete POI?"}
        message="This permanently removes the place from the location page and its radar map."
        confirmLabel="Delete POI"
        busy={busy}
        onCancel={() => setDeletingPoi(null)}
        onConfirm={() => void confirmDeletePoi()}
      />
    </div>
  );
}

function AmenityCard({ amenity, canEdit }: { amenity: AmenityDTO; canEdit: boolean }) {
  const router = useRouter();
  const [title, setTitle] = useState(amenity.title);
  const [subtitle, setSubtitle] = useState(amenity.subtitle);
  const [imageUrl, setImageUrl] = useState(amenity.imageUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const slot = AMENITY_SLOTS.find((s) => s.key === amenity.slotKey);

  const dirty =
    title !== amenity.title || subtitle !== amenity.subtitle || imageUrl !== amenity.imageUrl;

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await apiRequest(`/api/admin/content/amenities/${amenity.id}`, {
        method: "PATCH",
        body: { title: title.trim(), subtitle: subtitle.trim(), imageUrl: imageUrl.trim() },
      });
      setSaved(true);
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="relative h-44 w-full bg-[#0A1622]">
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt={title} className="h-full w-full object-cover" />
        ) : null}
        <span className="absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-white backdrop-blur">
          {slot?.label ?? amenity.slotKey}
        </span>
      </div>
      <div className="space-y-3 p-4">
        <div>
          <div className="label">Title</div>
          <input
            className="input"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setSaved(false);
            }}
            disabled={!canEdit || busy}
          />
        </div>
        <div>
          <div className="label">One-line description</div>
          <textarea
            className="input min-h-[64px]"
            value={subtitle}
            onChange={(e) => {
              setSubtitle(e.target.value);
              setSaved(false);
            }}
            disabled={!canEdit || busy}
          />
        </div>
        <div>
          <div className="label">High-resolution image URL</div>
          <input
            className="input"
            value={imageUrl}
            onChange={(e) => {
              setImageUrl(e.target.value);
              setSaved(false);
            }}
            disabled={!canEdit || busy}
          />
        </div>
        {error && <Notice>{error}</Notice>}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#8CA3BA]">
            {saved && !dirty ? "Saved ✓" : dirty ? "Unsaved changes" : ""}
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void save()}
            disabled={!canEdit || busy || !dirty}
          >
            {busy ? "Saving…" : "Save tile"}
          </button>
        </div>
      </div>
    </div>
  );
}
