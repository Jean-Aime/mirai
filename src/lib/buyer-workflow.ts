// Client-safe buyer case status metadata, progress steps and allowed transitions.
// BuyerReservation is the purchase case; legacy statuses stay valid for old rows.

export const CASE_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "DOCUMENTS_REQUESTED",
  "AWAITING_REVIEW",
  "MORE_INFO_NEEDED",
  "APPROVED_TO_PROCEED",
  "RESERVATION_IN_PROGRESS",
  "PAYMENT_EVIDENCE_SUBMITTED",
  "PAYMENT_CONFIRMED",
  "COMPLETE",
  "REJECTED",
  "CLOSED",
  "REQUESTED",
  "UNDER_REVIEW",
  "AGREEMENT_READY",
  "SIGNED",
  "APPROVED",
  "PAYMENT_IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
] as const;

export type CaseStatus = (typeof CASE_STATUSES)[number];

export const ACTIVE_CASE_STATUSES: CaseStatus[] = [
  "DRAFT",
  "SUBMITTED",
  "DOCUMENTS_REQUESTED",
  "AWAITING_REVIEW",
  "MORE_INFO_NEEDED",
  "APPROVED_TO_PROCEED",
  "RESERVATION_IN_PROGRESS",
  "PAYMENT_EVIDENCE_SUBMITTED",
  "PAYMENT_CONFIRMED",
];

export const TERMINAL_CASE_STATUSES: CaseStatus[] = [
  "COMPLETE",
  "REJECTED",
  "CLOSED",
  "COMPLETED",
  "CANCELLED",
];

export const CASE_STATUS_LABELS: Record<CaseStatus, string> = {
  DRAFT: "Profile incomplete",
  SUBMITTED: "Submitted",
  DOCUMENTS_REQUESTED: "Documents requested",
  AWAITING_REVIEW: "Awaiting review",
  MORE_INFO_NEEDED: "More information needed",
  APPROVED_TO_PROCEED: "Approved to proceed",
  RESERVATION_IN_PROGRESS: "Reservation in progress",
  PAYMENT_EVIDENCE_SUBMITTED: "Payment reported - awaiting staff confirmation",
  PAYMENT_CONFIRMED: "Payment confirmed by staff",
  COMPLETE: "Complete",
  REJECTED: "Rejected",
  CLOSED: "Closed",
  REQUESTED: "Request received",
  UNDER_REVIEW: "Under review",
  AGREEMENT_READY: "Agreement ready",
  SIGNED: "Agreement marked signed",
  APPROVED: "Approved",
  PAYMENT_IN_PROGRESS: "Payment in progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const CASE_STATUS_DESCRIPTIONS: Record<CaseStatus, string> = {
  DRAFT: "Complete your profile and save your residence interest, then submit your case.",
  SUBMITTED: "Your case is submitted. The MIRAI team will review it and may ask for more information.",
  DOCUMENTS_REQUESTED: "The team asked for documents. Upload each requested file to continue.",
  AWAITING_REVIEW: "Your submission is waiting for staff review. No action is needed unless the team asks.",
  MORE_INFO_NEEDED: "Staff need more information. Read their message and reply in your portal.",
  APPROVED_TO_PROCEED: "Staff approved your case to proceed. This is not a signed contract, confirmed reservation, payment or ownership.",
  RESERVATION_IN_PROGRESS: "Staff are handling the reservation for your selected residence.",
  PAYMENT_EVIDENCE_SUBMITTED: "You reported a payment. It is not confirmed until staff verify the receipt.",
  PAYMENT_CONFIRMED: "Staff confirmed receipt of the reported payment. Your case still needs final checks.",
  COMPLETE: "Staff finished the checks and marked this case complete.",
  REJECTED: "Staff rejected this case. Read the recorded reason or contact the team.",
  CLOSED: "This case is closed. Contact the team if you need help.",
  REQUESTED: "Your request was received.",
  UNDER_REVIEW: "The team is reviewing your legacy request.",
  AGREEMENT_READY: "A prepared agreement is available in your documents.",
  SIGNED: "The team marked the agreement as signed outside the portal.",
  APPROVED: "The team approved the legacy request.",
  PAYMENT_IN_PROGRESS: "Payments are being recorded by the team.",
  COMPLETED: "The legacy request is completed.",
  CANCELLED: "This request was cancelled.",
};

