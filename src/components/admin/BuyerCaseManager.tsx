"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AGREEMENT_STATUS_LABELS,
  BUYER_DOCUMENT_STATUS_LABELS,
  CASE_STATUSES,
  COMMITMENT_STAGES,
  KYC_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  type CommitmentStageKey,
  allowedStaffTransitions,
  caseStatusDescription,
  caseStatusLabel,
} from "@/lib/buyer-workflow";

interface BuyerSummary {
  id: string;
  name: string;
  firstName?: string | null;
  lastName?: string | null;
  email: string;
  buyerCode?: string | null;
  phone: string | null;
  country: string | null;
  source?: string | null;
  emailVerifiedAt: string | null;
  twoFactorEnabled: boolean;
  createdAt?: string;
}

interface CaseListItem {
  id: string;
  status: string;
  priceUsd: number | null;
  confirmedAmountUsd: number;
  decisionReason: string | null;
  nextStep: string | null;
  assignedToId: string | null;
  createdAt: string;
  updatedAt: string;
  buyer: BuyerSummary;
  residence: { id: string; floorLabel: string; bedrooms: number; status: string; priceUsd: number | null } | null;
  assignedTo: { id: string; name: string } | null;
  documents: { id: string; type: string; status: string; title: string; isFinal: boolean; createdAt: string }[];
  payments: { id: string; status: string; amountUsd: number; createdAt: string }[];
  statusHistory: { id: string; fromStatus: string | null; toStatus: string; reason: string | null; createdAt: string }[];
}

interface CaseListResponse {
  cases: CaseListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  counts: {
    all: number;
    new: number;
    review: number;
    approved: number;
    payments: number;
    kyc: number;
    agreements: number;
    complete: number;
  };
  staff: { id: string; name: string; email: string; role: string }[];
}

interface DocumentDetail {
  id: string;
  type: string;
  title: string;
  status: string;
  originalName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  isFinal: boolean;
  sha256: string | null;
  createdAt: string;
  reviewedBy: { name: string } | null;
}

interface NoteDetail {
  id: string;
  body: string;
  visibility: string;
  createdAt: string;
  authorUser: { name: string; role: string } | null;
  authorBuyer: { name: string } | null;
}

interface HistoryDetail {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  reason: string | null;
  createdAt: string;
  changedByUser: { name: string; role: string } | null;
  changedByBuyer: { name: string } | null;
}

interface PaymentDetail {
  id: string;
  label: string;
  amountUsd: number;
  status: string;
  receiptReference: string | null;
  paidAt: string | null;
  reportedAt: string | null;
  verifiedAt: string | null;
  verifiedAmountUsd: number | null;
  reviewNote: string | null;
  createdAt: string;
  verifiedBy: { name: string } | null;
  recordedBy: { name: string } | null;
  evidenceDocument: { id: string; originalName: string | null; title: string; status: string; reviewNote: string | null } | null;
}

interface CaseDetail {
  id: string;
  status: string;
  priceUsd: number | null;
  confirmedAmountUsd: number;
  currency: string;
  requestedAt: string;
  submittedAt: string | null;
  agreementSignedAt: string | null;
  agreementSignerName: string | null;
  agreementSnapshot: string | null;
  agreementStatus: string;
  agreementTemplateVersion: number | null;
  agreementVersion: number;
  agreementSignedIp: string | null;
  legalAcceptedAt: string | null;
  kycSkippedAt: string | null;
  kycCompletedAt: string | null;
  commitmentLetter: unknown;
  commitmentLetterReference: string | null;
  commitmentLetterGeneratedAt: string | null;
  commitmentLetterVersion: number;
  paymentProofUploadedAt: string | null;
  completedAt: string | null;
  decisionReason: string | null;
  nextStep: string | null;
  assignedToId: string | null;
  createdAt: string;
  updatedAt: string;
  buyer: BuyerSummary;
  residence: {
    id: string;
    type: string;
    bedrooms: number;
    bathrooms: number;
    floorLabel: string;
    viewLabel: string;
    status: string;
    priceUsd: number | null;
  } | null;
  assignedTo: { id: string; name: string } | null;
  documents: DocumentDetail[];
  notes: NoteDetail[];
  statusHistory: HistoryDetail[];
  legalAcknowledgements: {
    id: string;
    legalDocumentId: string;
    documentVersion: number;
    acknowledgedAt: string;
    ipAddress: string | null;
    legalDocument: { id: string; title: string; category: string; version: number };
  }[];
  payments: PaymentDetail[];
}

interface ProgramInfo {
  readiness: {
    draft: boolean;
    readyForAgreement: boolean;
    agreementMissing: string[];
    readyForLetter: boolean;
    letterMissing: string[];
  };
  settings: { kycRequiredBeforeApproval: boolean };
}

interface Filters {
  q: string;
  queue: string;
  status: string;
  assignedToId: string;
}

function money(amount: number | null | undefined) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount ?? 0);
}

function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  return new Date(value).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

function formatBytes(bytes: number | null | undefined) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function letterWire(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const root = value as Record<string, unknown>;
  const bank = root.bank;
  const investor = root.investor;
  if (!bank || typeof bank !== "object") return null;
  const b = bank as Record<string, unknown>;
  const i = investor && typeof investor === "object" ? (investor as Record<string, unknown>) : {};
  const str = (record: Record<string, unknown>, key: string) => (typeof record[key] === "string" ? (record[key] as string) : "");
  return {
    beneficiaryName: str(b, "beneficiaryName"),
    bankName: str(b, "bankName"),
    accountNumber: str(b, "accountNumber"),
    swiftCode: str(b, "swiftCode"),
    routingNumber: str(b, "routingNumber"),
    referenceMemo: str(b, "referenceMemo"),
    investorName: str(i, "fullName"),
    nationality: str(i, "nationality"),
    documentType: str(i, "documentType"),
    idNumber: str(i, "idNumber"),
    expectedFundingDate: str(root, "expectedFundingDate"),
    draft: root.draft === true,
  };
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Request failed.");
  return data as T;
}

async function sendJson<T>(url: string, method: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Request failed.");
  return data as T;
}

function staffTransitionsFor(status: string): string[] {
  return allowedStaffTransitions(status).filter((next) => {
    // Completion and "needs action" from Payment sent go through payment-proof review.
    if (status === "PAYMENT_SENT" && (next === "APPROVED" || next === "COMPLETE")) return false;
    return true;
  });
}

