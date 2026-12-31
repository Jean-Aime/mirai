// Client-safe buyer commitment workflow metadata: the 9 dashboard stages,
// allowed transitions and labels. The flow follows the Alloy Bridge Group
// application pack, adapted to MIRAI residences and prices.

export const CASE_STATUSES = [
  // 9-stage commitment flow
  "REGISTERED",
  "PLEDGE_CREATED",
  "LEGAL_READ",
  "KYC_COMPLETED",
  "AWAITING_REVIEW",
  "CHANGES_REQUESTED",
  "APPROVED",
  "PAYMENT_SENT",
  "COMPLETE",
  "REJECTED",
  "CLOSED",
  // Legacy statuses kept so old records still render.
  "DRAFT",
  "SUBMITTED",
  "DOCUMENTS_REQUESTED",
  "MORE_INFO_NEEDED",
  "APPROVED_TO_PROCEED",
  "RESERVATION_IN_PROGRESS",
  "PAYMENT_EVIDENCE_SUBMITTED",
  "PAYMENT_CONFIRMED",
  "REQUESTED",
  "UNDER_REVIEW",
  "AGREEMENT_READY",
  "SIGNED",
  "PAYMENT_IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
] as const;

export type CaseStatus = (typeof CASE_STATUSES)[number];

/** The nine stages shown on the buyer dashboard tracker. */
export const COMMITMENT_STAGES = [
  { key: "registered", label: "Registered", detail: "Registration form submitted" },
  { key: "pledge", label: "Commitment created", detail: "Buyer ID emailed to you" },
  { key: "legal", label: "Legal documents read", detail: "Read active documents published by MIRAI" },
  { key: "kyc", label: "KYC step", detail: "Upload your ID or skip if allowed" },
  { key: "agreement", label: "Agreement signed", detail: "Review and sign your personalized agreement" },
  { key: "review", label: "Awaiting review", detail: "Staff review your KYC and signed agreement" },
  { key: "approved", label: "Approved", detail: "Staff approval locks your commitment and reserves the residence" },
  { key: "payment", label: "Payment sent", detail: "Send the wire and upload payment proof for staff review" },
  { key: "complete", label: "Complete", detail: "After payment is confirmed, final documents are ready" },
] as const;

export type CommitmentStageKey = (typeof COMMITMENT_STAGES)[number]["key"];

/** Kept as an alias for older imports. */
export const BUYER_TRACKER_STEPS = COMMITMENT_STAGES;

export const ACTIVE_CASE_STATUSES: CaseStatus[] = [
  "REGISTERED",
  "PLEDGE_CREATED",
  "LEGAL_READ",
  "KYC_COMPLETED",
  "AWAITING_REVIEW",
  "CHANGES_REQUESTED",
  "APPROVED",
  "PAYMENT_SENT",
];

export const TERMINAL_CASE_STATUSES: CaseStatus[] = [
  "COMPLETE",
  "REJECTED",
  "CLOSED",
  "COMPLETED",
  "CANCELLED",
];

export const CASE_STATUS_LABELS: Record<CaseStatus, string> = {
  REGISTERED: "Registered - email not verified",
  PLEDGE_CREATED: "Commitment created",
  LEGAL_READ: "Legal documents read",
  KYC_COMPLETED: "KYC step complete",
  AWAITING_REVIEW: "Awaiting review",
  CHANGES_REQUESTED: "Changes requested",
  APPROVED: "Approved - commitment locked",
  PAYMENT_SENT: "Payment sent - awaiting confirmation",
  COMPLETE: "Complete - paid",
  REJECTED: "Rejected",
  CLOSED: "Closed",
  // Legacy labels
  DRAFT: "Profile incomplete",
  SUBMITTED: "Submitted",
  DOCUMENTS_REQUESTED: "Documents requested",
  MORE_INFO_NEEDED: "More information needed",
  APPROVED_TO_PROCEED: "Approved to proceed",
  RESERVATION_IN_PROGRESS: "Reservation in progress",
  PAYMENT_EVIDENCE_SUBMITTED: "Payment reported - awaiting staff confirmation",
  PAYMENT_CONFIRMED: "Payment confirmed by staff",
  REQUESTED: "Request received",
  UNDER_REVIEW: "Under review",
  AGREEMENT_READY: "Agreement ready",
  SIGNED: "Agreement marked signed",
  PAYMENT_IN_PROGRESS: "Payment in progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const CASE_STATUS_DESCRIPTIONS: Record<CaseStatus, string> = {
  REGISTERED:
    "Your registration is saved. Verify your email address to activate your commitment.",
  PLEDGE_CREATED:
    "Your commitment exists and your Buyer ID was sent by email. Read the legal documents before signing your reservation agreement.",
  LEGAL_READ:
    "You confirmed that you read the legal documents. Upload a KYC identity document, or skip KYC to sign your reservation agreement.",
  KYC_COMPLETED:
    "The KYC step is complete. Review and sign your reservation agreement on screen.",
  AWAITING_REVIEW:
    "Your agreement is with MIRAI staff for review. No action is needed unless the team asks for changes.",
  CHANGES_REQUESTED:
    "MIRAI staff asked for changes. Read their message, update your KYC document or sign your agreement again, then resubmit for review.",
  APPROVED:
    "Your commitment has been approved and locked, and the residence is reserved. Generate your commitment letter for your bank, send the wire, and upload your payment proof.",
  PAYMENT_SENT:
    "Your payment proof was received. Staff will re-check the receipt and complete your commitment.",
  COMPLETE:
    "Your commitment is complete and paid. Download your final password-protected documents.",
  REJECTED: "MIRAI staff rejected this application. Read the recorded reason or contact the team.",
  CLOSED: "This application is closed. Contact the MIRAI team if you need help.",
  // Legacy descriptions
  DRAFT: "Complete your profile and residence interest, then submit your case.",
  SUBMITTED: "Your case is submitted. The MIRAI team will review it.",
  DOCUMENTS_REQUESTED: "The team asked for documents.",
  MORE_INFO_NEEDED: "Staff need more information.",
  APPROVED_TO_PROCEED: "Staff approved this legacy case to proceed.",
  RESERVATION_IN_PROGRESS: "Staff are handling the reservation.",
  PAYMENT_EVIDENCE_SUBMITTED: "You reported a payment. Staff must verify it.",
  PAYMENT_CONFIRMED: "Staff confirmed a reported payment.",
  REQUESTED: "Your request was received.",
  UNDER_REVIEW: "The team is reviewing this legacy request.",
  AGREEMENT_READY: "A prepared agreement is available.",
  SIGNED: "The team marked the agreement as signed outside the portal.",
  PAYMENT_IN_PROGRESS: "Payments are being recorded by the team.",
  COMPLETED: "The legacy request is completed.",
  CANCELLED: "This request was cancelled.",
};

