-- Add KYC rejection and payment proof review states.
ALTER TYPE "BuyerDocumentStatus" ADD VALUE IF NOT EXISTS 'REJECTED';
ALTER TYPE "BuyerPaymentStatus" ADD VALUE IF NOT EXISTS 'SUBMITTED';
ALTER TYPE "BuyerPaymentStatus" ADD VALUE IF NOT EXISTS 'UNDER_REVIEW';
ALTER TYPE "BuyerPaymentStatus" ADD VALUE IF NOT EXISTS 'CHANGES_REQUESTED';

-- Track versioned legal documents and agreement versions.
ALTER TABLE "BuyerLegalDocument"
  ADD COLUMN "documentKey" TEXT,
  ADD COLUMN "category" TEXT NOT NULL DEFAULT 'LEGAL',
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "effectiveAt" TIMESTAMP(3),
  ADD COLUMN "publishedAt" TIMESTAMP(3),
  ADD COLUMN "supersededAt" TIMESTAMP(3);

UPDATE "BuyerLegalDocument"
SET "documentKey" = "id",
    "publishedAt" = CASE WHEN "isActive" THEN "createdAt" ELSE NULL END;

CREATE INDEX "BuyerLegalDocument_documentKey_version_idx" ON "BuyerLegalDocument"("documentKey", "version");

ALTER TABLE "BuyerReservation"
  ADD COLUMN "agreementStatus" TEXT NOT NULL DEFAULT 'NOT_GENERATED',
  ADD COLUMN "agreementTemplateVersion" INTEGER,
  ADD COLUMN "agreementTemplateId" TEXT;

ALTER TABLE "BuyerPortalSettings"
  ADD COLUMN "legalReackPolicy" TEXT NOT NULL DEFAULT 'ON_UPDATE';

CREATE TABLE "BuyerLegalAcknowledgement" (
  "id" TEXT NOT NULL,
  "buyerId" TEXT NOT NULL,
  "reservationId" TEXT NOT NULL,
  "legalDocumentId" TEXT NOT NULL,
  "documentVersion" INTEGER NOT NULL,
  "acknowledgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ipAddress" TEXT,
  CONSTRAINT "BuyerLegalAcknowledgement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BuyerAgreementTemplate" (
  "id" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "title" TEXT NOT NULL DEFAULT 'Reservation Agreement',
  "body" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "notes" TEXT,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "publishedAt" TIMESTAMP(3),
  CONSTRAINT "BuyerAgreementTemplate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BuyerAgreementTemplate_version_key" ON "BuyerAgreementTemplate"("version");
CREATE INDEX "BuyerAgreementTemplate_status_version_idx" ON "BuyerAgreementTemplate"("status", "version");

CREATE UNIQUE INDEX "BuyerLegalAcknowledgement_reservationId_legalDocumentId_documentVersion_key"
  ON "BuyerLegalAcknowledgement"("reservationId", "legalDocumentId", "documentVersion");
CREATE INDEX "BuyerLegalAcknowledgement_buyerId_acknowledgedAt_idx"
  ON "BuyerLegalAcknowledgement"("buyerId", "acknowledgedAt");
CREATE INDEX "BuyerLegalAcknowledgement_legalDocumentId_documentVersion_idx"
  ON "BuyerLegalAcknowledgement"("legalDocumentId", "documentVersion");

ALTER TABLE "BuyerLegalAcknowledgement"
  ADD CONSTRAINT "BuyerLegalAcknowledgement_buyerId_fkey"
  FOREIGN KEY ("buyerId") REFERENCES "BuyerAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "BuyerLegalAcknowledgement"
  ADD CONSTRAINT "BuyerLegalAcknowledgement_reservationId_fkey"
  FOREIGN KEY ("reservationId") REFERENCES "BuyerReservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "BuyerLegalAcknowledgement"
  ADD CONSTRAINT "BuyerLegalAcknowledgement_legalDocumentId_fkey"
  FOREIGN KEY ("legalDocumentId") REFERENCES "BuyerLegalDocument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
