import type { BuyerPortalSettings, Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { ApiError } from "./errors";
import { assertPermission } from "./rbac";
import { logAudit } from "./audit";
import { programSettingsSchema } from "./buyer-validators";
import type { Actor } from "./types";

export const DEFAULT_COMPANY_NAME = "MIRAI Golf View Apartment";
export const DEFAULT_INSTRUMENT =
  "Reservation and purchase of the selected MIRAI residence under the Reservation Agreement";
export const DEFAULT_PURPOSE_OF_FUNDS =
  "Payment of the committed amount for the residence selected in the Reservation Agreement.";

/**
 * Default agreement template shown and signed in the portal until MIRAI staff
 * replace it with lawyer-reviewed text. It is clearly marked as a DRAFT.
 */
export const DEFAULT_AGREEMENT_TEMPLATE = `DRAFT EXAMPLE — FOR LEGAL REVIEW
This text is an example template adapted from the Alloy Bridge Group application pack. It is not an official MIRAI document and creates no rights or obligations until MIRAI staff publish lawyer-reviewed text and complete the company details. Nothing here promises returns, dividends, rental income or a buy-back.

RESERVATION AGREEMENT

This Reservation Agreement (the "Agreement") is made on {{AGREEMENT_DATE}} between the parties below.

1. Parties and residence
Company: {{COMPANY_NAME}} (registration number: {{COMPANY_REGISTRATION}}). Registered office / contact: {{COMPANY_ADDRESS}} {{COMPANY_CONTACT}}.
Buyer ("Buyer"): full legal name {{BUYER_NAME}}; nationality / country of residence {{BUYER_COUNTRY}}; identification: {{BUYER_ID_DETAILS}}; email {{BUYER_EMAIL}}; phone {{BUYER_PHONE}}.
Residence: {{RESIDENCE_ID}} — {{RESIDENCE_DESCRIPTION}} ({{RESIDENCE_VIEW}}).
Committed Amount: USD {{COMMITTED_AMOUNT}} (the "Committed Amount").
Reservation Agreement Date: {{AGREEMENT_DATE}}. Expected Funding Date: as stated in the Buyer's issued Commitment Confirmation letter.
Purpose: payment toward the purchase of the residence under this Agreement and the legal documents published in the buyer portal.

2. Buyer confirmations
The Buyer confirms that the Buyer:
1. received the legal documents published by the Company in the buyer portal;
2. read and fully understood those documents before signing this Agreement; and
3. had the opportunity to seek independent legal advice on those documents and this Agreement.
By signing, the Buyer agrees to: (a) comply with the legal documents and this Agreement; (b) treat this Agreement as supplementing the legal documents to record the Buyer's commitment for the selected residence; and (c) take the steps needed to give full effect to this Agreement and the legal documents.

3. Conflict between documents
If this Agreement and the legal documents conflict, the legal documents prevail for public and legal purposes. As between the Company and the Buyer, they act in accordance with this Agreement and take the steps needed to resolve any conflict in favour of this Agreement, subject always to applicable law. [CONFIRM this clause against the final legal documents.]

4. Payment undertaking
The Buyer undertakes to wire the Committed Amount to the Designated Remittance Account stated in the Buyer's own Commitment Confirmation letter, quoting the stated reference/memo, by the Expected Funding Date, and to upload payment confirmation in the dashboard. Amount changes after approval require written re-confirmation by the Company before payment. Bank charges, fees and failed-transfer handling are governed by the Buyer's bank and are not shown in the portal. [CONFIRM]

5. General provisions
Waiver: no failure or delay in exercising a right waives it; no single or partial exercise bars further exercise.
Costs: unless otherwise agreed in writing, each party bears its own costs of negotiating, preparing and executing this Agreement.
Notices: notices are sent through the email address and portal shown in the dashboard. [CONFIRM]
Governing law, forum and electronic signing: [INSERT AND CONFIRM with the Company's lawyers].
Entire agreement: this Agreement, the legal documents published in the portal and the issued Commitment Confirmation letter form the entire agreement on their subject matter. [CONFIRM]

6. Execution
The Buyer signing below confirms that the Buyer has read, understood and voluntarily agrees to be bound by all terms of this Agreement.
Buyer: signature captured on screen in the MIRAI buyer portal; full legal name {{BUYER_NAME}}; date {{AGREEMENT_DATE}}.
For the Company: {{COMPANY_SIGNATORY_NAME}}, {{COMPANY_SIGNATORY_TITLE}} (on approval).`;

export const PROGRAM_FIELD_LABELS: Record<string, string> = {
  companyName: "Company name",
  companySignatoryName: "Company signatory name",
  companySignatoryTitle: "Company signatory title",
  bankBeneficiaryName: "Bank beneficiary name",
  bankName: "Bank name",
  bankAccountNumber: "Bank account number / IBAN",
  bankSwiftCode: "SWIFT / BIC code",
  agreementTemplate: "Reservation agreement text",
};

const AGREEMENT_REQUIRED_FIELDS = ["companyName", "agreementTemplate"] as const;
const LETTER_REQUIRED_FIELDS = [
  "companyName",
  "companySignatoryName",
  "companySignatoryTitle",
  "bankBeneficiaryName",
  "bankName",
  "bankAccountNumber",
  "bankSwiftCode",
] as const;

type ProgramShape = Pick<
  BuyerPortalSettings,
  | "companyName"
  | "companyRegistration"
  | "companyAddress"
  | "companyContact"
  | "companySignatoryName"
  | "companySignatoryTitle"
  | "companySealText"
  | "instrumentDescription"
  | "purposeOfFunds"
  | "bankBeneficiaryName"
  | "bankName"
  | "bankAccountNumber"
  | "bankSwiftCode"
  | "bankRoutingNumber"
  | "bankReferenceMemo"
  | "agreementTemplate"
  | "kycRequiredBeforeApproval"
  | "legalReviewComplete"
>;

/** Read the singleton program settings, creating safe defaults on first use. */
export async function getProgramSettings(): Promise<BuyerPortalSettings> {
  return prisma.buyerPortalSettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      companyName: DEFAULT_COMPANY_NAME,
      instrumentDescription: DEFAULT_INSTRUMENT,
      purposeOfFunds: DEFAULT_PURPOSE_OF_FUNDS,
      agreementTemplate: DEFAULT_AGREEMENT_TEMPLATE,
    },
    update: {},
  });
}