// Staff-controlled transitions for the 9-stage process.
// Legacy statuses have no further staff transitions in the new portal.
export const STAFF_TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  REGISTERED: [],
  PLEDGE_CREATED: ["CLOSED"],
  LEGAL_READ: ["CLOSED"],
  KYC_COMPLETED: ["CLOSED"],
  AWAITING_REVIEW: ["APPROVED", "CHANGES_REQUESTED", "REJECTED", "CLOSED"],
  CHANGES_REQUESTED: ["REJECTED", "CLOSED"],
  APPROVED: ["CHANGES_REQUESTED", "REJECTED", "CLOSED"],
  PAYMENT_SENT: ["COMPLETE", "APPROVED", "REJECTED", "CLOSED"],
  COMPLETE: [],
  REJECTED: ["CLOSED"],
  CLOSED: [],
  DRAFT: [],
  SUBMITTED: [],
  DOCUMENTS_REQUESTED: [],
  MORE_INFO_NEEDED: [],
  APPROVED_TO_PROCEED: [],
  RESERVATION_IN_PROGRESS: [],
  PAYMENT_EVIDENCE_SUBMITTED: [],
  PAYMENT_CONFIRMED: [],
  REQUESTED: [],
  UNDER_REVIEW: [],
  AGREEMENT_READY: [],
  SIGNED: [],
  PAYMENT_IN_PROGRESS: [],
  COMPLETED: [],
  CANCELLED: [],
};

// Edges a buyer may cause. The service still checks ownership and the stage data.
export const BUYER_TRANSITIONS: Partial<Record<CaseStatus, CaseStatus[]>> = {
  PLEDGE_CREATED: ["LEGAL_READ"],
  LEGAL_READ: ["KYC_COMPLETED"],
  KYC_COMPLETED: ["AWAITING_REVIEW"],
  CHANGES_REQUESTED: ["AWAITING_REVIEW"],
  APPROVED: ["PAYMENT_SENT"],
};

export const STAFF_REASON_REQUIRED_STATUSES: CaseStatus[] = [
  "CHANGES_REQUESTED",
  "REJECTED",
  "CLOSED",
];

// Index of the stage the buyer is working on or waiting for.
// done = index < stepIndex, active = index === stepIndex, 9 = all stages done.
const STEP_BY_STATUS: Record<CaseStatus, number> = {
  REGISTERED: 1,
  PLEDGE_CREATED: 2,
  LEGAL_READ: 3,
  KYC_COMPLETED: 4,
  AWAITING_REVIEW: 5,
  CHANGES_REQUESTED: 5,
  APPROVED: 7,
  PAYMENT_SENT: 8,
  COMPLETE: 9,
  REJECTED: -1,
  CLOSED: -1,
  // Legacy mappings
  DRAFT: 1,
  SUBMITTED: 5,
  DOCUMENTS_REQUESTED: 3,
  MORE_INFO_NEEDED: 5,
  APPROVED_TO_PROCEED: 6,
  RESERVATION_IN_PROGRESS: 6,
  PAYMENT_EVIDENCE_SUBMITTED: 7,
  PAYMENT_CONFIRMED: 7,
  REQUESTED: 5,
  UNDER_REVIEW: 5,
  AGREEMENT_READY: 4,
  SIGNED: 4,
  PAYMENT_IN_PROGRESS: 7,
  COMPLETED: 9,
  CANCELLED: -1,
};

