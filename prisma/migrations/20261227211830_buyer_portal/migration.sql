-- CreateEnum
CREATE TYPE "BuyerReservationStatus" AS ENUM ('REQUESTED', 'UNDER_REVIEW', 'AGREEMENT_READY', 'SIGNED', 'APPROVED', 'PAYMENT_IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BuyerDocumentType" AS ENUM ('IDENTITY', 'PROOF_OF_ADDRESS', 'AGREEMENT', 'PAYMENT_RECEIPT', 'OTHER');

-- CreateEnum
CREATE TYPE "BuyerDocumentStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'NEEDS_ACTION', 'AVAILABLE');

-- CreateEnum
CREATE TYPE "BuyerPaymentStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED');

-- CreateTable
CREATE TABLE "BuyerAccount" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "country" TEXT,
    "passwordHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sessionVersion" INTEGER NOT NULL DEFAULT 0,
    "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false,
    "twoFactorSecretEncrypted" TEXT,
    "pendingTwoFactorSecret" TEXT,
    "lastTwoFactorStep" INTEGER NOT NULL DEFAULT -1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BuyerAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuyerReservation" (
    "id" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "residenceId" TEXT NOT NULL,
    "status" "BuyerReservationStatus" NOT NULL DEFAULT 'REQUESTED',
    "priceUsd" INTEGER NOT NULL,
    "confirmedAmountUsd" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "agreementSignedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BuyerReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuyerPayment" (
    "id" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "installment" INTEGER,
    "label" TEXT NOT NULL,
    "amountUsd" INTEGER NOT NULL,
    "status" "BuyerPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "receiptReference" TEXT,
    "paidAt" TIMESTAMP(3),
    "recordedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BuyerPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuyerDocument" (
    "id" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "reservationId" TEXT,
    "type" "BuyerDocumentType" NOT NULL,
    "title" TEXT NOT NULL,
    "status" "BuyerDocumentStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "originalName" TEXT,
    "privateKey" TEXT,
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BuyerDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuyerActivity" (
    "id" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "details" JSONB,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BuyerActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuyerRecoveryCode" (
    "id" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BuyerRecoveryCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BuyerAccount_email_key" ON "BuyerAccount"("email");

-- CreateIndex
CREATE INDEX "BuyerReservation_buyerId_createdAt_idx" ON "BuyerReservation"("buyerId", "createdAt");

-- CreateIndex
CREATE INDEX "BuyerReservation_residenceId_status_idx" ON "BuyerReservation"("residenceId", "status");

-- CreateIndex
CREATE INDEX "BuyerPayment_reservationId_createdAt_idx" ON "BuyerPayment"("reservationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "BuyerDocument_privateKey_key" ON "BuyerDocument"("privateKey");

-- CreateIndex
CREATE INDEX "BuyerDocument_buyerId_createdAt_idx" ON "BuyerDocument"("buyerId", "createdAt");

-- CreateIndex
CREATE INDEX "BuyerDocument_reservationId_idx" ON "BuyerDocument"("reservationId");

-- CreateIndex
CREATE INDEX "BuyerActivity_buyerId_createdAt_idx" ON "BuyerActivity"("buyerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "BuyerRecoveryCode_codeHash_key" ON "BuyerRecoveryCode"("codeHash");

-- CreateIndex
CREATE INDEX "BuyerRecoveryCode_buyerId_usedAt_idx" ON "BuyerRecoveryCode"("buyerId", "usedAt");

-- AddForeignKey
ALTER TABLE "BuyerReservation" ADD CONSTRAINT "BuyerReservation_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "BuyerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerReservation" ADD CONSTRAINT "BuyerReservation_residenceId_fkey" FOREIGN KEY ("residenceId") REFERENCES "Residence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerPayment" ADD CONSTRAINT "BuyerPayment_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "BuyerReservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerPayment" ADD CONSTRAINT "BuyerPayment_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerDocument" ADD CONSTRAINT "BuyerDocument_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "BuyerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerDocument" ADD CONSTRAINT "BuyerDocument_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "BuyerReservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerDocument" ADD CONSTRAINT "BuyerDocument_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerActivity" ADD CONSTRAINT "BuyerActivity_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "BuyerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerRecoveryCode" ADD CONSTRAINT "BuyerRecoveryCode_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "BuyerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
