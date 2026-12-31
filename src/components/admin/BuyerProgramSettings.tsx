"use client";

import { useRef, useState, type FormEvent } from "react";

export interface ProgramSettingsForm {
  companyName: string;
  companyRegistration: string;
  companyAddress: string;
  companyContact: string;
  companySignatoryName: string;
  companySignatoryTitle: string;
  companySealText: string;
  instrumentDescription: string;
  purposeOfFunds: string;
  bankBeneficiaryName: string;
  bankName: string;
  bankAccountNumber: string;
  bankSwiftCode: string;
  bankRoutingNumber: string;
  bankReferenceMemo: string;
  agreementTemplate: string;
  kycRequiredBeforeApproval: boolean;
  legalReviewComplete: boolean;
  legalReackPolicy?: string;
  updatedAt?: string | null;
}

export interface ProgramReadinessView {
  draft: boolean;
  readyForAgreement: boolean;
  agreementMissing: string[];
  readyForLetter: boolean;
  letterMissing: string[];
}

export interface AdminLegalDocument {
  id: string;
  documentKey: string | null;
  category: string;
  version: number;
  title: string;
  description: string | null;
  originalName: string;
  mimeType: string | null;
  sizeBytes: number | null;
  sortOrder: number;
  isActive: boolean;
  effectiveAt: string | null;
  publishedAt: string | null;
  supersededAt: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: { acknowledgements: number };
}