export function caseStatusLabel(status: string): string {
  return CASE_STATUS_LABELS[status as CaseStatus] ?? status.replaceAll("_", " ").toLowerCase();
}

export function caseStatusDescription(status: string): string {
  return (
    CASE_STATUS_DESCRIPTIONS[status as CaseStatus] ??
    "The MIRAI team will share the next step here."
  );
}

export function buyerTrackerStepIndex(status: string): number {
  return STEP_BY_STATUS[status as CaseStatus] ?? 0;
}

export function isTerminalCaseStatus(status: string): boolean {
  return TERMINAL_CASE_STATUSES.includes(status as CaseStatus);
}

export function isLegacyCaseStatus(status: string): boolean {
  return !ACTIVE_CASE_STATUSES.includes(status as CaseStatus) && !["COMPLETE", "REJECTED", "CLOSED"].includes(status);
}

export function isBuyerEditableCaseStatus(status: string): boolean {
  return ACTIVE_CASE_STATUSES.includes(status as CaseStatus);
}

export function isCaseStatus(value: string): value is CaseStatus {
  return (CASE_STATUSES as readonly string[]).includes(value);
}

export function allowedStaffTransitions(status: string): CaseStatus[] {
  return STAFF_TRANSITIONS[status as CaseStatus] ?? [];
}

export function allowedBuyerTransitions(status: string): CaseStatus[] {
  return BUYER_TRANSITIONS[status as CaseStatus] ?? [];
}

export const DOCUMENT_REQUEST_STATUS_LABELS: Record<string, string> = {
  REQUESTED: "Requested - awaiting upload",
  SUBMITTED: "Submitted - awaiting review",
  APPROVED: "Approved",
  NEEDS_ACTION: "Needs action",
  CANCELLED: "Cancelled",
};

export const BUYER_DOCUMENT_STATUS_LABELS: Record<string, string> = {
  PENDING_REVIEW: "Submitted — awaiting review",
  APPROVED: "Approved",
  NEEDS_ACTION: "Changes requested",
  REJECTED: "Rejected",
  AVAILABLE: "Available",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: "Submitted — awaiting staff review",
  SUBMITTED: "Submitted — awaiting staff review",
  UNDER_REVIEW: "Under review by MIRAI staff",
  CHANGES_REQUESTED: "Changes requested — upload a new proof",
  CONFIRMED: "Confirmed by staff",
  REJECTED: "Rejected",
};

export const KYC_STATUS_LABELS: Record<string, string> = {
  NOT_SUBMITTED: "Not submitted",
  SUBMITTED: "Submitted — awaiting review",
  UNDER_REVIEW: "Under review",
  APPROVED: "Approved",
  CHANGES_REQUESTED: "Changes requested",
  REJECTED: "Rejected",
  NOT_REQUIRED: "Not required — KYC skipped",
};

export const AGREEMENT_STATUS_LABELS: Record<string, string> = {
  NOT_GENERATED: "Not generated",
  GENERATED: "Preview generated — awaiting signature",
  PENDING_BUYER_SIGNATURE: "Pending buyer signature",
  SIGNED: "Signed by buyer",
  SUPERSEDED: "Superseded — sign the updated agreement",
  CANCELLED: "Cancelled",
};

export const LEGAL_DOCUMENT_CATEGORY_LABELS: Record<string, string> = {
  LEGAL: "Legal",
  POLICY: "Policy",
  TERMS: "Terms",
  PRIVACY: "Privacy",
  OTHER: "Other",
};

export const LEGAL_REACK_POLICY_LABELS: Record<string, string> = {
  ON_UPDATE: "Require buyers to re-confirm new legal document versions",
  NONE: "Keep the original acknowledgement when documents are updated",
};

export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  IDENTITY: "Identity document",
  PROOF_OF_ADDRESS: "Proof of address",
  AGREEMENT: "Agreement (shared by staff)",
  PAYMENT_RECEIPT: "Payment receipt or transfer evidence",
  OTHER: "Other supporting document",
  KYC: "KYC identity document",
  SIGNED_AGREEMENT: "Signed reservation agreement",
  APPROVED_AGREEMENT: "Approved agreement",
  PAYMENT_PROOF: "Payment proof / wire receipt",
  COMMITMENT_LETTER: "Commitment confirmation letter",
};

export const KYC_DOCUMENT_TYPES = [
  "Passport",
  "National ID",
  "Driving licence",
  "Other",
] as const;

export type KycDocumentType = (typeof KYC_DOCUMENT_TYPES)[number];

export const REFERRAL_SOURCES = [
  { value: "YOUTUBE", label: "YouTube" },
  { value: "FRIEND_FAMILY", label: "Friend or family member" },
  { value: "TELEGRAM", label: "Telegram group" },
  { value: "WHATSAPP", label: "WhatsApp community" },
  { value: "LINKEDIN", label: "LinkedIn" },
  { value: "OTHER", label: "Other" },
] as const;

export type ReferralSource = (typeof REFERRAL_SOURCES)[number]["value"];