export interface ProgramReadiness {
  draft: boolean;
  readyForAgreement: boolean;
  agreementMissing: string[];
  readyForLetter: boolean;
  letterMissing: string[];
}

export function getProgramReadiness(settings: ProgramShape): ProgramReadiness {
  const agreementMissing = AGREEMENT_REQUIRED_FIELDS.filter((key) => !settings[key].trim()).map(
    (key) => PROGRAM_FIELD_LABELS[key] ?? key
  );
  const letterMissing = LETTER_REQUIRED_FIELDS.filter((key) => !settings[key].trim()).map(
    (key) => PROGRAM_FIELD_LABELS[key] ?? key
  );
  return {
    draft: !settings.legalReviewComplete,
    readyForAgreement: agreementMissing.length === 0,
    agreementMissing,
    readyForLetter: letterMissing.length === 0,
    letterMissing,
  };
}

/** Buyer-safe summary; bank details are never included here. */
export function buyerProgramSummary(settings: ProgramShape) {
  const readiness = getProgramReadiness(settings);
  return {
    draft: readiness.draft,
    legalReviewComplete: settings.legalReviewComplete,
    kycRequiredBeforeApproval: settings.kycRequiredBeforeApproval,
    readyForAgreement: readiness.readyForAgreement,
    agreementMissing: readiness.agreementMissing,
    readyForLetter: readiness.readyForLetter,
    letterMissing: readiness.letterMissing,
    companyName: settings.companyName || DEFAULT_COMPANY_NAME,
  };
}

export async function saveProgramSettings(
  actor: Actor,
  rawInput: unknown,
  context: { ip?: string | null } = {}
): Promise<BuyerPortalSettings> {
  assertPermission(actor, "manageBuyerReservations");
  const input = programSettingsSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const before = await tx.buyerPortalSettings.findUnique({ where: { id: "default" } });
    const updated = await tx.buyerPortalSettings.upsert({
      where: { id: "default" },
      create: { id: "default", ...input, updatedById: actor.id },
      update: { ...input, updatedById: actor.id },
    });
    const changedFields = Object.keys(input).filter(
      (key) => (before as Record<string, unknown> | null)?.[key] !== (updated as Record<string, unknown>)[key]
    );
    await logAudit(tx, {
      actor,
      entityType: "BuyerPortalSettings",
      entityId: "default",
      action: "UPDATE",
      before: before
        ? {
            companyName: before.companyName,
            bankName: before.bankName,
            kycRequiredBeforeApproval: before.kycRequiredBeforeApproval,
            legalReviewComplete: before.legalReviewComplete,
          }
        : null,
      after: {
        companyName: updated.companyName,
        bankName: updated.bankName,
        kycRequiredBeforeApproval: updated.kycRequiredBeforeApproval,
        legalReviewComplete: updated.legalReviewComplete,
        changedFields,
      },
      ipAddress: context.ip ?? null,
    });
    return updated;
  });
}

export function formatUsd(amount: number | null | undefined): string {
  return `USD ${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount ?? 0)}`;
}