function currentProgressStage(status: string): CommitmentStageKey | null {
  switch (status) {
    case "REGISTERED":
      return "registered";
    case "PLEDGE_CREATED":
      return "legal";
    case "LEGAL_READ":
      return "kyc";
    case "KYC_COMPLETED":
      return "agreement";
    case "AWAITING_REVIEW":
    case "CHANGES_REQUESTED":
      return "review";
    case "APPROVED":
      return "payment";
    case "PAYMENT_SENT":
      return "payment";
    case "COMPLETE":
      return "complete";
    default:
      return null;
  }
}

export function BuyerCaseManager({ initialData, initialQueue = "" }: { initialData: CaseListResponse; initialQueue?: string }) {
  const [data, setData] = useState(initialData);
  const [filters, setFilters] = useState<Filters>({ q: "", queue: initialQueue, status: "", assignedToId: "" });
  const [loadingList, setLoadingList] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CaseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [program, setProgram] = useState<ProgramInfo | null>(null);

  const [transitionStatus, setTransitionStatus] = useState("");
  const [transitionReason, setTransitionReason] = useState("");
  const [assignedDraft, setAssignedDraft] = useState("");
  const [nextStepDraft, setNextStepDraft] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [noteVisibility, setNoteVisibility] = useState("INTERNAL");
  const [kycNotes, setKycNotes] = useState<Record<string, string>>({});
  const [paymentNote, setPaymentNote] = useState("");

  useEffect(() => {
    let cancelled = false;
    getJson<ProgramInfo>("/api/admin/buyer-program")
      .then((result) => {
        if (!cancelled) setProgram(result);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function loadList(overrides: Partial<Filters> & { page?: number } = {}) {
    const next: Filters = { ...filters, ...overrides };
    setFilters(next);
    setLoadingList(true);
    try {
      const params = new URLSearchParams();
      if (next.q.trim()) params.set("q", next.q.trim());
      if (next.queue) params.set("queue", next.queue);
      if (next.status) params.set("status", next.status);
      if (next.assignedToId) params.set("assignedToId", next.assignedToId);
      params.set("page", String(overrides.page ?? 1));
      params.set("pageSize", String(data.pageSize));
      const result = await getJson<CaseListResponse>(`/api/admin/buyer-cases?${params.toString()}`);
      setData(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load applications.");
    } finally {
      setLoadingList(false);
    }
  }

  async function loadDetail(id: string) {
    setDetailLoading(true);
    try {
      const result = await getJson<{ case: CaseDetail }>(`/api/admin/buyer-cases/${encodeURIComponent(id)}`);
      setDetail(result.case);
      setTransitionStatus(staffTransitionsFor(result.case.status)[0] ?? "");
      setTransitionReason("");
      setAssignedDraft(result.case.assignedToId ?? "");
      setNextStepDraft(result.case.nextStep ?? "");
      setKycNotes({});
      setPaymentNote("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the application.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function openCase(id: string) {
    setSelectedId(id);
    setActionMessage(null);
    setError(null);
    await loadDetail(id);
  }

  async function run(key: string, action: () => Promise<{ message?: string }>) {
    setBusy(key);
    setError(null);
    setActionMessage(null);
    try {
      const result = await action();
      setActionMessage(result.message ?? "Saved.");
      await loadList({ page: data.page });
      if (selectedId) await loadDetail(selectedId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The action failed.");
    } finally {
      setBusy(null);
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadList({ page: 1 });
  }

  function transitionCase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    void run("transition", () =>
      sendJson(`/api/admin/buyer-cases/${encodeURIComponent(detail.id)}/transition`, "POST", {
        status: transitionStatus,
        reason: transitionReason || undefined,
      })
    );
  }

  function approveCase() {
    if (!detail) return;
    void run("transition", () =>
      sendJson(`/api/admin/buyer-cases/${encodeURIComponent(detail.id)}/transition`, "POST", {
        status: "APPROVED",
      })
    );
  }

  async function deleteBuyer() {
    if (!detail) return;
    const email = detail.buyer.email;
    if (!window.confirm(
      `Permanently delete ${email} and all of their buyer portal data, including every case, payment, document, note, and uploaded private file? The sales enquiry and staff audit trail will be retained.`
    )) {
      return;
    }
    const confirmation = window.prompt(`Type ${email} to confirm permanent deletion.`);
    if (confirmation?.trim().toLowerCase() !== email.toLowerCase()) return;

    setBusy("delete");
    setError(null);
    setActionMessage(null);
    try {
      const result = await sendJson<{ message: string }>(
        `/api/admin/buyers/${encodeURIComponent(detail.buyer.id)}`,
        "DELETE"
      );
      setSelectedId(null);
      setDetail(null);
      await loadList({ page: 1 });
      setActionMessage(result.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The buyer could not be deleted.");
    } finally {
      setBusy(null);
    }
  }

  function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    void run("settings", () =>
      sendJson(`/api/admin/buyer-cases/${encodeURIComponent(detail.id)}`, "PATCH", {
        assignedToId: assignedDraft || null,
        nextStep: nextStepDraft.trim() || null,
      })
    );
  }

  function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    void run("note", async () => {
      const result = await sendJson<{ message?: string }>(
        `/api/admin/buyer-cases/${encodeURIComponent(detail.id)}/notes`,
        "POST",
        { body: noteBody, visibility: noteVisibility }
      );
      setNoteBody("");
      return result;
    });
  }

  function sendLegalReminder() {
    if (!detail) return;
    void run("legal-reminder", () =>
      sendJson(
        `/api/admin/buyer-cases/${encodeURIComponent(detail.id)}/legal-reminder`,
        "POST"
      )
    );
  }

  function reviewKyc(documentId: string, status: "APPROVED" | "NEEDS_ACTION" | "REJECTED") {
    void run(`kyc-${documentId}`, () =>
      sendJson(`/api/admin/buyer-documents/${encodeURIComponent(documentId)}`, "PATCH", {
        status,
        note: kycNotes[documentId]?.trim() || undefined,
      })
    );
  }

  function reviewPayment(action: "CONFIRM" | "NEEDS_ACTION") {
    if (!detail) return;
    if (action === "NEEDS_ACTION" && !paymentNote.trim()) {
      setError("Write a note for the buyer explaining what is wrong with the payment proof.");
      return;
    }
    if (action === "CONFIRM") {
      const ok = window.confirm(
        `Confirm payment of ${money(detail.priceUsd)} for ${detail.buyer.name}? This marks the commitment Complete and issues the buyer's password-protected final documents.`
      );
      if (!ok) return;
    }
    void run("payment", () =>
      sendJson(`/api/admin/buyer-cases/${encodeURIComponent(detail.id)}/payment-proof`, "POST", {
        action,
        note: paymentNote.trim() || undefined,
      })
    );
  }

  const tabs = [
    { key: "", label: "All", count: data.counts.all },
    { key: "new", label: "New / signing", count: data.counts.new },
    { key: "kyc", label: "KYC review", count: data.counts.kyc ?? 0 },
    { key: "agreements", label: "Agreement review", count: data.counts.agreements ?? 0 },
    { key: "review", label: "Review", count: data.counts.review },
    { key: "approved", label: "Approved — letter/wire", count: data.counts.approved },
    { key: "payments", label: "Payment sent", count: data.counts.payments },
    { key: "complete", label: "Complete", count: data.counts.complete },
  ];

  const kanbanColumns = [
    { key: "new", label: "New / signing", statuses: ["REGISTERED", "PLEDGE_CREATED", "LEGAL_READ"] },
    { key: "kyc", label: "KYC review", statuses: ["KYC_COMPLETED"] },
    { key: "agreements", label: "Agreement review", statuses: ["AWAITING_REVIEW", "CHANGES_REQUESTED"] },
    { key: "approved", label: "Approved", statuses: ["APPROVED"] },
    { key: "payments", label: "Payment sent", statuses: ["PAYMENT_SENT"] },
    { key: "complete", label: "Complete", statuses: ["COMPLETE"] },
    { key: "closed", label: "Closed", statuses: ["REJECTED", "CLOSED"] },
  ].map((column) => ({
    ...column,
    cases: data.cases.filter((item) => column.statuses.includes(item.status)),
  }));

  const nextTransitions = detail ? staffTransitionsFor(detail.status) : [];
  const activeProgressStage = detail ? currentProgressStage(detail.status) : null;
  const progressComplete: Record<CommitmentStageKey, boolean> = detail
    ? {
        registered: Boolean(detail.buyer.emailVerifiedAt),
        pledge: detail.status !== "REGISTERED",
        legal: Boolean(detail.legalAcceptedAt),
        kyc: Boolean(detail.kycCompletedAt),
        agreement: Boolean(detail.agreementSignedAt),
        review: ["APPROVED", "PAYMENT_SENT", "COMPLETE"].includes(detail.status),
        approved: ["APPROVED", "PAYMENT_SENT", "COMPLETE"].includes(detail.status),
        payment: Boolean(detail.paymentProofUploadedAt) || detail.status === "COMPLETE",
        complete: Boolean(detail.completedAt) || detail.status === "COMPLETE",
      }
    : {
        registered: false,
        pledge: false,
        legal: false,
        kyc: false,
        agreement: false,
        review: false,
        approved: false,
        payment: false,
        complete: false,
      };
  const pendingPayment =
    detail?.payments.find((payment) => ["PENDING", "SUBMITTED", "UNDER_REVIEW"].includes(payment.status)) ?? null;
  const wire = detail ? letterWire(detail.commitmentLetter) : null;
  const reasonRequired = ["CHANGES_REQUESTED", "REJECTED", "CLOSED"].includes(transitionStatus);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs leading-5 text-[#8CA3BA]">
          Buyers complete registration through signing (Steps 1–5). Staff review and approve or request changes at
          Step 6; after approval, buyers handle payment and staff confirm the proof before completion.
        </p>
        <Link href="/admin/buyers/settings" className="btn btn-ghost btn-sm">
          Shared documents &amp; program settings
        </Link>
      </div>

      {program?.readiness.draft && (
        <p className="rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
          DRAFT: legal review is not marked complete. Agreement PDFs, letters and final documents carry the DRAFT marking.
          {program.readiness.agreementMissing.length > 0
            ? ` Agreement missing: ${program.readiness.agreementMissing.join(", ")}.`
            : ""}
          {program.readiness.letterMissing.length > 0
            ? ` Letter missing: ${program.readiness.letterMissing.join(", ")}.`
            : ""}{" "}
          Configure them in Program settings.
        </p>
      )}

      {error && <p role="alert" className="rounded-xl border border-[#C82829]/40 bg-[#C82829]/10 p-3 text-sm text-[#FFB4B4]">{error}</p>}
      {actionMessage && <p role="status" className="rounded-xl border border-[#136F48]/40 bg-[#136F48]/10 p-3 text-sm text-[#B6E3C9]">{actionMessage}</p>}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Buyer application queues">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={filters.queue === tab.key}
            onClick={() => void loadList({ queue: tab.key, page: 1 })}
            className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
              filters.queue === tab.key
                ? "border-[#C9A45C]/60 bg-[#C9A45C]/15 text-white"
                : "border-white/10 text-[#9FB3C8] hover:text-white"
            }`}
          >
            {tab.label} <span className="opacity-70">({tab.count})</span>
          </button>
        ))}
      </div>

      <form onSubmit={submitSearch} className="grid gap-3 rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 md:grid-cols-[1.4fr_1fr_1fr_auto_auto] md:items-end">
        <label className="block">
          <span className="label">Search</span>
          <input className="input" placeholder="Name, email, Buyer ID, application or residence" value={filters.q} onChange={(event) => setFilters((value) => ({ ...value, q: event.target.value }))} />
        </label>
        <label className="block">
          <span className="label">Status</span>
          <select className="input" value={filters.status} onChange={(event) => setFilters((value) => ({ ...value, status: event.target.value }))}>
            <option value="">Any status</option>
            {CASE_STATUSES.map((status) => (
              <option key={status} value={status}>{caseStatusLabel(status)}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Assigned to</span>
          <select className="input" value={filters.assignedToId} onChange={(event) => setFilters((value) => ({ ...value, assignedToId: event.target.value }))}>
            <option value="">Anyone</option>
            <option value="unassigned">Unassigned</option>
            {data.staff.map((member) => (
              <option key={member.id} value={member.id}>{member.name}</option>
            ))}
          </select>
        </label>
        <button className="btn btn-gold" type="submit" disabled={loadingList}>{loadingList ? "Loading..." : "Apply filters"}</button>
        <button className="btn btn-ghost" type="button" onClick={() => void loadList({ q: "", queue: "", status: "", assignedToId: "", page: 1 })} disabled={loadingList}>Reset</button>
      </form>

      <section aria-label="Buyer pipeline" className="overflow-x-auto pb-2">
        <div className="flex min-w-max gap-4">
          {kanbanColumns.map((column) => (
            <section
              key={column.key}
              aria-label={column.label}
              className="w-72 shrink-0 rounded-2xl border border-white/10 bg-[#0D1D2B] p-3"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E7D3A8]">{column.label}</h3>
                <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-[#9FB3C8]">
                  {column.cases.length}
                </span>
              </div>
              <div className="space-y-3">
                {column.cases.length === 0 && (
                  <p className="rounded-xl border border-white/10 bg-[#0A1622]/40 p-3 text-xs text-[#8CA3BA]">
                    No applications in this stage.
                  </p>
                )}
                {column.cases.map((item) => {
                  const pendingKyc = item.documents.filter((doc) => doc.type === "KYC" && doc.status === "PENDING_REVIEW").length;
                  const hasSigned = item.documents.some((doc) => doc.type === "SIGNED_AGREEMENT" && !doc.isFinal);
                  const hasLetter = item.documents.some((doc) => doc.type === "COMMITMENT_LETTER" && doc.status === "AVAILABLE");
                  const pendingPayments = item.payments.filter((payment) => ["PENDING", "SUBMITTED", "UNDER_REVIEW"].includes(payment.status)).length;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void openCase(item.id)}
                      className={`w-full rounded-xl border p-3 text-left transition-colors ${
                        selectedId === item.id
                          ? "border-[#C9A45C]/60 bg-[#C9A45C]/10"
                          : "border-white/10 bg-[#0A1622]/40 hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-white">{item.buyer.name}</p>
                          <p className="mt-0.5 truncate text-[11px] text-[#8CA3BA]">{item.buyer.email}</p>
                          {item.buyer.buyerCode && (
                            <p className="mt-0.5 font-mono text-[10px] text-[#C6D3E0]">Buyer ID {item.buyer.buyerCode}</p>
                          )}
                        </div>
                        <span className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[9px] text-[#E7D3A8]">
                          {caseStatusLabel(item.status)}
                        </span>
                      </div>
                      <p className="mt-2 text-[11px] text-[#9FB3C8]">
                        {item.residence ? `${item.residence.id} · ${money(item.priceUsd)}` : "No residence selected"}
                      </p>
                      <p className="mt-1 text-[10px] text-[#8CA3BA]">
                        {item.buyer.emailVerifiedAt ? "Email verified" : "Email not verified"}
                        {item.assignedTo ? ` · ${item.assignedTo.name}` : " · Unassigned"}
                        {pendingKyc > 0 ? ` · ${pendingKyc} KYC` : ""}
                        {hasSigned ? " · agreement" : ""}
                        {hasLetter ? " · letter" : ""}
                        {pendingPayments > 0 ? ` · ${pendingPayments} payment` : ""}
                      </p>
                      <p className="mt-1 text-[10px] text-[#5C7288]">Updated {formatDate(item.updatedAt)}</p>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </section>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#9FB3C8]">
        <button
          type="button"
          className="btn btn-ghost px-3 py-1.5 text-xs"
          disabled={loadingList || data.page <= 1}
          onClick={() => void loadList({ page: data.page - 1 })}
        >
          Previous
        </button>
        <span>Page {data.page} of {data.totalPages} · {data.total} applications</span>
        <button
          type="button"
          className="btn btn-ghost px-3 py-1.5 text-xs"
          disabled={loadingList || data.page >= data.totalPages}
          onClick={() => void loadList({ page: data.page + 1 })}
        >
          Next
        </button>
      </div>

        <section aria-label="Application details" className="min-w-0">
          {!selectedId && (
            <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-7 text-sm leading-6 text-[#9FB3C8]">
              Choose an application from the queue to review the buyer, residence, KYC document, signed agreement,
              commitment letter, payment proof and history.
            </div>
          )}
          {selectedId && detailLoading && !detail && (
            <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-7 text-sm text-[#9FB3C8]">Loading application...</div>
          )}
          {detail && (
            <div className="space-y-5">
              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="eyebrow">APPLICATION {detail.id.slice(-8).toUpperCase()}</p>
                    <h2 className="display mt-2 text-2xl text-white">{detail.buyer.name}</h2>
                    {detail.buyer.buyerCode && (
                      <p className="mt-1 font-mono text-sm text-[#E7D3A8]">Buyer ID: {detail.buyer.buyerCode}</p>
                    )}
                    <p className="mt-1 text-sm text-[#9FB3C8]">
                      {detail.buyer.email}
                      {detail.buyer.phone ? ` · ${detail.buyer.phone}` : ""}
                      {detail.buyer.country ? ` · ${detail.buyer.country}` : ""}
                    </p>
                    <p className="mt-1 text-xs text-[#8CA3BA]">
                      Email {detail.buyer.emailVerifiedAt ? "verified" : "NOT verified"}
                      {detail.buyer.source ? ` · source ${detail.buyer.source.replaceAll("_", " ").toLowerCase()}` : ""}
                      {" · "}Registered {formatDate(detail.buyer.createdAt ?? detail.createdAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs uppercase tracking-wider text-[#8CA3BA]">Current status</p>
                    <p className="mt-1 text-lg font-medium text-[#E7D3A8]">{caseStatusLabel(detail.status)}</p>
                    <p className="mt-1 max-w-xs text-xs leading-5 text-[#9FB3C8]">{caseStatusDescription(detail.status)}</p>
                  </div>
                </div>

                <dl className="mt-4 grid gap-3 border-t border-white/10 pt-4 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-[#8CA3BA]">Residence</dt>
                    <dd className="mt-1 text-white">
                      {detail.residence
                        ? `${detail.residence.id} · ${detail.residence.bedrooms} BR · ${detail.residence.floorLabel} (${detail.residence.status.toLowerCase()})`
                        : "None selected"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8CA3BA]">Price snapshot (locked on approval)</dt>
                    <dd className="mt-1 text-white">{detail.priceUsd !== null ? money(detail.priceUsd) : "Not priced"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8CA3BA]">Confirmed paid</dt>
                    <dd className="mt-1 text-white">{money(detail.confirmedAmountUsd)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8CA3BA]">Buyer legal confirmation</dt>
                    <dd className="mt-1 text-white">
                      {detail.legalAcceptedAt ? `Confirmed ${formatDate(detail.legalAcceptedAt)}` : "Waiting for buyer"}
                      {detail.legalAcknowledgements.length > 0 && (
                        <span className="mt-1 block text-[11px] leading-4 text-[#8CA3BA]">
                          {detail.legalAcknowledgements
                            .map((ack) => `${ack.legalDocument.title} v${ack.documentVersion}`)
                            .join(" · ")}
                        </span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8CA3BA]">KYC step</dt>
                    <dd className="mt-1 text-white">
                      {detail.kycSkippedAt
                        ? `Skipped ${formatDate(detail.kycSkippedAt)}`
                        : detail.kycCompletedAt
                          ? `Uploaded ${formatDate(detail.kycCompletedAt)}`
                          : "Not started"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8CA3BA]">Agreement signed</dt>
                    <dd className="mt-1 text-white">
                      {detail.agreementSignedAt
                        ? `${formatDate(detail.agreementSignedAt)}${detail.agreementSignerName ? ` · ${detail.agreementSignerName}` : ""}`
                        : AGREEMENT_STATUS_LABELS[detail.agreementStatus] ?? detail.agreementStatus}
                      {detail.agreementTemplateVersion ? (
                        <span className="mt-1 block text-[11px] text-[#8CA3BA]">
                          Template version {detail.agreementTemplateVersion}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8CA3BA]">Commitment letter</dt>
                    <dd className="mt-1 break-all text-white">
                      {detail.commitmentLetterReference
                        ? `${detail.commitmentLetterReference} · ${formatDate(detail.commitmentLetterGeneratedAt)}`
                        : "Not generated"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8CA3BA]">Payment proof uploaded</dt>
                    <dd className="mt-1 text-white">{detail.paymentProofUploadedAt ? formatDate(detail.paymentProofUploadedAt) : "Not yet"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8CA3BA]">Completed</dt>
                    <dd className="mt-1 text-white">{detail.completedAt ? formatDate(detail.completedAt) : "Not yet"}</dd>
                  </div>
                </dl>
                {detail.decisionReason && (
                  <p className="mt-3 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
                    Last recorded staff reason / message: {detail.decisionReason}
                  </p>
                )}
                <div className="mt-4 border-t border-white/10 pt-4">
                  <button
                    type="button"
                    className="btn btn-ghost border border-[#C82829]/40 text-[#FFB4B4] hover:bg-[#C82829]/10"
                    onClick={() => void deleteBuyer()}
                    disabled={busy !== null}
                  >
                    {busy === "delete" ? "Deleting buyer data..." : "Delete buyer and start over"}
                  </button>
                  <p className="mt-2 text-xs leading-5 text-[#8CA3BA]">
                    Permanently removes the account, all cases and associated private files. The original enquiry and
                    staff audit trail are retained; linked invitations can be issued again.
                  </p>
                </div>
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Buyer progress</h3>
                <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
                  Completed steps are marked below; the highlighted step is where this application currently stands.
                  Current application status: <span className="text-[#E7D3A8]">{caseStatusLabel(detail.status)}</span>.
                </p>
                <ol aria-label="Buyer progress steps" className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {COMMITMENT_STAGES.map((stage, index) => {
                    const complete = progressComplete[stage.key];
                    const current = activeProgressStage === stage.key;
                    return (
                      <li
                        key={stage.key}
                        aria-current={current ? "step" : undefined}
                        className={`flex min-h-16 items-start gap-3 rounded-xl border p-3 ${
                          current
                            ? "border-[#C9A45C]/60 bg-[#C9A45C]/10"
                            : complete
                              ? "border-[#136F48]/40 bg-[#136F48]/5"
                              : "border-white/10 bg-[#0A1622]/40"
                        }`}
                      >
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                          current
                            ? "bg-[#C9A45C] text-[#0A1622]"
                            : complete
                              ? "bg-[#136F48] text-white"
                              : "bg-white/10 text-[#8CA3BA]"
                        }`}>
                          {complete ? "✓" : index + 1}
                        </span>
                        <span>
                          <span className={`block text-xs font-medium ${current || complete ? "text-white" : "text-[#8CA3BA]"}`}>
                            {stage.label}{current ? " · Current" : complete ? " · Complete" : ""}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-4 text-[#8CA3BA]">{stage.detail}</span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
                {detail.status === "AWAITING_REVIEW" && (
                  <p className="mt-3 rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
                    The buyer has submitted the signed agreement and is waiting for staff review. Review the agreement
                    and KYC below; approving lets the buyer continue to the commitment letter and payment steps.
                  </p>
                )}
                {detail.status === "CHANGES_REQUESTED" && (
                  <p className="mt-3 rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
                    Changes were requested. The buyer needs to update and resubmit before the application can be approved.
                  </p>
                )}
                {detail.status === "PLEDGE_CREATED" && !detail.legalAcceptedAt && (
                  <div className="mt-3 rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3">
                    <p className="text-xs leading-5 text-[#E7D3A8]">
                      The buyer must review the published documents and confirm this step themselves. You can email a
                      reminder with a direct link to the Legal documents page.
                    </p>
                    <button
                      type="button"
                      className="btn btn-ghost mt-3"
                      onClick={sendLegalReminder}
                      disabled={busy !== null}
                    >
                      {busy === "legal-reminder" ? "Sending reminder..." : "Email legal documents reminder"}
                    </button>
                  </div>
                )}
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Workflow status</h3>
                <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
                  Only allowed transitions are accepted. A reason is required for Changes requested, Rejected and Closed.
                  Approving reserves the selected available residence and locks the amount. Requesting changes after
                  approval (or rejecting/closing an approved or paid application) releases the reserved residence.
                  {detail.status === "PAYMENT_SENT"
                    ? " Confirm or return the payment proof in the payment section below."
                    : ""}
                </p>
                {nextTransitions.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-white/10 bg-[#0A1622]/50 p-3 text-xs text-[#9FB3C8]">
                    No manual status changes are available from {caseStatusLabel(detail.status)}.
                  </p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {nextTransitions.includes("APPROVED") && (
                      <button
                        type="button"
                        className="btn btn-gold"
                        onClick={approveCase}
                        disabled={busy === "transition"}
                      >
                        {busy === "transition" ? "Saving..." : "Approve and let buyer continue"}
                      </button>
                    )}
                    <form onSubmit={transitionCase} className="grid gap-3 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end">
                      <label className="block">
                        <span className="label">Next status</span>
                        <select className="input" value={transitionStatus} onChange={(event) => setTransitionStatus(event.target.value)} disabled={busy === "transition"}>
                          {nextTransitions.map((status) => (
                            <option key={status} value={status}>{caseStatusLabel(status)}</option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="label">
                          Reason / message shown to buyer{reasonRequired ? " (required)" : " (optional)"}
                        </span>
                        <input
                          className="input"
                          maxLength={1000}
                          value={transitionReason}
                          onChange={(event) => setTransitionReason(event.target.value)}
                          disabled={busy === "transition"}
                          placeholder={reasonRequired ? "Explain exactly what the buyer must change" : "Optional note for the buyer"}
                        />
                      </label>
                      <button className="btn btn-gold" type="submit" disabled={busy === "transition" || !transitionStatus || (reasonRequired && !transitionReason.trim())}>
                        {busy === "transition" ? "Saving..." : "Update status"}
                      </button>
                    </form>
                  </div>
                )}
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Assignment and next-step note</h3>
                <form onSubmit={saveSettings} className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="label">Assign application to</span>
                    <select className="input" value={assignedDraft} onChange={(event) => setAssignedDraft(event.target.value)} disabled={busy === "settings"}>
                      <option value="">Unassigned</option>
                      {data.staff.map((member) => (
                        <option key={member.id} value={member.id}>{member.name} ({member.role.replaceAll("_", " ").toLowerCase()})</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="label">Extra next step shown to buyer</span>
                    <input className="input" maxLength={300} value={nextStepDraft} onChange={(event) => setNextStepDraft(event.target.value)} disabled={busy === "settings"} placeholder="For example: Call the bank about the wire reference" />
                  </label>
                  <div className="sm:col-span-2">
                    <button className="btn btn-ghost" type="submit" disabled={busy === "settings"}>{busy === "settings" ? "Saving..." : "Save application settings"}</button>
                  </div>
                </form>
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">KYC identity documents</h3>
                    <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
                      Uploaded formats: PDF, JPG, PNG, HEIC.{" "}
                      {program
                        ? program.settings.kycRequiredBeforeApproval
                          ? "An APPROVED KYC document is required before this application can be approved (program setting)."
                          : "KYC approval is not required before approval (program setting), but you can still review the document."
                        : "Loading program settings..."}
                    </p>
                  </div>
                </div>
                {detail.documents.filter((doc) => doc.type === "KYC").length === 0 ? (
                  <p className="mt-2 text-xs text-[#8CA3BA]">
                    {detail.kycSkippedAt ? "The buyer skipped KYC so far." : "No KYC document uploaded yet."}
                  </p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {detail.documents.filter((doc) => doc.type === "KYC").map((document) => (
                      <div key={document.id} className="rounded-xl border border-white/10 p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm text-white">{document.title}</p>
                            <p className="mt-1 text-xs text-[#8CA3BA]">
                              {document.originalName ?? "file"} {document.sizeBytes ? `· ${formatBytes(document.sizeBytes)}` : ""} · uploaded {formatDate(document.createdAt)}
                            </p>
                            <p className="mt-1 text-xs text-[#E7D3A8]">
                              {BUYER_DOCUMENT_STATUS_LABELS[document.status] ?? document.status}
                              {document.reviewedBy ? ` by ${document.reviewedBy.name}` : ""}
                              {document.reviewNote ? ` · note: ${document.reviewNote}` : ""}
                            </p>
                          </div>
                          <a className="text-xs text-[#9FD0F2] hover:text-white" href={`/api/admin/buyer-documents/${encodeURIComponent(document.id)}/download`} target="_blank" rel="noopener noreferrer">
                            Download KYC file
                          </a>
                        </div>
                        {["PENDING_REVIEW", "NEEDS_ACTION", "REJECTED", "APPROVED"].includes(document.status) && (
                          <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
                            <input
                              className="input"
                              placeholder="Review note for the buyer (required for changes or rejection)"
                              value={kycNotes[document.id] ?? ""}
                              onChange={(event) => setKycNotes((value) => ({ ...value, [document.id]: event.target.value }))}
                              disabled={busy === `kyc-${document.id}`}
                            />
                            <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => reviewKyc(document.id, "APPROVED")} disabled={busy === `kyc-${document.id}`}>
                              Approve KYC
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost px-3 py-1.5 text-xs"
                              onClick={() => {
                                if (!(kycNotes[document.id] ?? "").trim()) {
                                  setError("Write a review note before requesting changes to the KYC document.");
                                  return;
                                }
                                reviewKyc(document.id, "NEEDS_ACTION");
                              }}
                              disabled={busy === `kyc-${document.id}`}
                            >
                              Request changes
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost px-3 py-1.5 text-xs text-[#FFB4B4]"
                              onClick={() => {
                                if (!(kycNotes[document.id] ?? "").trim()) {
                                  setError("Write a review note before rejecting the KYC document.");
                                  return;
                                }
                                if (!window.confirm("Reject this KYC document? The buyer can upload a replacement.")) return;
                                reviewKyc(document.id, "REJECTED");
                              }}
                              disabled={busy === `kyc-${document.id}`}
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Signed agreement and commitment letter</h3>
                {!detail.agreementSignedAt ? (
                  <p className="mt-2 text-xs text-[#8CA3BA]">The buyer has not signed the reservation agreement yet.</p>
                ) : (
                  <>
                    <p className="mt-2 text-xs leading-5 text-[#C6D3E0]">
                      Signed {formatDate(detail.agreementSignedAt)} by {detail.agreementSignerName ?? detail.buyer.name} · version {detail.agreementVersion}
                      {detail.agreementSignedIp ? ` · IP ${detail.agreementSignedIp}` : ""}
                    </p>
                    <div className="mt-3 space-y-2">
                      {detail.documents.filter((doc) => doc.type === "SIGNED_AGREEMENT" && !doc.isFinal).map((document) => (
                        <div key={document.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 p-3">
                          <div>
                            <p className="text-sm text-white">{document.title}</p>
                            <p className="mt-1 text-xs text-[#8CA3BA]">
                              {document.originalName} · {formatBytes(document.sizeBytes)} · {BUYER_DOCUMENT_STATUS_LABELS[document.status] ?? document.status}
                              {document.reviewNote ? ` · ${document.reviewNote}` : ""}
                            </p>
                          </div>
                          <a className="text-xs text-[#9FD0F2] hover:text-white" href={`/api/admin/buyer-documents/${encodeURIComponent(document.id)}/download`} target="_blank" rel="noopener noreferrer">
                            Download signed PDF
                          </a>
                        </div>
                      ))}
                    </div>
                    {detail.agreementSnapshot && (
                      <details className="mt-3 rounded-xl border border-white/10 bg-[#0A1622]/50 p-3">
                        <summary className="cursor-pointer text-xs font-medium text-[#E7D3A8]">View signed agreement text snapshot</summary>
                        <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-5 text-[#C6D3E0]">
                          {detail.agreementSnapshot}
                        </pre>
                      </details>
                    )}
                  </>
                )}

                <div className="mt-4 border-t border-white/10 pt-4">
                  <h4 className="text-sm font-semibold text-white">Commitment letter</h4>
                  {!detail.commitmentLetterReference || !wire ? (
                    <p className="mt-1 text-xs text-[#8CA3BA]">No commitment letter generated yet.</p>
                  ) : (
                    <>
                      <p className="mt-1 text-xs text-[#C6D3E0]">
                        Reference {detail.commitmentLetterReference} · generated {formatDate(detail.commitmentLetterGeneratedAt)} · version {detail.commitmentLetterVersion}
                        {wire.draft ? " · DRAFT (legal review not complete)" : ""}
                      </p>
                      <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                        <div className="rounded-lg border border-white/10 p-2">
                          <dt className="text-[#8CA3BA]">Investor on letter</dt>
                          <dd className="mt-0.5 text-white">{wire.investorName} · {wire.nationality} · {wire.documentType} {wire.idNumber}</dd>
                        </div>
                        <div className="rounded-lg border border-white/10 p-2">
                          <dt className="text-[#8CA3BA]">Expected funding date</dt>
                          <dd className="mt-0.5 text-white">{wire.expectedFundingDate}</dd>
                        </div>
                        <div className="rounded-lg border border-white/10 p-2 sm:col-span-2">
                          <dt className="text-[#8CA3BA]">Designated account printed on the letter</dt>
                          <dd className="mt-0.5 break-words text-white">
                            {wire.beneficiaryName} · {wire.bankName} · {wire.accountNumber} · SWIFT {wire.swiftCode}
                            {wire.routingNumber ? ` · routing ${wire.routingNumber}` : ""} · memo {wire.referenceMemo}
                          </dd>
                        </div>
                      </dl>
                      {wire.draft && (
                        <p className="mt-2 rounded-lg border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-2 text-xs leading-5 text-[#E7D3A8]">
                          This letter is marked DRAFT. Confirm with the buyer that they re-check company/bank details with
                          staff before paying if the program settings change.
                        </p>
                      )}
                    </>
                  )}
                  {detail.documents.filter((doc) => doc.type === "COMMITMENT_LETTER").map((document) => (
                    <div key={document.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 p-3">
                      <p className="text-xs text-[#C6D3E0]">
                        {document.title} · {document.originalName} · {BUYER_DOCUMENT_STATUS_LABELS[document.status] ?? document.status} · {formatDate(document.createdAt)}
                      </p>
                      <a className="text-xs text-[#9FD0F2] hover:text-white" href={`/api/admin/buyer-documents/${encodeURIComponent(document.id)}/download`} target="_blank" rel="noopener noreferrer">
                        Download letter
                      </a>
                    </div>
                  ))}
                </div>
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Payment proof and completion</h3>
                <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
                  Confirm only after the normal finance check: the exact committed amount ({money(detail.priceUsd)}) must
                  have arrived in the designated account. Confirming marks the application Complete and generates the
                  buyer&apos;s password-protected final PDFs. &quot;Needs action&quot; returns the application to Approved
                  so the buyer can upload a new proof.
                </p>
                {detail.status === "PAYMENT_SENT" && pendingPayment ? (
                  <div className="mt-3 rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-white">
                          {pendingPayment.label} · buyer declared {money(pendingPayment.amountUsd)}
                        </p>
                        <p className="mt-1 text-xs text-[#8CA3BA]">
                          Expected {money(detail.priceUsd)} · {PAYMENT_STATUS_LABELS[pendingPayment.status] ?? pendingPayment.status}
                          {pendingPayment.reportedAt ? ` · submitted ${formatDate(pendingPayment.reportedAt)}` : ""}
                        </p>
                        <p className="mt-1 text-xs text-[#C6D3E0]">
                          Payment date: {pendingPayment.paidAt ? formatDate(pendingPayment.paidAt) : "not given"}
                          {" · "}Transaction reference: {pendingPayment.receiptReference ?? "not given"}
                        </p>
                        {detail.priceUsd !== null && pendingPayment.amountUsd !== detail.priceUsd && (
                          <p className="mt-1 text-xs text-[#FFB4B4]">
                            The declared amount is different from the expected committed amount ({money(detail.priceUsd)}).
                            Check the bank receipt and the designated account before confirming.
                          </p>
                        )}
                        {pendingPayment.evidenceDocument && (
                          <p className="mt-1 text-xs text-[#C6D3E0]">
                            Proof file: {pendingPayment.evidenceDocument.originalName ?? pendingPayment.evidenceDocument.title}
                          </p>
                        )}
                      </div>
                      {pendingPayment.evidenceDocument && (
                        <a className="btn btn-ghost btn-sm" href={`/api/admin/buyer-documents/${encodeURIComponent(pendingPayment.evidenceDocument.id)}/download`} target="_blank" rel="noopener noreferrer">
                          Open payment proof
                        </a>
                      )}
                    </div>
                    <label className="mt-3 block">
                      <span className="label">Review note for the buyer (required for Needs action)</span>
                      <textarea
                        className="input min-h-20"
                        maxLength={1000}
                        value={paymentNote}
                        onChange={(event) => setPaymentNote(event.target.value)}
                        disabled={busy === "payment"}
                        placeholder="For example: The receipt does not show the reference memo. Upload the bank confirmation with the reference."
                      />
                    </label>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" className="btn btn-gold" onClick={() => reviewPayment("CONFIRM")} disabled={busy === "payment"}>
                        {busy === "payment" ? "Saving..." : "Confirm payment & complete"}
                      </button>
                      <button type="button" className="btn btn-ghost" onClick={() => reviewPayment("NEEDS_ACTION")} disabled={busy === "payment"}>
                        Needs action (send back to Approved)
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[#8CA3BA]">
                    {detail.status === "APPROVED"
                      ? "Waiting for the buyer to generate the letter, send the wire and upload proof."
                      : detail.status === "COMPLETE"
                        ? "Payment confirmed and application complete."
                        : "No pending payment proof to review at this status."}
                  </p>
                )}

                {detail.payments.length > 0 && (
                  <div className="mt-4 space-y-2">
                    {detail.payments.map((payment) => (
                      <div key={payment.id} className="rounded-xl border border-white/10 p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm text-white">{payment.label} · {money(payment.amountUsd)}</p>
                            <p className="mt-1 text-xs text-[#8CA3BA]">
                              {PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}
                              {payment.reportedAt ? ` · submitted ${formatDate(payment.reportedAt)}` : ` · created ${formatDate(payment.createdAt)}`}
                              {payment.paidAt ? ` · payment date ${formatDate(payment.paidAt)}` : ""}
                              {payment.receiptReference ? ` · reference ${payment.receiptReference}` : ""}
                            </p>
                            {payment.verifiedBy && payment.verifiedAt && (
                              <p className="mt-1 text-xs text-[#9FB3C8]">
                                Reviewed by {payment.verifiedBy.name} on {formatDate(payment.verifiedAt)}
                                {payment.verifiedAmountUsd !== null ? ` · confirmed ${money(payment.verifiedAmountUsd)}` : ""}
                              </p>
                            )}
                            {payment.reviewNote && <p className="mt-1 text-xs text-[#C6D3E0]">Note: {payment.reviewNote}</p>}
                          </div>
                          {payment.evidenceDocument && (
                            <a className="text-xs text-[#9FD0F2] hover:text-white" href={`/api/admin/buyer-documents/${encodeURIComponent(payment.evidenceDocument.id)}/download`} target="_blank" rel="noopener noreferrer">
                              Open proof
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Final documents issued</h3>
                {detail.documents.filter((doc) => doc.isFinal).length === 0 ? (
                  <p className="mt-2 text-xs text-[#8CA3BA]">Final password-protected documents are created when payment is confirmed.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {detail.documents.filter((doc) => doc.isFinal).map((document) => (
                      <li key={document.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 p-3">
                        <div className="min-w-0">
                          <p className="text-sm text-white">{document.title}</p>
                          <p className="mt-1 break-all font-mono text-[11px] text-[#8CA3BA]">SHA-256 {document.sha256}</p>
                        </div>
                        <a className="text-xs text-[#9FD0F2] hover:text-white" href={`/api/admin/buyer-documents/${encodeURIComponent(document.id)}/download`} target="_blank" rel="noopener noreferrer">
                          Download issued PDF
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-[11px] leading-5 text-[#8CA3BA]">
                  Final PDFs are encrypted with the buyer&apos;s Buyer ID as the user password. The admin download here
                  shows the stored file; the buyer opens it with their Buyer ID.
                </p>
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Notes and messages</h3>
                <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">Internal notes are never returned to the buyer. Buyer-visible messages appear in their portal and trigger an email.</p>
                <div className="mt-3 space-y-2">
                  {detail.notes.length === 0 && <p className="text-xs text-[#8CA3BA]">No notes yet.</p>}
                  {detail.notes.map((note) => (
                    <div key={note.id} className={`rounded-xl border p-3 text-sm leading-6 ${note.visibility === "INTERNAL" ? "border-[#C82829]/30 bg-[#C82829]/5" : "border-[#C9A45C]/25 bg-[#C9A45C]/5"}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8CA3BA]">
                        <span>
                          {note.visibility === "INTERNAL" ? "INTERNAL - buyer cannot see" : "VISIBLE TO BUYER"} ·{" "}
                          {note.authorUser?.name ?? note.authorBuyer?.name ?? "System"}
                        </span>
                        <span>{formatDate(note.createdAt)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-[#E8EEF5]">{note.body}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={addNote} className="mt-4 space-y-3 rounded-xl border border-white/10 bg-[#0A1622]/50 p-4">
                  <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
                    <label className="block">
                      <span className="label">Visibility</span>
                      <select className="input" value={noteVisibility} onChange={(event) => setNoteVisibility(event.target.value)} disabled={busy === "note"}>
                        <option value="INTERNAL">Internal note</option>
                        <option value="BUYER">Message visible to buyer</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="label">Note</span>
                      <textarea className="input min-h-20" required maxLength={4000} value={noteBody} onChange={(event) => setNoteBody(event.target.value)} disabled={busy === "note"} />
                    </label>
                  </div>
                  <button className="btn btn-ghost" type="submit" disabled={busy === "note"}>{busy === "note" ? "Saving..." : "Add note"}</button>
                </form>
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Status history</h3>
                {detail.statusHistory.length === 0 && <p className="mt-2 text-xs text-[#8CA3BA]">No history recorded.</p>}
                <ol className="mt-3 space-y-2 border-l border-white/10 pl-4">
                  {detail.statusHistory.map((entry) => (
                    <li key={entry.id} className="text-xs leading-5 text-[#B9C9D8]">
                      <span className="text-white">
                        {entry.fromStatus ? `${caseStatusLabel(entry.fromStatus)} -> ` : ""}
                        {caseStatusLabel(entry.toStatus)}
                      </span>
                      <span className="text-[#8CA3BA]">
                        {" "}· {formatDate(entry.createdAt)}
                        {entry.changedByUser ? ` · ${entry.changedByUser.name}` : entry.changedByBuyer ? ` · ${entry.changedByBuyer.name}` : ""}
                      </span>
                      {entry.reason && <p className="mt-0.5 text-[#9FB3C8]">{entry.reason}</p>}
                    </li>
                  ))}
                </ol>
              </article>
            </div>
          )}
        </section>
    </div>
  );
}
