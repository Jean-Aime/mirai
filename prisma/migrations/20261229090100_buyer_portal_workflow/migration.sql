-- Buyer portal workflow: email verification/recovery, case assignment and
-- status history, document requests, internal notes and payment evidence.

CREATE TYPE "BuyerEmailTokenType" AS ENUM ('VERIFY_EMAIL', 'PASSWORD_RESET');
CREATE TYPE "BuyerDocumentRequestStatus" AS ENUM ('REQUESTED', 'SUBMITTED', 'APPROVED', 'NEEDS_ACTION', 'CANCELLED');
CREATE TYPE "BuyerNoteVisibility" AS ENUM ('INTERNAL', 'BUYER');

ALTER TABLE "BuyerAccount" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

ALTER TABLE "BuyerReservation"
    ADD COLUMN "assignedToId" TEXT,
    ADD COLUMN "decisionReason" TEXT,
    ADD COLUMN "nextStep" TEXT,
    ADD COLUMN "paymentEvidenceEnabled" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "submittedAt" TIMESTAMP(3),
    ALTER COLUMN "residenceId" DROP NOT NULL,
    ALTER COLUMN "priceUsd" DROP NOT NULL,
    ALTER COLUMN "status" SET DEFAULT 'DRAFT';

ALTER TABLE "BuyerPayment"
    ADD COLUMN "reportedAt" TIMESTAMP(3),
    ADD COLUMN "verifiedById" TEXT,
    ADD COLUMN "verifiedAt" TIMESTAMP(3),
    ADD COLUMN "verifiedAmountUsd" INTEGER,
    ADD COLUMN "reviewNote" TEXT,
    ADD COLUMN "evidenceDocumentId" TEXT;

ALTER TABLE "BuyerDocument"
    ADD COLUMN "requestId" TEXT,
    ADD COLUMN "reviewNote" TEXT;

CREATE TABLE "BuyerEmailToken" (
    "id" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "type" "BuyerEmailTokenType" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BuyerEmailToken_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BuyerDocumentRequirement" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "type" "BuyerDocumentType" NOT NULL,
    "title" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "allowedFormats" TEXT[],
    "maxSizeMb" INTEGER NOT NULL DEFAULT 10,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BuyerDocumentRequirement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BuyerDocumentRequest" (
    "id" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "requirementId" TEXT,
    "documentType" "BuyerDocumentType" NOT NULL,
    "title" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "allowedFormats" TEXT[],
    "maxSizeMb" INTEGER NOT NULL DEFAULT 10,
    "status" "BuyerDocumentRequestStatus" NOT NULL DEFAULT 'REQUESTED',
    "staffNote" TEXT,
    "requestedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BuyerDocumentRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BuyerCaseNote" (
    "id" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "authorUserId" TEXT,
    "authorBuyerId" TEXT,
    "visibility" "BuyerNoteVisibility" NOT NULL DEFAULT 'INTERNAL',
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BuyerCaseNote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BuyerCaseStatusHistory" (
    "id" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "fromStatus" "BuyerReservationStatus",
    "toStatus" "BuyerReservationStatus" NOT NULL,
    "changedByUserId" TEXT,
    "changedByBuyerId" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BuyerCaseStatusHistory_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BuyerEmailToken_tokenHash_key" ON "BuyerEmailToken"("tokenHash");
CREATE INDEX "BuyerEmailToken_buyerId_type_idx" ON "BuyerEmailToken"("buyerId", "type");
CREATE INDEX "BuyerEmailToken_expiresAt_idx" ON "BuyerEmailToken"("expiresAt");

CREATE UNIQUE INDEX "BuyerDocumentRequirement_key_key" ON "BuyerDocumentRequirement"("key");

CREATE INDEX "BuyerDocumentRequest_reservationId_createdAt_idx" ON "BuyerDocumentRequest"("reservationId", "createdAt");
CREATE INDEX "BuyerDocumentRequest_buyerId_status_idx" ON "BuyerDocumentRequest"("buyerId", "status");

CREATE INDEX "BuyerCaseNote_reservationId_createdAt_idx" ON "BuyerCaseNote"("reservationId", "createdAt");

CREATE INDEX "BuyerCaseStatusHistory_reservationId_createdAt_idx" ON "BuyerCaseStatusHistory"("reservationId", "createdAt");

CREATE INDEX "BuyerReservation_status_createdAt_idx" ON "BuyerReservation"("status", "createdAt");
CREATE INDEX "BuyerReservation_assignedToId_idx" ON "BuyerReservation"("assignedToId");

CREATE INDEX "BuyerPayment_verifiedById_idx" ON "BuyerPayment"("verifiedById");
CREATE INDEX "BuyerPayment_status_idx" ON "BuyerPayment"("status");
CREATE UNIQUE INDEX "BuyerPayment_evidenceDocumentId_key" ON "BuyerPayment"("evidenceDocumentId");

CREATE INDEX "BuyerDocument_requestId_idx" ON "BuyerDocument"("requestId");

ALTER TABLE "BuyerReservation"
    ADD CONSTRAINT "BuyerReservation_assignedToId_fkey"
    FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BuyerPayment"
    ADD CONSTRAINT "BuyerPayment_verifiedById_fkey"
    FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BuyerPayment"
    ADD CONSTRAINT "BuyerPayment_evidenceDocumentId_fkey"
    FOREIGN KEY ("evidenceDocumentId") REFERENCES "BuyerDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BuyerDocument"
    ADD CONSTRAINT "BuyerDocument_requestId_fkey"
    FOREIGN KEY ("requestId") REFERENCES "BuyerDocumentRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BuyerEmailToken"
    ADD CONSTRAINT "BuyerEmailToken_buyerId_fkey"
    FOREIGN KEY ("buyerId") REFERENCES "BuyerAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "BuyerDocumentRequest"
    ADD CONSTRAINT "BuyerDocumentRequest_reservationId_fkey"
    FOREIGN KEY ("reservationId") REFERENCES "BuyerReservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BuyerDocumentRequest"
    ADD CONSTRAINT "BuyerDocumentRequest_buyerId_fkey"
    FOREIGN KEY ("buyerId") REFERENCES "BuyerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BuyerDocumentRequest"
    ADD CONSTRAINT "BuyerDocumentRequest_requirementId_fkey"
    FOREIGN KEY ("requirementId") REFERENCES "BuyerDocumentRequirement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BuyerDocumentRequest"
    ADD CONSTRAINT "BuyerDocumentRequest_requestedById_fkey"
    FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BuyerCaseNote"
    ADD CONSTRAINT "BuyerCaseNote_reservationId_fkey"
    FOREIGN KEY ("reservationId") REFERENCES "BuyerReservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BuyerCaseNote"
    ADD CONSTRAINT "BuyerCaseNote_authorUserId_fkey"
    FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BuyerCaseNote"
    ADD CONSTRAINT "BuyerCaseNote_authorBuyerId_fkey"
    FOREIGN KEY ("authorBuyerId") REFERENCES "BuyerAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BuyerCaseStatusHistory"
    ADD CONSTRAINT "BuyerCaseStatusHistory_reservationId_fkey"
    FOREIGN KEY ("reservationId") REFERENCES "BuyerReservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BuyerCaseStatusHistory"
    ADD CONSTRAINT "BuyerCaseStatusHistory_changedByUserId_fkey"
    FOREIGN KEY ("changedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BuyerCaseStatusHistory"
    ADD CONSTRAINT "BuyerCaseStatusHistory_changedByBuyerId_fkey"
    FOREIGN KEY ("changedByBuyerId") REFERENCES "BuyerAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