export function formatPdfDate(value: Date | string | null | undefined): string {
  if (!value) return "To be confirmed";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "To be confirmed";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export interface AgreementRenderInput {
  buyer: {
    name: string;
    email: string;
    phone?: string | null;
    country?: string | null;
  };
  buyerCase: {
    priceUsd: number | null;
    residence?: {
      id: string;
      bedrooms: number;
      bathrooms: number;
      areaSqm: number;
      floorLabel: string;
      viewLabel: string;
    } | null;
    kycDocuments?: number;
  };
  settings: ProgramShape;
  agreementDate?: Date;
}

export type AgreementToken = string;

/** Render the agreement with live buyer, residence and company values. */
export function renderAgreementText(input: AgreementRenderInput): string {
  const { buyer, buyerCase, settings } = input;
  const residence = buyerCase.residence;
  const values: Record<AgreementToken, string> = {
    COMPANY_NAME: settings.companyName || DEFAULT_COMPANY_NAME,
    COMPANY_REGISTRATION: settings.companyRegistration || "[COMPANY REGISTRATION TO BE CONFIRMED]",
    COMPANY_ADDRESS: settings.companyAddress || "[COMPANY ADDRESS TO BE CONFIRMED]",
    COMPANY_CONTACT: settings.companyContact || "[COMPANY CONTACT TO BE CONFIRMED]",
    COMPANY_SIGNATORY_NAME: settings.companySignatoryName || "[AUTHORISED SIGNATORY TO BE CONFIRMED]",
    COMPANY_SIGNATORY_TITLE: settings.companySignatoryTitle || "[TITLE TO BE CONFIRMED]",
    COMPANY_SEAL_TEXT: settings.companySealText || "",
    BUYER_NAME: buyer.name,
    BUYER_FIRST_NAME: buyer.name.split(/\s+/)[0] ?? buyer.name,
    BUYER_EMAIL: buyer.email,
    BUYER_PHONE: buyer.phone || "[PHONE NOT PROVIDED]",
    BUYER_COUNTRY: buyer.country || "[COUNTRY NOT PROVIDED]",
    BUYER_ID_DETAILS:
      buyerCase.kycDocuments && buyerCase.kycDocuments > 0
        ? "as shown in the KYC document uploaded to the buyer portal"
        : "not yet provided",
    RESIDENCE_ID: residence?.id ?? "[RESIDENCE TO BE CONFIRMED]",
    RESIDENCE_DESCRIPTION: residence
      ? `${residence.bedrooms} bedrooms, ${residence.bathrooms} bathrooms, ${residence.areaSqm} sqm, ${residence.floorLabel}`
      : "[RESIDENCE DESCRIPTION]",
    RESIDENCE_VIEW: residence?.viewLabel ?? "[VIEW]",
    COMMITTED_AMOUNT: new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(buyerCase.priceUsd ?? 0),
    AGREEMENT_DATE: formatPdfDate(input.agreementDate ?? new Date()),
    INSTRUMENT_DESCRIPTION: settings.instrumentDescription || DEFAULT_INSTRUMENT,
    PURPOSE_OF_FUNDS: settings.purposeOfFunds || DEFAULT_PURPOSE_OF_FUNDS,
  };
  return settings.agreementTemplate.replace(/\{\{([A-Z_]+)\}\}/g, (match, token: string) => {
    return values[token] ?? match;
  });
}

export const PROGRAM_SETTINGS_SELECT = {
  id: true,
  companyName: true,
  companyRegistration: true,
  companyAddress: true,
  companyContact: true,
  companySignatoryName: true,
  companySignatoryTitle: true,
  companySealText: true,
  instrumentDescription: true,
  purposeOfFunds: true,
  bankBeneficiaryName: true,
  bankName: true,
  bankAccountNumber: true,
  bankSwiftCode: true,
  bankRoutingNumber: true,
  bankReferenceMemo: true,
  agreementTemplate: true,
  kycRequiredBeforeApproval: true,
  legalReviewComplete: true,
  legalReackPolicy: true,
  updatedAt: true,
} satisfies Prisma.BuyerPortalSettingsSelect;

export type PublicProgramSettings = Prisma.BuyerPortalSettingsGetPayload<{
  select: typeof PROGRAM_SETTINGS_SELECT;
}>;

export function assertAgreementConfigured(settings: ProgramShape): void {
  const readiness = getProgramReadiness(settings);
  if (!readiness.readyForAgreement) {
    throw new ApiError(
      503,
      `The reservation agreement is not ready yet. MIRAI staff must configure: ${readiness.agreementMissing.join(", ")}.`
    );
  }
}

export function assertLetterConfigured(settings: ProgramShape): void {
  const readiness = getProgramReadiness(settings);
  if (!readiness.readyForLetter) {
    throw new ApiError(
      503,
      `The commitment letter is not available yet. MIRAI staff must configure: ${readiness.letterMissing.join(", ")}.`
    );
  }
}

/**
 * Before legal review is recorded, a buyer may generate a clearly marked DRAFT
 * letter while missing company signatory or bank fields are shown as
 * "TO BE CONFIRMED" placeholders. Once legal review is marked complete, the
 * official letter fails closed until every field is configured.
 */
export function assertLetterGenerationAllowed(settings: ProgramShape): void {
  if (settings.legalReviewComplete) {
    assertLetterConfigured(settings);
  }
}