// Staff-controlled transitions. Buyers cannot use these.
export const STAFF_TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  DRAFT: ["SUBMITTED", "REJECTED", "CLOSED"],
  SUBMITTED: [
    "DOCUMENTS_REQUESTED",
    "AWAITING_REVIEW",
    "MORE_INFO_NEEDED",
    "APPROVED_TO_PROCEED",
    "REJECTED",
    "CLOSED",
  ],
  DOCUMENTS_REQUESTED: [
    "AWAITING_REVIEW",
    "MORE_INFO_NEEDED",
    "APPROVED_TO_PROCEED",
    "REJECTED",
    "CLOSED",
  ],
  AWAITING_REVIEW: [
    "DOCUMENTS_REQUESTED",
    "MORE_INFO_NEEDED",
    "APPROVED_TO_PROCEED",
    "REJECTED",
    "CLOSED",
  ],
  MORE_INFO_NEEDED: [
    "DOCUMENTS_REQUESTED",
    "AWAITING_REVIEW",
    "APPROVED_TO_PROCEED",
    "PAYMENT_CONFIRMED",
    "REJECTED",
    "CLOSED",
  ],
  APPROVED_TO_PROCEED: [
    "RESERVATION_IN_PROGRESS",
    "DOCUMENTS_REQUESTED",
    "MORE_INFO_NEEDED",
    "REJECTED",
    "CLOSED",
  ],
  RESERVATION_IN_PROGRESS: [
    "PAYMENT_CONFIRMED",
    "COMPLETE",
    "MORE_INFO_NEEDED",
    "REJECTED",
    "CLOSED",
  ],
  PAYMENT_EVIDENCE_SUBMITTED: [
    "PAYMENT_CONFIRMED",
    "DOCUMENTS_REQUESTED",
    "MORE_INFO_NEEDED",
    "REJECTED",
    "CLOSED",
  ],
  PAYMENT_CONFIRMED: ["COMPLETE", "CLOSED"],
  COMPLETE: [],
  REJECTED: ["CLOSED"],
  CLOSED: [],
  // Legacy flow transitions.
  REQUESTED: ["UNDER_REVIEW", "CANCELLED"],
  UNDER_REVIEW: ["AGREEMENT_READY", "CANCELLED"],
  AGREEMENT_READY: ["SIGNED", "CANCELLED"],
  SIGNED: ["APPROVED"],
  APPROVED: ["PAYMENT_IN_PROGRESS"],
  PAYMENT_IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};

// Edges a buyer may cause. The service still checks case ownership.
export const BUYER_TRANSITIONS: Partial<Record<CaseStatus, CaseStatus[]>> = {
  DRAFT: ["SUBMITTED"],
  MORE_INFO_NEEDED: ["SUBMITTED"],
  DOCUMENTS_REQUESTED: ["AWAITING_REVIEW"],
  APPROVED_TO_PROCEED: ["PAYMENT_EVIDENCE_SUBMITTED"],
  RESERVATION_IN_PROGRESS: ["PAYMENT_EVIDENCE_SUBMITTED"],
};

export const STAFF_REASON_REQUIRED_STATUSES: CaseStatus[] = [
  "DOCUMENTS_REQUESTED",
  "MORE_INFO_NEEDED",
  "APPROVED_TO_PROCEED",
  "REJECTED",
  "CLOSED",
];

export const BUYER_TRACKER_STEPS = [
  { key: "account", label: "Account verified" },
  { key: "profile", label: "Profile and case" },
  { key: "review", label: "Documents and review" },
  { key: "approved", label: "Approved to proceed" },
  { key: "reservation", label: "Reservation in progress" },
  { key: "payment", label: "Payment confirmed" },
  { key: "complete", label: "Complete" },
] as const;

const STEP_BY_STATUS: Record<CaseStatus, number> = {
  DRAFT: 1,
  SUBMITTED: 2,
  DOCUMENTS_REQUESTED: 2,
  AWAITING_REVIEW: 2,
  MORE_INFO_NEEDED: 2,
  APPROVED_TO_PROCEED: 3,
  RESERVATION_IN_PROGRESS: 4,
  PAYMENT_EVIDENCE_SUBMITTED: 4,
  PAYMENT_CONFIRMED: 5,
  COMPLETE: 6,
  REQUESTED: 2,
  UNDER_REVIEW: 2,
  AGREEMENT_READY: 2,
  SIGNED: 3,
  APPROVED: 3,
  PAYMENT_IN_PROGRESS: 4,
  COMPLETED: 6,
  REJECTED: -1,
  CLOSED: -1,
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
  return STEP_BY_STATUS[status as CaseStatus] ?? 1;
}

export function isTerminalCaseStatus(status: string): boolean {
  return TERMINAL_CASE_STATUSES.includes(status as CaseStatus);
}

export function isBuyerEditableCaseStatus(status: string): boolean {
  return !isTerminalCaseStatus(status);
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
  PENDING_REVIEW: "Awaiting review",
  APPROVED: "Approved",
  NEEDS_ACTION: "Needs action",
  AVAILABLE: "Available",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: "Reported - awaiting staff confirmation",
  CONFIRMED: "Confirmed by staff",
  REJECTED: "Rejected by staff",
};

export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  IDENTITY: "Identity document",
  PROOF_OF_ADDRESS: "Proof of address",
  AGREEMENT: "Agreement (shared by staff)",
  PAYMENT_RECEIPT: "Payment receipt or transfer evidence",
  OTHER: "Other supporting document",
};
