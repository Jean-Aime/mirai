"use client";

import { useState, type FormEvent } from "react";
import {
  BUYER_DOCUMENT_STATUS_LABELS,
  CASE_STATUSES,
  caseStatusDescription,
  caseStatusLabel,
  DOCUMENT_REQUEST_STATUS_LABELS,
  DOCUMENT_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  allowedStaffTransitions,
} from "@/lib/buyer-workflow";

interface BuyerSummary {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  country: string | null;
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
  paymentEvidenceEnabled: boolean;
  assignedToId: string | null;
  createdAt: string;
  updatedAt: string;
  buyer: BuyerSummary;
  residence: { id: string; floorLabel: string; bedrooms: number; status: string; priceUsd: number | null } | null;
  assignedTo: { id: string; name: string } | null;
  documentRequests: { id: string; status: string; title: string; createdAt: string }[];
  documents: { id: string; status: string; type: string; title: string; createdAt: string }[];
  payments: { id: string; status: string; amountUsd: number; createdAt: string }[];
  statusHistory: { id: string; fromStatus: string | null; toStatus: string; reason: string | null; createdAt: string }[];
}

interface RequirementRow {
  id: string;
  key: string;
  type: string;
  title: string;
  reason: string;
  allowedFormats: string[];
  maxSizeMb: number;
  isActive: boolean;
  sortOrder: number;
}

interface CaseListResponse {
  cases: CaseListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  counts: { all: number; registrations: number; review: number; documents: number; payments: number };
  staff: { id: string; name: string; email: string; role: string }[];
  requirements: RequirementRow[];
}

interface DocumentDetail {
  id: string;
  type: string;
  title: string;
  status: string;
  originalName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  requestId: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  reviewedBy: { name: string } | null;
  request: { id: string; title: string } | null;
}

interface RequestDetail {
  id: string;
  documentType: string;
  title: string;
  reason: string;
  allowedFormats: string[];
  maxSizeMb: number;
  status: string;
  staffNote: string | null;
  createdAt: string;
  requestedBy: { name: string } | null;
  documents: DocumentDetail[];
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
  reportedAt: string | null;
  verifiedAt: string | null;
  verifiedAmountUsd: number | null;
  reviewNote: string | null;
  createdAt: string;
  verifiedBy: { name: string } | null;
  recordedBy: { name: string } | null;
  evidenceDocument: { id: string; originalName: string | null; title: string } | null;
}

