-- 9-stage MIRAI commitment process: new statuses, Buyer ID, signatures,
-- commitment letter, payment proof and final documents.

ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'REGISTERED';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'PLEDGE_CREATED';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'LEGAL_READ';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'KYC_COMPLETED';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'CHANGES_REQUESTED';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'PAYMENT_SENT';

ALTER TYPE "BuyerEmailTokenType" ADD VALUE IF NOT EXISTS 'COMMITMENT_CODE';

ALTER TYPE "BuyerDocumentType" ADD VALUE IF NOT EXISTS 'KYC';
ALTER TYPE "BuyerDocumentType" ADD VALUE IF NOT EXISTS 'SIGNED_AGREEMENT';
ALTER TYPE "BuyerDocumentType" ADD VALUE IF NOT EXISTS 'APPROVED_AGREEMENT';
ALTER TYPE "BuyerDocumentType" ADD VALUE IF NOT EXISTS 'PAYMENT_PROOF';
ALTER TYPE "BuyerDocumentType" ADD VALUE IF NOT EXISTS 'COMMITMENT_LETTER';

ALTER TABLE "BuyerAccount"
  ADD COLUMN "firstName" TEXT,
  ADD COLUMN "lastName" TEXT,
  ADD COLUMN "buyerCode" TEXT,
  ADD COLUMN "source" TEXT;

CREATE UNIQUE INDEX "BuyerAccount_buyerCode_key" ON "BuyerAccount"("buyerCode");

ALTER TABLE "BuyerReservation"
  ADD COLUMN "legalAcceptedAt" TIMESTAMP(3),
  ADD COLUMN "kycSkippedAt" TIMESTAMP(3),
  ADD COLUMN "kycCompletedAt" TIMESTAMP(3),
  ADD COLUMN "agreementSignerName" TEXT,
  ADD COLUMN "agreementSnapshot" TEXT,
  ADD COLUMN "agreementSignatureKey" TEXT,
  ADD COLUMN "agreementVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "agreementSignedIp" TEXT,
  ADD COLUMN "commitmentLetter" JSONB,
  ADD COLUMN "commitmentSignatureKey" TEXT,
  ADD COLUMN "commitmentLetterReference" TEXT,
  ADD COLUMN "commitmentLetterGeneratedAt" TIMESTAMP(3),
  ADD COLUMN "commitmentLetterVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "paymentProofUploadedAt" TIMESTAMP(3),
  ADD COLUMN "completedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "BuyerReservation_commitmentLetterReference_key" ON "BuyerReservation"("commitmentLetterReference");

ALTER TABLE "BuyerDocument"
  ADD COLUMN "isFinal" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "sha256" TEXT;

CREATE TABLE "BuyerPortalSettings" (
  "id" TEXT NOT NULL,
  "companyName" TEXT NOT NULL DEFAULT '',
  "companyRegistration" TEXT NOT NULL DEFAULT '',
  "companyAddress" TEXT NOT NULL DEFAULT '',
  "companyContact" TEXT NOT NULL DEFAULT '',
  "companySignatoryName" TEXT NOT NULL DEFAULT '',
  "companySignatoryTitle" TEXT NOT NULL DEFAULT '',
  "companySealText" TEXT NOT NULL DEFAULT '',
  "instrumentDescription" TEXT NOT NULL DEFAULT '',
  "purposeOfFunds" TEXT NOT NULL DEFAULT '',
  "bankBeneficiaryName" TEXT NOT NULL DEFAULT '',
  "bankName" TEXT NOT NULL DEFAULT '',
  "bankAccountNumber" TEXT NOT NULL DEFAULT '',
  "bankSwiftCode" TEXT NOT NULL DEFAULT '',
  "bankRoutingNumber" TEXT NOT NULL DEFAULT '',
  "bankReferenceMemo" TEXT NOT NULL DEFAULT '',
  "agreementTemplate" TEXT NOT NULL DEFAULT '',
  "kycRequiredBeforeApproval" BOOLEAN NOT NULL DEFAULT false,
  "legalReviewComplete" BOOLEAN NOT NULL DEFAULT false,
  "updatedById" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BuyerPortalSettings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BuyerLegalDocument" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "originalName" TEXT NOT NULL,
  "privateKey" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL DEFAULT 'application/pdf',
  "sizeBytes" INTEGER NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "uploadedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BuyerLegalDocument_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BuyerLegalDocument_privateKey_key" ON "BuyerLegalDocument"("privateKey");
CREATE INDEX "BuyerLegalDocument_isActive_sortOrder_idx" ON "BuyerLegalDocument"("isActive", "sortOrder");