export interface AdminAgreementTemplate {
  id: string;
  version: number;
  title: string;
  body: string;
  status: string;
  notes: string | null;
  createdAt: string;
  publishedAt: string | null;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  return new Date(value).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

function formatBytes(bytes: number | null | undefined) {
  if (!bytes) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const TOKENS = [
  "{{COMPANY_NAME}}",
  "{{COMPANY_REGISTRATION}}",
  "{{COMPANY_ADDRESS}}",
  "{{COMPANY_CONTACT}}",
  "{{COMPANY_SIGNATORY_NAME}}",
  "{{COMPANY_SIGNATORY_TITLE}}",
  "{{COMPANY_SEAL_TEXT}}",
  "{{BUYER_NAME}}",
  "{{BUYER_EMAIL}}",
  "{{BUYER_PHONE}}",
  "{{BUYER_COUNTRY}}",
  "{{BUYER_ID_DETAILS}}",
  "{{RESIDENCE_ID}}",
  "{{RESIDENCE_DESCRIPTION}}",
  "{{RESIDENCE_VIEW}}",
  "{{COMMITTED_AMOUNT}}",
  "{{AGREEMENT_DATE}}",
  "{{INSTRUMENT_DESCRIPTION}}",
  "{{PURPOSE_OF_FUNDS}}",
];

const TEXT_FIELDS: { key: keyof ProgramSettingsForm; label: string; placeholder?: string }[] = [
  { key: "companyName", label: "Company name" },
  { key: "companyRegistration", label: "Company registration number" },
  { key: "companyAddress", label: "Registered office address" },
  { key: "companyContact", label: "Company contact (email / phone)" },
  { key: "companySignatoryName", label: "Company signatory name" },
  { key: "companySignatoryTitle", label: "Company signatory title" },
  { key: "companySealText", label: "Company seal text (optional)" },
];

const BANK_FIELDS: { key: keyof ProgramSettingsForm; label: string }[] = [
  { key: "bankBeneficiaryName", label: "Beneficiary name" },
  { key: "bankName", label: "Bank name" },
  { key: "bankAccountNumber", label: "Account number / IBAN" },
  { key: "bankSwiftCode", label: "SWIFT / BIC code" },
  { key: "bankRoutingNumber", label: "ABA routing number (optional)" },
  { key: "bankReferenceMemo", label: "Payment reference / memo (optional — default: Commitment <reference>)" },
];

const DOC_CATEGORIES = ["LEGAL", "POLICY", "TERMS", "PRIVACY", "OTHER"];
const SAMPLE_PREVIEW: Record<string, string> = {
  COMPANY_NAME: "MIRAI Golf View Apartment",
  COMPANY_REGISTRATION: "RW-REG-000000",
  COMPANY_ADDRESS: "Kigali, Rwanda",
  COMPANY_CONTACT: "sales@mirai.test",
  COMPANY_SIGNATORY_NAME: "Authorised Signatory",
  COMPANY_SIGNATORY_TITLE: "Director",
  COMPANY_SEAL_TEXT: "Company seal",
  BUYER_NAME: "Sample Buyer Name",
  BUYER_FIRST_NAME: "Sample",
  BUYER_EMAIL: "buyer@example.test",
  BUYER_PHONE: "+250 700 000 000",
  BUYER_COUNTRY: "Rwanda",
  BUYER_ID_DETAILS: "Passport P0000000",
  RESIDENCE_ID: "A3",
  RESIDENCE_DESCRIPTION: "2 bedrooms, 2 bathrooms, 100 sqm, Floor 3",
  RESIDENCE_VIEW: "Golf course view",
  COMMITTED_AMOUNT: "290,000.00",
  AGREEMENT_DATE: "31 December 2026",
  INSTRUMENT_DESCRIPTION: "Reservation of the selected residence",
  PURPOSE_OF_FUNDS: "Payment of the committed amount",
};

export function BuyerProgramSettings({
  initialSettings,
  initialReadiness,
  initialDocuments,
  initialTemplates,
}: {
  initialSettings: ProgramSettingsForm;
  initialReadiness: ProgramReadinessView;
  initialDocuments: AdminLegalDocument[];
  initialTemplates: AdminAgreementTemplate[];
}) {
  const [form, setForm] = useState<ProgramSettingsForm>(initialSettings);
  const [readiness, setReadiness] = useState<ProgramReadinessView>(initialReadiness);
  const [documents, setDocuments] = useState<AdminLegalDocument[]>(initialDocuments);
  const [templates, setTemplates] = useState<AdminAgreementTemplate[]>(initialTemplates);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [templateNotes, setTemplateNotes] = useState("");
  const [showPreview, setShowPreview] = useState(false);

  const [docTitle, setDocTitle] = useState("");
  const [docDescription, setDocDescription] = useState("");
  const [docCategory, setDocCategory] = useState("LEGAL");
  const [docEffectiveAt, setDocEffectiveAt] = useState("");
  const [docSort, setDocSort] = useState("0");
  const [docActive, setDocActive] = useState(true);
  const [docReplaceId, setDocReplaceId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const activeDocumentCount = documents.filter((document) => document.isActive).length;
  const replaceTarget = documents.find((document) => document.id === docReplaceId) ?? null;

  function setText(key: keyof ProgramSettingsForm, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function refreshDocuments() {
    const response = await fetch("/api/admin/buyer-legal-documents", { cache: "no-store" });
    const data = (await response.json().catch(() => ({}))) as { documents?: AdminLegalDocument[]; error?: string };
    if (!response.ok) throw new Error(data.error ?? "Could not load legal documents.");
    setDocuments(data.documents ?? []);
  }

  async function refreshTemplates() {
    const response = await fetch("/api/admin/buyer-agreement-templates", { cache: "no-store" });
    const data = (await response.json().catch(() => ({}))) as {
      templates?: AdminAgreementTemplate[];
      error?: string;
    };
    if (!response.ok) throw new Error(data.error ?? "Could not load agreement template versions.");
    setTemplates(data.templates ?? []);
  }

  async function saveTemplateDraft() {
    setBusy("template-draft");
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/buyer-agreement-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Reservation Agreement",
          body: form.agreementTemplate,
          notes: templateNotes.trim() || undefined,
        }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!response.ok) {
        setError(data.error ?? "The draft template could not be saved.");
        return;
      }
      setMessage(data.message ?? "Draft template saved.");
      setTemplateNotes("");
      await refreshTemplates();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The draft template could not be saved.");
    } finally {
      setBusy(null);
    }
  }

  async function publishTemplate(template: AdminAgreementTemplate) {
    if (
      !window.confirm(
        `Publish agreement template version ${template.version}? New signatures will use this version. Earlier signed agreements and snapshots stay unchanged.`
      )
    ) {
      return;
    }
    setBusy(`template-publish-${template.id}`);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/admin/buyer-agreement-templates/${encodeURIComponent(template.id)}/publish`,
        { method: "POST", cache: "no-store" }
      );
      const data = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!response.ok) {
        setError(data.error ?? "The template could not be published.");
        return;
      }
      setMessage(data.message ?? "Agreement template published.");
      await refreshTemplates();
    } catch {
      setError("The template could not be published.");
    } finally {
      setBusy(null);
    }
  }

  function startNewVersion(document: AdminLegalDocument) {
    setDocReplaceId(document.id);
    setDocTitle(document.title);
    setDocDescription(document.description ?? "");
    setDocCategory(document.category);
    setDocSort(String(document.sortOrder));
    setDocActive(true);
    setDocEffectiveAt(document.effectiveAt ? document.effectiveAt.slice(0, 10) : "");
    setMessage(`Uploading a replacement creates version ${document.version + 1} and keeps the earlier version on record.`);
    fileRef.current?.focus();
  }

  const previewText = form.agreementTemplate.replace(/\{\{([A-Z_]+)\}\}/g, (match, token: string) => SAMPLE_PREVIEW[token] ?? match);

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("save");
    setError(null);
    setMessage(null);
    try {
      if (
        form.legalReviewComplete &&
        !window.confirm(
          "Record that legal review is complete? This removes the DRAFT marking from agreement PDFs, commitment letters and final documents. Only do this after a qualified lawyer has reviewed the agreement text, legal documents and letter content."
        )
      ) {
        return;
      }
      const payload = {
        companyName: form.companyName,
        companyRegistration: form.companyRegistration,
        companyAddress: form.companyAddress,
        companyContact: form.companyContact,
        companySignatoryName: form.companySignatoryName,
        companySignatoryTitle: form.companySignatoryTitle,
        companySealText: form.companySealText,
        instrumentDescription: form.instrumentDescription,
        purposeOfFunds: form.purposeOfFunds,
        bankBeneficiaryName: form.bankBeneficiaryName,
        bankName: form.bankName,
        bankAccountNumber: form.bankAccountNumber,
        bankSwiftCode: form.bankSwiftCode,
        bankRoutingNumber: form.bankRoutingNumber,
        bankReferenceMemo: form.bankReferenceMemo,
        agreementTemplate: form.agreementTemplate,
        kycRequiredBeforeApproval: form.kycRequiredBeforeApproval,
        legalReviewComplete: form.legalReviewComplete,
        legalReackPolicy: form.legalReackPolicy === "NONE" ? "NONE" : "ON_UPDATE",
      };
      const response = await fetch("/api/admin/buyer-program", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        settings?: ProgramSettingsForm;
        readiness?: ProgramReadinessView;
      };
      if (!response.ok) {
        setError(data.error ?? "Settings could not be saved.");
        return;
      }
      if (data.settings) setForm(data.settings);
      if (data.readiness) setReadiness(data.readiness);
      setMessage(data.message ?? "Program settings saved.");
    } catch {
      setError("Settings could not be saved. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError("Select a PDF file for the legal document.");
      return;
    }
    setBusy("upload");
    try {
      const formData = new FormData();
      formData.append("title", docTitle);
      formData.append("description", docDescription);
      formData.append("category", docCategory);
      if (docEffectiveAt) formData.append("effectiveAt", docEffectiveAt);
      if (docReplaceId) formData.append("replaceDocumentId", docReplaceId);
      formData.append("sortOrder", docSort);
      formData.append("isActive", docActive ? "true" : "false");
      formData.append("file", file);
      const response = await fetch("/api/admin/buyer-legal-documents", {
        method: "POST",
        body: formData,
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!response.ok) {
        setError(data.error ?? "The legal document could not be uploaded.");
        return;
      }
      setMessage(data.message ?? "Legal document uploaded.");
      setDocTitle("");
      setDocDescription("");
      setDocCategory("LEGAL");
      setDocEffectiveAt("");
      setDocSort("0");
      setDocActive(true);
      setDocReplaceId(null);
      if (fileRef.current) fileRef.current.value = "";
      await refreshDocuments();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The legal document could not be uploaded.");
    } finally {
      setBusy(null);
    }
  }

  async function toggleDocument(document: AdminLegalDocument) {
    setBusy(`toggle-${document.id}`);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/buyer-legal-documents/${encodeURIComponent(document.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !document.isActive }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "The legal document could not be updated.");
        return;
      }
      await refreshDocuments();
    } catch {
      setError("The legal document could not be updated.");
    } finally {
      setBusy(null);
    }
  }

  async function deleteDocument(document: AdminLegalDocument) {
    if (!window.confirm(`Delete "${document.title}"? Buyers will no longer see or download this document.`)) return;
    setBusy(`delete-${document.id}`);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/buyer-legal-documents/${encodeURIComponent(document.id)}`, {
        method: "DELETE",
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "The legal document could not be deleted.");
        return;
      }
      await refreshDocuments();
      setMessage("Legal document deleted.");
    } catch {
      setError("The legal document could not be deleted.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-xl border border-[#C82829]/40 bg-[#C82829]/10 p-3 text-sm text-[#FFB4B4]">{error}</p>}
      {message && <p role="status" className="rounded-xl border border-[#136F48]/40 bg-[#136F48]/10 p-3 text-sm text-[#B6E3C9]">{message}</p>}

      <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
        <p className="eyebrow">DOCUMENT RESPONSIBILITIES</p>
        <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">
          What staff publish and what each buyer provides
        </h2>
        <ol className="mt-3 grid gap-3 text-sm leading-6 text-[#B9C9D8] md:grid-cols-2">
          <li className="rounded-xl border border-white/10 bg-[#0A1622]/50 p-3">
            <strong className="text-white">Step 3 · Shared legal documents:</strong> staff upload and publish the
            official PDFs once below. Every buyer sees the active documents.
          </li>
          <li className="rounded-xl border border-white/10 bg-[#0A1622]/50 p-3">
            <strong className="text-white">Steps 4–5 · Buyer identity and agreement:</strong> each buyer uploads their
            own ID (or skips KYC if allowed). The reservation agreement is generated from the template below and signed
            by that buyer.
          </li>
          <li className="rounded-xl border border-white/10 bg-[#0A1622]/50 p-3">
            <strong className="text-white">Steps 6–7 · Staff review and approval:</strong> review the buyer&apos;s
            documents and signed agreement, then approve or request changes. Buyers cannot approve themselves.
          </li>
          <li className="rounded-xl border border-white/10 bg-[#0A1622]/50 p-3">
            <strong className="text-white">Steps 8–9 · Payment and final documents:</strong> bank details below create
            each buyer&apos;s payment letter. The buyer uploads their own payment proof; staff confirm payment before the
            system issues final documents.
          </li>
        </ol>
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        <div className={`rounded-2xl border p-4 ${readiness.draft ? "border-[#C9A45C]/40 bg-[#C9A45C]/5" : "border-[#136F48]/40 bg-[#136F48]/10"}`}>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Document status</p>
          <p className="mt-1 text-sm font-semibold text-white">
            {readiness.draft ? "DRAFT — legal review not recorded" : "Legal review recorded as complete"}
          </p>
          <p className="mt-1 text-xs leading-5 text-[#9FB3C8]">
            {readiness.draft
              ? "Agreement PDFs, commitment letters and final documents show a DRAFT banner and watermark."
              : "DRAFT markings are removed. Confirm every field and document is truly verified before leaving this on."}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Agreement readiness</p>
          <p className="mt-1 text-sm font-semibold text-white">
            {readiness.readyForAgreement ? "Ready for e-signing" : "Not ready — buyers cannot sign"}
          </p>
          {readiness.agreementMissing.length > 0 && (
            <p className="mt-1 text-xs leading-5 text-[#FFB4B4]">Missing: {readiness.agreementMissing.join(", ")}</p>
          )}
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Commitment letter readiness</p>
          <p className="mt-1 text-sm font-semibold text-white">
            {readiness.readyForLetter ? "Ready for bank letters" : "Not ready — letters are blocked"}
          </p>
          {readiness.letterMissing.length > 0 && (
            <p className="mt-1 text-xs leading-5 text-[#FFB4B4]">Missing: {readiness.letterMissing.join(", ")}</p>
          )}
        </div>
      </section>

      <form onSubmit={saveSettings} className="space-y-5">
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <p className="eyebrow">COMPANY &amp; SIGNATORY</p>
          <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Issuer details</h2>
          <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
            These values fill the agreement and the commitment letter. Enter verified data only.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {TEXT_FIELDS.map((field) => (
              <label key={field.key} className="block">
                <span className="label">{field.label}</span>
                <input
                  className="input"
                  maxLength={240}
                  value={String(form[field.key] ?? "")}
                  onChange={(event) => setText(field.key, event.target.value)}
                  disabled={busy !== null}
                />
              </label>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <p className="eyebrow">BANK REMITTANCE ACCOUNT</p>
          <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Designated remittance account</h2>
          <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
            Printed in each buyer&apos;s commitment letter under §3. The commitment letter cannot be generated until
            beneficiary, bank, account number and SWIFT/BIC are filled. Buyers never see these fields in the portal
            before generating their own letter.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {BANK_FIELDS.map((field) => (
              <label key={field.key} className="block">
                <span className="label">{field.label}</span>
                <input
                  className="input"
                  maxLength={160}
                  value={String(form[field.key] ?? "")}
                  onChange={(event) => setText(field.key, event.target.value)}
                  disabled={busy !== null}
                />
              </label>
            ))}
            <label className="block">
              <span className="label">Instrument description</span>
              <input className="input" maxLength={300} value={form.instrumentDescription} onChange={(event) => setText("instrumentDescription", event.target.value)} disabled={busy !== null} />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Purpose of funds</span>
              <input className="input" maxLength={400} value={form.purposeOfFunds} onChange={(event) => setText("purposeOfFunds", event.target.value)} disabled={busy !== null} />
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <p className="eyebrow">RESERVATION AGREEMENT TEMPLATE</p>
          <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Agreement text</h2>
          <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
            Shown to buyers in the agreement viewer and saved as a snapshot when they sign. Replace the example text
            with lawyer-reviewed wording. Available tokens are replaced when the agreement is rendered or signed:
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {TOKENS.map((token) => (
              <code key={token} className="rounded border border-white/10 bg-[#0A1622]/60 px-1.5 py-0.5 font-mono text-[10px] text-[#C6D3E0]">
                {token}
              </code>
            ))}
          </div>
          <label className="mt-3 block">
            <span className="label">Agreement template (maximum 80,000 characters)</span>
            <textarea
              className="input min-h-[420px] font-mono text-[12px] leading-5"
              maxLength={80_000}
              value={form.agreementTemplate}
              onChange={(event) => setText("agreementTemplate", event.target.value)}
              disabled={busy !== null}
            />
          </label>
          <p className="mt-1 text-[11px] text-[#8CA3BA]">{form.agreementTemplate.length.toLocaleString()} characters</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPreview((value) => !value)} disabled={busy !== null}>
              {showPreview ? "Hide preview" : "Preview with sample data"}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void saveTemplateDraft()} disabled={busy !== null || form.agreementTemplate.trim().length < 100}>
              {busy === "template-draft" ? "Saving draft..." : "Save as new draft version"}
            </button>
            <input
              className="input max-w-xs text-xs"
              placeholder="Version note (optional)"
              maxLength={500}
              value={templateNotes}
              onChange={(event) => setTemplateNotes(event.target.value)}
              disabled={busy !== null}
            />
          </div>
          {showPreview && (
            <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-white p-4 font-mono text-[12px] leading-5 text-[#0A1622]">
              {previewText}
            </pre>
          )}
          <div className="mt-4 rounded-xl border border-white/10 bg-[#0A1622]/50 p-3">
            <p className="text-sm font-medium text-white">Template versions</p>
            <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
              A published template version is used for every new buyer agreement preview and signature. Publishing a
              new version never changes an agreement that was already signed. The text above becomes the saved draft
              when program settings are saved; use &quot;Save as new draft version&quot; then publish it when approved.
            </p>
            {templates.length === 0 ? (
              <p className="mt-2 text-xs text-[#E7D3A8]">
                No versioned template is published yet. New signatures currently use the saved agreement text above.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {templates.map((template) => (
                  <li key={template.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 p-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white">
                        Version {template.version}{" "}
                        <span className={`ml-1 rounded-full border px-2 py-0.5 text-[10px] ${template.status === "PUBLISHED" ? "border-[#136F48]/40 text-[#B6E3C9]" : template.status === "SUPERSEDED" ? "border-white/15 text-[#8CA3BA]" : "border-[#C9A45C]/40 text-[#E7D3A8]"}`}>
                          {template.status}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#8CA3BA]">
                        Created {formatDate(template.createdAt)}
                        {template.publishedAt ? ` · published ${formatDate(template.publishedAt)}` : ""}
                        {template.notes ? ` · ${template.notes}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm((current) => ({ ...current, agreementTemplate: template.body }))} disabled={busy !== null}>
                        Load text
                      </button>
                      {template.status === "DRAFT" && (
                        <button type="button" className="btn btn-gold btn-sm" onClick={() => void publishTemplate(template)} disabled={busy !== null}>
                          {busy === `template-publish-${template.id}` ? "Publishing..." : "Publish approved version"}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <p className="eyebrow">CONTROLS</p>
          <div className="mt-2 space-y-3">
            <label className="flex items-start gap-3 text-sm leading-6 text-white">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[#C9A45C]"
                checked={form.kycRequiredBeforeApproval}
                onChange={(event) => setForm((current) => ({ ...current, kycRequiredBeforeApproval: event.target.checked }))}
                disabled={busy !== null}
              />
              <span>
                Require an APPROVED KYC identity document before staff can approve a commitment.
                <span className="mt-0.5 block text-xs text-[#8CA3BA]">
                  Buyers can always skip KYC to sign the agreement. When this is on, approval is blocked until a KYC
                  document is approved.
                </span>
              </span>
            </label>
            <label className="block max-w-xl">
              <span className="label">Legal document re-acknowledgement policy</span>
              <select
                className="input"
                value={form.legalReackPolicy ?? "ON_UPDATE"}
                onChange={(event) => setForm((current) => ({ ...current, legalReackPolicy: event.target.value }))}
                disabled={busy !== null}
              >
                <option value="ON_UPDATE">Require buyers to re-confirm new legal document versions before signing or approval</option>
                <option value="NONE">Keep the original confirmation when documents are updated</option>
              </select>
              <span className="mt-1 block text-xs leading-5 text-[#8CA3BA]">
                Earlier acknowledgements are always kept on record. Changing this setting affects buyers only from the
                next legal document version or from their next required action; it does not erase existing records.
              </span>
            </label>
            <label className="flex items-start gap-3 text-sm leading-6 text-white">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[#C9A45C]"
                checked={form.legalReviewComplete}
                onChange={(event) => setForm((current) => ({ ...current, legalReviewComplete: event.target.checked }))}
                disabled={busy !== null}
              />
              <span>
                Legal review complete — remove DRAFT markings from new PDFs.
                <span className="mt-0.5 block text-xs text-[#8CA3BA]">
                  Leave unchecked until a qualified lawyer has reviewed the agreement template, the legal documents and
                  the commitment-letter content, and the company and bank details are verified. Existing signed
                  snapshots keep the marking they were issued with.
                </span>
              </span>
            </label>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="submit" className="btn btn-gold" disabled={busy !== null}>
              {busy === "save" ? "Saving..." : "Save program settings"}
            </button>
            <span className="text-xs text-[#8CA3BA]">Last saved: {formatDate(form.updatedAt)}</span>
          </div>
        </section>
      </form>

      <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
        <p className="eyebrow">STEP 3 · SHARED LEGAL DOCUMENTS</p>
        <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Published legal documents</h2>
        <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
          Upload each official PDF once; all buyers see the active set at Step 3. To update a document, click
          &quot;New version&quot; on that document and upload the replacement; the earlier version is kept on record and
          buyers&apos; acknowledgements stay linked to the exact version they read. Only published documents whose
          effective date has been reached are shown to buyers. PDF files may be up to 25 MB.
        </p>

        <div className="mt-4 space-y-2">
          {activeDocumentCount === 0 && (
            <p className="rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
              No active legal documents are published. Buyers cannot complete Step 3 until at least one document is
              published.
            </p>
          )}
          {documents.map((document) => (
            <div key={document.id} className="rounded-xl border border-white/10 p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">
                    {document.title}{" "}
                    <span className={`ml-1 rounded-full border px-2 py-0.5 text-[10px] ${document.isActive ? "border-[#136F48]/40 text-[#B6E3C9]" : "border-white/15 text-[#8CA3BA]"}`}>
                      {document.isActive ? "Published" : document.supersededAt ? "Superseded" : "Unpublished"}
                    </span>
                    <span className="ml-1 rounded-full border border-white/15 px-2 py-0.5 text-[10px] text-[#C6D3E0]">
                      {document.category} · v{document.version}
                    </span>
                  </p>
                  {document.description && <p className="mt-1 text-xs leading-5 text-[#9FB3C8]">{document.description}</p>}
                  <p className="mt-1 break-all text-[11px] text-[#8CA3BA]">
                    {document.originalName} · PDF · {formatBytes(document.sizeBytes)} · order {document.sortOrder} · uploaded {formatDate(document.createdAt)}
                    {document.effectiveAt ? ` · effective ${formatDate(document.effectiveAt)}` : ""}
                    {document.publishedAt ? ` · published ${formatDate(document.publishedAt)}` : ""}
                    {` · acknowledgements ${document._count?.acknowledgements ?? 0}`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a className="btn btn-ghost btn-sm" href={`/api/admin/buyer-legal-documents/${encodeURIComponent(document.id)}/download`} target="_blank" rel="noopener noreferrer">
                    Open PDF
                  </a>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => startNewVersion(document)} disabled={busy !== null}>
                    New version
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void toggleDocument(document)} disabled={busy !== null}>
                    {document.isActive ? "Unpublish" : "Publish to buyers"}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm text-[#FFB4B4]" onClick={() => void deleteDocument(document)} disabled={busy !== null || (document._count?.acknowledgements ?? 0) > 0}>
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={uploadDocument} className="mt-5 space-y-3 rounded-xl border border-white/10 bg-[#0A1622]/50 p-4">
          <p className="text-sm font-medium text-white">
            {replaceTarget
              ? `Upload a new version of "${replaceTarget.title}" (creates version ${replaceTarget.version + 1})`
              : "Upload a legal document (PDF)"}
          </p>
          {replaceTarget && (
            <p className="rounded-lg border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-2 text-xs leading-5 text-[#E7D3A8]">
              The new version will be linked to the same document and the previous version stays on record. Publishing
              the new version unpublishes the earlier one; existing acknowledgements keep the version they read.{" "}
              <button type="button" className="underline" onClick={() => setDocReplaceId(null)}>
                Cancel replacement
              </button>
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="label">Title</span>
              <input className="input" required minLength={2} maxLength={120} value={docTitle} onChange={(event) => setDocTitle(event.target.value)} disabled={busy !== null} placeholder="For example: Legal documents pack" />
            </label>
            <label className="block">
              <span className="label">Category</span>
              <select className="input" value={docCategory} onChange={(event) => setDocCategory(event.target.value)} disabled={busy !== null}>
                {DOC_CATEGORIES.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label">Sort order</span>
              <input className="input" type="number" min="0" max="999" value={docSort} onChange={(event) => setDocSort(event.target.value)} disabled={busy !== null} />
            </label>
            <label className="block">
              <span className="label">Effective date (optional)</span>
              <input className="input" type="date" value={docEffectiveAt} onChange={(event) => setDocEffectiveAt(event.target.value)} disabled={busy !== null} />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Short description (optional)</span>
              <input className="input" maxLength={500} value={docDescription} onChange={(event) => setDocDescription(event.target.value)} disabled={busy !== null} />
            </label>
            <label className="block">
              <span className="label">PDF file (maximum 25 MB)</span>
              <input ref={fileRef} className="input" type="file" accept=".pdf,application/pdf" required disabled={busy !== null} />
            </label>
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-[#C6D3E0]">
              <input type="checkbox" checked={docActive} onChange={(event) => setDocActive(event.target.checked)} disabled={busy !== null} />
              Publish immediately (visible to buyers)
            </label>
          </div>
          <button type="submit" className="btn btn-gold" disabled={busy !== null}>
            {busy === "upload" ? "Uploading..." : replaceTarget ? "Upload new version" : "Upload legal document"}
          </button>
        </form>
      </section>
    </div>
  );
}