interface CaseDetail {
  id: string;
  status: string;
  priceUsd: number | null;
  confirmedAmountUsd: number;
  decisionReason: string | null;
  nextStep: string | null;
  paymentEvidenceEnabled: boolean;
  assignedToId: string | null;
  createdAt: string;
  updatedAt: string;
  buyer: BuyerSummary;
  residence: { id: string; type: string; bedrooms: number; floorLabel: string; viewLabel: string; status: string; priceUsd: number | null } | null;
  assignedTo: { id: string; name: string } | null;
  documents: DocumentDetail[];
  documentRequests: RequestDetail[];
  notes: NoteDetail[];
  statusHistory: HistoryDetail[];
  payments: PaymentDetail[];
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
  if (!value) return "";
  return new Date(value).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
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

export function BuyerCaseManager({ initialData }: { initialData: CaseListResponse }) {
  const [data, setData] = useState(initialData);
  const [filters, setFilters] = useState<Filters>({ q: "", queue: "", status: "", assignedToId: "" });
  const [loadingList, setLoadingList] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CaseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [transitionStatus, setTransitionStatus] = useState("");
  const [transitionReason, setTransitionReason] = useState("");
  const [assignedDraft, setAssignedDraft] = useState("");
  const [nextStepDraft, setNextStepDraft] = useState("");
  const [evidenceDraft, setEvidenceDraft] = useState(false);
  const [noteBody, setNoteBody] = useState("");
  const [noteVisibility, setNoteVisibility] = useState("INTERNAL");

  const [templateId, setTemplateId] = useState("");
  const [customType, setCustomType] = useState("IDENTITY");
  const [customTitle, setCustomTitle] = useState("");
  const [customReason, setCustomReason] = useState("");
  const [customFormats, setCustomFormats] = useState("pdf,jpg,jpeg,png");
  const [customMax, setCustomMax] = useState("10");
  const [requestNote, setRequestNote] = useState("");
  const [docNotes, setDocNotes] = useState<Record<string, string>>({});
  const [paymentDrafts, setPaymentDrafts] = useState<Record<string, { amount: string; reference: string; reason: string }>>({});

  const [reqKey, setReqKey] = useState("");
  const [reqType, setReqType] = useState("IDENTITY");
  const [reqTitle, setReqTitle] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [reqFormats, setReqFormats] = useState("pdf,jpg,jpeg,png");
  const [reqMax, setReqMax] = useState("10");
  const [reqSort, setReqSort] = useState("0");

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
      setError(cause instanceof Error ? cause.message : "Could not load cases.");
    } finally {
      setLoadingList(false);
    }
  }

  async function loadDetail(id: string) {
    setDetailLoading(true);
    try {
      const result = await getJson<{ case: CaseDetail }>(`/api/admin/buyer-cases/${encodeURIComponent(id)}`);
      setDetail(result.case);
      setTransitionStatus(allowedStaffTransitions(result.case.status)[0] ?? "");
      setTransitionReason("");
      setAssignedDraft(result.case.assignedToId ?? "");
      setNextStepDraft(result.case.nextStep ?? "");
      setEvidenceDraft(result.case.paymentEvidenceEnabled);
      setDocNotes({});
      setPaymentDrafts({});
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the case.");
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

  function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    void run("settings", () =>
      sendJson(`/api/admin/buyer-cases/${encodeURIComponent(detail.id)}`, "PATCH", {
        assignedToId: assignedDraft || null,
        nextStep: nextStepDraft || null,
        paymentEvidenceEnabled: evidenceDraft,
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

  function requestDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    const body =
      templateId && templateId !== "custom"
        ? { requirementId: templateId, staffNote: requestNote || undefined }
        : {
            type: customType,
            title: customTitle,
            reason: customReason,
            allowedFormats: customFormats
              .split(",")
              .map((item) => item.trim().toLowerCase())
              .filter(Boolean),
            maxSizeMb: Number(customMax),
            staffNote: requestNote || undefined,
          };
    void run("request", async () => {
      const result = await sendJson<{ message?: string }>(
        `/api/admin/buyer-cases/${encodeURIComponent(detail.id)}/document-requests`,
        "POST",
        body
      );
      setCustomTitle("");
      setCustomReason("");
      setRequestNote("");
      return result;
    });
  }

  function cancelRequest(requestId: string) {
    if (!detail) return;
    if (!window.confirm("Cancel this document request? The buyer will see it as cancelled.")) return;
    void run(`cancel-${requestId}`, () =>
      sendJson(
        `/api/admin/buyer-cases/${encodeURIComponent(detail.id)}/document-requests/${encodeURIComponent(requestId)}`,
        "PATCH",
        {}
      )
    );
  }

  function reviewDocument(id: string, status: "APPROVED" | "NEEDS_ACTION") {
    void run(`doc-${id}`, () =>
      sendJson(`/api/admin/buyer-documents/${encodeURIComponent(id)}`, "PATCH", {
        status,
        note: docNotes[id] || undefined,
      })
    );
  }

  function reviewPayment(payment: PaymentDetail, action: "CONFIRM" | "REJECT") {
    const draft = paymentDrafts[payment.id] ?? {
      amount: String(payment.amountUsd),
      reference: payment.receiptReference ?? "",
      reason: "",
    };
    if (action === "REJECT" && !draft.reason.trim()) {
      setError("Write a reason before rejecting reported payment evidence.");
      return;
    }
    void run(`pay-${payment.id}`, () =>
      sendJson(`/api/admin/buyer-payments/${encodeURIComponent(payment.id)}`, "PATCH", {
        action,
        ...(action === "CONFIRM"
          ? {
              verifiedAmountUsd: Number(draft.amount),
              receiptReference: draft.reference || undefined,
              reason: draft.reason || undefined,
            }
          : { reason: draft.reason }),
      })
    );
  }

  function createRequirement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run("req-create", async () => {
      const result = await sendJson<{ message?: string }>("/api/admin/document-requirements", "POST", {
        key: reqKey,
        type: reqType,
        title: reqTitle,
        reason: reqReason,
        allowedFormats: reqFormats
          .split(",")
          .map((item) => item.trim().toLowerCase())
          .filter(Boolean),
        maxSizeMb: Number(reqMax),
        sortOrder: Number(reqSort),
      });
      setReqKey("");
      setReqTitle("");
      setReqReason("");
      return result;
    });
  }

  function toggleRequirement(requirement: RequirementRow) {
    void run(`req-${requirement.id}`, () =>
      sendJson(`/api/admin/document-requirements/${encodeURIComponent(requirement.id)}`, "PATCH", {
        isActive: !requirement.isActive,
      })
    );
  }

  function deleteRequirement(requirement: RequirementRow) {
    if (!window.confirm(`Delete the document requirement template "${requirement.title}"? Existing requests keep their copy.`)) return;
    void run(`req-del-${requirement.id}`, () =>
      sendJson(`/api/admin/document-requirements/${encodeURIComponent(requirement.id)}`, "DELETE")
    );
  }

  const tabs = [
    { key: "", label: "All cases", count: data.counts.all },
    { key: "registrations", label: "New registrations", count: data.counts.registrations },
    { key: "review", label: "Awaiting review", count: data.counts.review },
    { key: "documents", label: "Requested documents", count: data.counts.documents },
    { key: "payments", label: "Payments reported", count: data.counts.payments },
  ];

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-xl border border-[#C82829]/40 bg-[#C82829]/10 p-3 text-sm text-[#FFB4B4]">{error}</p>}
      {actionMessage && <p role="status" className="rounded-xl border border-[#136F48]/40 bg-[#136F48]/10 p-3 text-sm text-[#B6E3C9]">{actionMessage}</p>}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Buyer case queues">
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

      <form onSubmit={submitSearch} className="grid gap-3 rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 md:grid-cols-[1.4fr_1fr_1fr_1fr_auto] md:items-end">
        <label className="block">
          <span className="label">Search</span>
          <input className="input" placeholder="Name, email, case or unit" value={filters.q} onChange={(event) => setFilters((value) => ({ ...value, q: event.target.value }))} />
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

      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <section aria-label="Buyer cases" className="space-y-3">
          {data.cases.length === 0 && (
            <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-6 text-sm text-[#9FB3C8]">
              {loadingList ? "Loading cases..." : "No buyer cases match these filters."}
            </div>
          )}
          {data.cases.map((item) => {
            const pendingDocs = item.documents.filter((doc) => doc.status === "PENDING_REVIEW").length + item.documentRequests.filter((req) => ["REQUESTED", "SUBMITTED", "NEEDS_ACTION"].includes(req.status)).length;
            const pendingPayments = item.payments.filter((payment) => payment.status === "PENDING").length;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => void openCase(item.id)}
                className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                  selectedId === item.id
                    ? "border-[#C9A45C]/60 bg-[#122536]"
                    : "border-white/10 bg-[#0D1D2B] hover:border-white/20"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{item.buyer.name}</p>
                    <p className="mt-0.5 truncate text-xs text-[#8CA3BA]">{item.buyer.email}</p>
                  </div>
                  <span className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[10px] text-[#E7D3A8]">
                    {caseStatusLabel(item.status)}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#9FB3C8]">
                  {item.residence ? `Unit ${item.residence.id} · ${money(item.priceUsd)}` : "No residence selected"}
                </p>
                <p className="mt-1 text-[11px] text-[#8CA3BA]">
                  {item.buyer.emailVerifiedAt ? "Email verified" : "Email not verified"}
                  {item.assignedTo ? ` · ${item.assignedTo.name}` : " · Unassigned"}
                  {pendingDocs > 0 ? ` · ${pendingDocs} doc action` : ""}
                  {pendingPayments > 0 ? ` · ${pendingPayments} payment to review` : ""}
                </p>
                <p className="mt-1 text-[11px] text-[#5C7288]">Updated {formatDate(item.updatedAt)}</p>
              </button>
            );
          })}
          <div className="flex items-center justify-between gap-2 text-xs text-[#9FB3C8]">
            <button
              type="button"
              className="btn btn-ghost px-3 py-1.5 text-xs"
              disabled={loadingList || data.page <= 1}
              onClick={() => void loadList({ page: data.page - 1 })}
            >
              Previous
            </button>
            <span>Page {data.page} of {data.totalPages} · {data.total} cases</span>
            <button
              type="button"
              className="btn btn-ghost px-3 py-1.5 text-xs"
              disabled={loadingList || data.page >= data.totalPages}
              onClick={() => void loadList({ page: data.page + 1 })}
            >
              Next
            </button>
          </div>
        </section>

        <section aria-label="Case details" className="min-w-0">
          {!selectedId && (
            <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-7 text-sm text-[#9FB3C8]">
              Choose a case from the queue to review the buyer profile, documents, requests, payment evidence and status history.
            </div>
          )}
          {selectedId && detailLoading && !detail && (
            <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-7 text-sm text-[#9FB3C8]">Loading case...</div>
          )}
          {detail && (
            <div className="space-y-5">
              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="eyebrow">CASE {detail.id.slice(-8).toUpperCase()}</p>
                    <h2 className="display mt-2 text-2xl text-white">{detail.buyer.name}</h2>
                    <p className="mt-1 text-sm text-[#9FB3C8]">
                      {detail.buyer.email}
                      {detail.buyer.phone ? ` · ${detail.buyer.phone}` : ""}
                      {detail.buyer.country ? ` · ${detail.buyer.country}` : ""}
                    </p>
                    <p className="mt-1 text-xs text-[#8CA3BA]">
                      Email {detail.buyer.emailVerifiedAt ? "verified" : "NOT verified"} · 2FA {detail.buyer.twoFactorEnabled ? "enabled" : "not enabled"} · Registered {formatDate(detail.buyer.createdAt ?? detail.createdAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs uppercase tracking-wider text-[#8CA3BA]">Current status</p>
                    <p className="mt-1 text-lg font-medium text-[#E7D3A8]">{caseStatusLabel(detail.status)}</p>
                    <p className="mt-1 max-w-xs text-xs leading-5 text-[#9FB3C8]">{caseStatusDescription(detail.status)}</p>
                  </div>
                </div>
                <div className="mt-4 grid gap-3 border-t border-white/10 pt-4 text-sm sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-[#8CA3BA]">Residence interest</p>
                    <p className="mt-1 text-white">
                      {detail.residence ? `${detail.residence.id} · ${detail.residence.bedrooms} BR · ${detail.residence.floorLabel} (${detail.residence.status.toLowerCase()})` : "None selected"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#8CA3BA]">Price snapshot</p>
                    <p className="mt-1 text-white">{detail.priceUsd !== null ? money(detail.priceUsd) : "Not priced"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#8CA3BA]">Confirmed payments</p>
                    <p className="mt-1 text-white">{money(detail.confirmedAmountUsd)}</p>
                  </div>
                </div>
                {detail.decisionReason && (
                  <p className="mt-3 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
                    Last recorded staff reason: {detail.decisionReason}
                  </p>
                )}
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Case workflow</h3>
                <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
                  Only allowed transitions are accepted. A reason is required for Documents requested, More information needed, Approved to proceed, Rejected and Closed. Approval never implies a signed contract, confirmed reservation, payment or ownership.
                </p>
                <form onSubmit={transitionCase} className="mt-3 grid gap-3 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end">
                  <label className="block">
                    <span className="label">Next status</span>
                    <select className="input" value={transitionStatus} onChange={(event) => setTransitionStatus(event.target.value)} disabled={busy === "transition" || allowedStaffTransitions(detail.status).length === 0}>
                      {allowedStaffTransitions(detail.status).length === 0 ? (
                        <option value="">No further status changes</option>
                      ) : (
                        allowedStaffTransitions(detail.status).map((status) => (
                          <option key={status} value={status}>{caseStatusLabel(status)}</option>
                        ))
                      )}
                    </select>
                  </label>
                  <label className="block">
                    <span className="label">Reason / explanation visible to buyer</span>
                    <input className="input" maxLength={1000} value={transitionReason} onChange={(event) => setTransitionReason(event.target.value)} disabled={busy === "transition"} placeholder="Explain the decision or next step" />
                  </label>
                  <button className="btn btn-gold" type="submit" disabled={busy === "transition" || !transitionStatus}>
                    {busy === "transition" ? "Saving..." : "Update status"}
                  </button>
                </form>
                {detail.status === "RESERVATION_IN_PROGRESS" && detail.residence && (
                  <p className="mt-2 text-xs text-[#8CA3BA]">Starting the reservation marks the selected available residence as Reserved.</p>
                )}
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Assignment and staff-confirmed step</h3>
                <form onSubmit={saveSettings} className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="label">Assign case to</span>
                    <select className="input" value={assignedDraft} onChange={(event) => setAssignedDraft(event.target.value)} disabled={busy === "settings"}>
                      <option value="">Unassigned</option>
                      {data.staff.map((member) => (
                        <option key={member.id} value={member.id}>{member.name} ({member.role.replaceAll("_", " ").toLowerCase()})</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="label">Next step shown to buyer</span>
                    <input className="input" maxLength={300} value={nextStepDraft} onChange={(event) => setNextStepDraft(event.target.value)} disabled={busy === "settings"} placeholder="For example: Send the reservation details by email" />
                  </label>
                  <label className="flex items-center gap-2 text-sm text-[#C6D3E0] sm:col-span-2">
                    <input type="checkbox" checked={evidenceDraft} onChange={(event) => setEvidenceDraft(event.target.checked)} disabled={busy === "settings"} />
                    Allow the buyer to submit payment evidence (only after Approved to proceed)
                  </label>
                  <div className="sm:col-span-2">
                    <button className="btn btn-ghost" type="submit" disabled={busy === "settings"}>{busy === "settings" ? "Saving..." : "Save case settings"}</button>
                  </div>
                </form>
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Document requests</h3>
                <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
                  The buyer sees the title, reason, allowed formats and size limit in their portal.
                </p>
                <div className="mt-3 space-y-2">
                  {detail.documentRequests.length === 0 && <p className="text-xs text-[#8CA3BA]">No document requests yet.</p>}
                  {detail.documentRequests.map((request) => (
                    <div key={request.id} className="rounded-xl border border-white/10 p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm text-white">{request.title}</p>
                          <p className="mt-1 text-xs text-[#8CA3BA]">
                            {request.reason}
                          </p>
                          <p className="mt-1 text-[11px] text-[#8CA3BA]">
                            {request.allowedFormats.join(", ").toUpperCase()} · max {request.maxSizeMb} MB · requested {formatDate(request.createdAt)}
                            {request.requestedBy ? ` by ${request.requestedBy.name}` : ""}
                          </p>
                          {request.staffNote && <p className="mt-1 text-xs text-[#C6D3E0]">Staff note: {request.staffNote}</p>}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-[#E7D3A8]">{DOCUMENT_REQUEST_STATUS_LABELS[request.status] ?? request.status}</span>
                          {["REQUESTED", "SUBMITTED", "NEEDS_ACTION"].includes(request.status) && (
                            <button type="button" className="text-xs text-[#FFB4B4] hover:text-white" onClick={() => cancelRequest(request.id)} disabled={busy === `cancel-${request.id}`}>
                              Cancel request
                            </button>
                          )}
                        </div>
                      </div>
                      {request.documents.length > 0 && (
                        <p className="mt-2 text-[11px] text-[#8CA3BA]">
                          Attached: {request.documents.map((doc) => `${doc.title} (${BUYER_DOCUMENT_STATUS_LABELS[doc.status] ?? doc.status})`).join(", ")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
                <form onSubmit={requestDocument} className="mt-4 space-y-3 rounded-xl border border-white/10 bg-[#0A1622]/50 p-4">
                  <p className="text-sm font-medium text-white">Request a document</p>
                  <label className="block">
                    <span className="label">Requirement template</span>
                    <select className="input" value={templateId} onChange={(event) => setTemplateId(event.target.value)} disabled={busy === "request"}>
                      <option value="">Choose a template</option>
                      {data.requirements.filter((requirement) => requirement.isActive).map((requirement) => (
                        <option key={requirement.id} value={requirement.id}>{requirement.title} (max {requirement.maxSizeMb} MB)</option>
                      ))}
                      <option value="custom">Custom request</option>
                    </select>
                  </label>
                  {templateId === "custom" && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block">
                        <span className="label">Document type</span>
                        <select className="input" value={customType} onChange={(event) => setCustomType(event.target.value)}>
                          {Object.entries(DOCUMENT_TYPE_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="label">Title</span>
                        <input className="input" maxLength={120} value={customTitle} onChange={(event) => setCustomTitle(event.target.value)} />
                      </label>
                      <label className="block sm:col-span-2">
                        <span className="label">Why it is needed</span>
                        <input className="input" maxLength={1000} value={customReason} onChange={(event) => setCustomReason(event.target.value)} />
                      </label>
                      <label className="block">
                        <span className="label">Allowed formats (comma separated)</span>
                        <input className="input" value={customFormats} onChange={(event) => setCustomFormats(event.target.value)} />
                      </label>
                      <label className="block">
                        <span className="label">Max size (MB)</span>
                        <input className="input" type="number" min="1" max="25" value={customMax} onChange={(event) => setCustomMax(event.target.value)} />
                      </label>
                    </div>
                  )}
                  <label className="block">
                    <span className="label">Extra staff note for the buyer (optional)</span>
                    <input className="input" maxLength={1000} value={requestNote} onChange={(event) => setRequestNote(event.target.value)} />
                  </label>
                  <button className="btn btn-gold" type="submit" disabled={busy === "request" || !templateId}>
                    {busy === "request" ? "Sending..." : "Add document request"}
                  </button>
                </form>
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Submitted documents</h3>
                {detail.documents.length === 0 && <p className="mt-2 text-xs text-[#8CA3BA]">No documents uploaded.</p>}
                <div className="mt-3 space-y-3">
                  {detail.documents.map((document) => (
                    <div key={document.id} className="rounded-xl border border-white/10 p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm text-white">{document.title}</p>
                          <p className="mt-1 text-xs text-[#8CA3BA]">
                            {DOCUMENT_TYPE_LABELS[document.type] ?? document.type} · {document.originalName ?? "file"}
                            {document.sizeBytes ? ` · ${Math.ceil(document.sizeBytes / 1024)} KB` : ""} · uploaded {formatDate(document.createdAt)}
                          </p>
                          <p className="mt-1 text-xs text-[#E7D3A8]">
                            {BUYER_DOCUMENT_STATUS_LABELS[document.status] ?? document.status}
                            {document.reviewedBy ? ` by ${document.reviewedBy.name}` : ""}
                            {document.reviewNote ? ` · note: ${document.reviewNote}` : ""}
                          </p>
                        </div>
                        <a className="text-xs text-[#9FD0F2] hover:text-white" href={`/api/admin/buyer-documents/${encodeURIComponent(document.id)}/download`} target="_blank" rel="noopener noreferrer">
                          Download
                        </a>
                      </div>
                      {["PENDING_REVIEW", "NEEDS_ACTION"].includes(document.status) && (
                        <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                          <input
                            className="input"
                            placeholder="Review note for the buyer (optional)"
                            value={docNotes[document.id] ?? ""}
                            onChange={(event) => setDocNotes((value) => ({ ...value, [document.id]: event.target.value }))}
                            disabled={busy === `doc-${document.id}`}
                          />
                          <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => reviewDocument(document.id, "APPROVED")} disabled={busy === `doc-${document.id}`}>
                            Approve
                          </button>
                          <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => reviewDocument(document.id, "NEEDS_ACTION")} disabled={busy === `doc-${document.id}`}>
                            Needs action
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Payment evidence and reconciliation</h3>
                <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
                  Confirming a reported payment records the verifier, date, verified amount and audit entry. Only confirm after the normal finance check.
                </p>
                {detail.payments.length === 0 && <p className="mt-2 text-xs text-[#8CA3BA]">No payments reported or recorded.</p>}
                <div className="mt-3 space-y-3">
                  {detail.payments.map((payment) => {
                    const draft = paymentDrafts[payment.id] ?? {
                      amount: String(payment.amountUsd),
                      reference: payment.receiptReference ?? "",
                      reason: "",
                    };
                    return (
                      <div key={payment.id} className="rounded-xl border border-white/10 p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm text-white">
                              {payment.label} · {money(payment.amountUsd)}
                            </p>
                            <p className="mt-1 text-xs text-[#8CA3BA]">
                              {PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}
                              {payment.receiptReference ? ` · ref ${payment.receiptReference}` : ""}
                              {payment.reportedAt ? ` · reported ${formatDate(payment.reportedAt)}` : ` · created ${formatDate(payment.createdAt)}`}
                            </p>
                            {payment.verifiedBy && payment.verifiedAt && (
                              <p className="mt-1 text-xs text-[#9FB3C8]">
                                Reviewed by {payment.verifiedBy.name} on {formatDate(payment.verifiedAt)}
                                {payment.verifiedAmountUsd !== null ? ` · verified ${money(payment.verifiedAmountUsd)}` : ""}
                              </p>
                            )}
                            {payment.reviewNote && <p className="mt-1 text-xs text-[#C6D3E0]">Note: {payment.reviewNote}</p>}
                          </div>
                          {payment.evidenceDocument && (
                            <a className="text-xs text-[#9FD0F2] hover:text-white" href={`/api/admin/buyer-documents/${encodeURIComponent(payment.evidenceDocument.id)}/download`} target="_blank" rel="noopener noreferrer">
                              Open receipt ({payment.evidenceDocument.originalName ?? payment.evidenceDocument.title})
                            </a>
                          )}
                        </div>
                        {payment.status === "PENDING" && (
                          <div className="mt-3 space-y-2">
                            <div className="grid gap-2 sm:grid-cols-3">
                              <label className="block">
                                <span className="label">Verified amount (USD)</span>
                                <input
                                  className="input"
                                  type="number"
                                  min="1"
                                  value={draft.amount}
                                  onChange={(event) => setPaymentDrafts((value) => ({ ...value, [payment.id]: { ...draft, amount: event.target.value } }))}
                                  disabled={busy === `pay-${payment.id}`}
                                />
                              </label>
                              <label className="block">
                                <span className="label">Receipt reference</span>
                                <input
                                  className="input"
                                  value={draft.reference}
                                  onChange={(event) => setPaymentDrafts((value) => ({ ...value, [payment.id]: { ...draft, reference: event.target.value } }))}
                                  disabled={busy === `pay-${payment.id}`}
                                />
                              </label>
                              <label className="block">
                                <span className="label">Reason / note (required to reject)</span>
                                <input
                                  className="input"
                                  value={draft.reason}
                                  onChange={(event) => setPaymentDrafts((value) => ({ ...value, [payment.id]: { ...draft, reason: event.target.value } }))}
                                  disabled={busy === `pay-${payment.id}`}
                                />
                              </label>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button type="button" className="btn btn-gold px-3 py-1.5 text-xs" onClick={() => reviewPayment(payment, "CONFIRM")} disabled={busy === `pay-${payment.id}`}>
                                Confirm payment after reconciliation
                              </button>
                              <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => reviewPayment(payment, "REJECT")} disabled={busy === `pay-${payment.id}`}>
                                Reject evidence
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </article>

              <article className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
                <h3 className="text-sm font-semibold text-white">Notes and messages</h3>
                <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">Internal notes are never returned to the buyer. Buyer-visible messages appear in their portal.</p>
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
                  <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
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

      <details className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
        <summary className="cursor-pointer text-sm font-semibold text-white">Document requirement templates and file limits</summary>
        <p className="mt-2 text-xs leading-5 text-[#8CA3BA]">
          Templates copy their type, reason, allowed formats and size limit into each case request. Editing a template does not change existing requests.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="text-[#8CA3BA]">
              <tr>
                <th className="py-2 pr-3">Title</th>
                <th className="py-2 pr-3">Key / type</th>
                <th className="py-2 pr-3">Formats</th>
                <th className="py-2 pr-3">Max MB</th>
                <th className="py-2 pr-3">Active</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {data.requirements.map((requirement) => (
                <tr key={requirement.id}>
                  <td className="py-2 pr-3 text-white">
                    {requirement.title}
                    <p className="text-[11px] text-[#8CA3BA]">{requirement.reason}</p>
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px] text-[#9FB3C8]">{requirement.key} · {requirement.type}</td>
                  <td className="py-2 pr-3 text-[#9FB3C8]">{requirement.allowedFormats.join(", ")}</td>
                  <td className="py-2 pr-3 text-[#9FB3C8]">{requirement.maxSizeMb}</td>
                  <td className="py-2 pr-3 text-[#E7D3A8]">{requirement.isActive ? "Active" : "Inactive"}</td>
                  <td className="py-2">
                    <div className="flex gap-2">
                      <button type="button" className="text-[#9FD0F2] hover:text-white" onClick={() => toggleRequirement(requirement)} disabled={busy === `req-${requirement.id}`}>
                        {requirement.isActive ? "Deactivate" : "Activate"}
                      </button>
                      <button type="button" className="text-[#FFB4B4] hover:text-white" onClick={() => deleteRequirement(requirement)} disabled={busy === `req-del-${requirement.id}`}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form onSubmit={createRequirement} className="mt-4 grid gap-3 rounded-xl border border-white/10 bg-[#0A1622]/50 p-4 sm:grid-cols-2">
          <p className="text-sm font-medium text-white sm:col-span-2">Add a template</p>
          <label className="block">
            <span className="label">Key (lowercase, dashes)</span>
            <input className="input" required pattern="[a-z0-9-]{2,40}" value={reqKey} onChange={(event) => setReqKey(event.target.value)} disabled={busy === "req-create"} />
          </label>
          <label className="block">
            <span className="label">Document type</span>
            <select className="input" value={reqType} onChange={(event) => setReqType(event.target.value)} disabled={busy === "req-create"}>
              {Object.entries(DOCUMENT_TYPE_LABELS).filter(([value]) => value !== "AGREEMENT").map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Title</span>
            <input className="input" required maxLength={120} value={reqTitle} onChange={(event) => setReqTitle(event.target.value)} disabled={busy === "req-create"} />
          </label>
          <label className="block">
            <span className="label">Max size (MB)</span>
            <input className="input" type="number" required min="1" max="25" value={reqMax} onChange={(event) => setReqMax(event.target.value)} disabled={busy === "req-create"} />
          </label>
          <label className="block sm:col-span-2">
            <span className="label">Why it is needed</span>
            <input className="input" required maxLength={1000} value={reqReason} onChange={(event) => setReqReason(event.target.value)} disabled={busy === "req-create"} />
          </label>
          <label className="block">
            <span className="label">Allowed formats (comma separated)</span>
            <input className="input" required value={reqFormats} onChange={(event) => setReqFormats(event.target.value)} disabled={busy === "req-create"} />
          </label>
          <label className="block">
            <span className="label">Sort order</span>
            <input className="input" type="number" min="0" max="999" value={reqSort} onChange={(event) => setReqSort(event.target.value)} disabled={busy === "req-create"} />
          </label>
          <div className="sm:col-span-2">
            <button className="btn btn-gold" type="submit" disabled={busy === "req-create"}>{busy === "req-create" ? "Saving..." : "Create template"}</button>
          </div>
        </form>
      </details>
    </div>
  );
}
