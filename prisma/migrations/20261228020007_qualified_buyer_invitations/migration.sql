ALTER TABLE "BuyerAccount" ADD COLUMN "invitationId" TEXT;
ALTER TABLE "BuyerReservation" ADD COLUMN "sourceEnquiryId" TEXT;

CREATE TABLE "BuyerInvitation" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BuyerInvitation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BuyerAccount_invitationId_key" ON "BuyerAccount"("invitationId");
CREATE UNIQUE INDEX "BuyerReservation_sourceEnquiryId_key" ON "BuyerReservation"("sourceEnquiryId");
CREATE UNIQUE INDEX "BuyerInvitation_enquiryId_key" ON "BuyerInvitation"("enquiryId");
CREATE UNIQUE INDEX "BuyerInvitation_tokenHash_key" ON "BuyerInvitation"("tokenHash");
CREATE INDEX "BuyerInvitation_email_idx" ON "BuyerInvitation"("email");
CREATE INDEX "BuyerInvitation_expiresAt_acceptedAt_revokedAt_idx" ON "BuyerInvitation"("expiresAt", "acceptedAt", "revokedAt");

ALTER TABLE "BuyerAccount"
    ADD CONSTRAINT "BuyerAccount_invitationId_fkey"
    FOREIGN KEY ("invitationId") REFERENCES "BuyerInvitation"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BuyerReservation"
    ADD CONSTRAINT "BuyerReservation_sourceEnquiryId_fkey"
    FOREIGN KEY ("sourceEnquiryId") REFERENCES "Enquiry"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BuyerInvitation"
    ADD CONSTRAINT "BuyerInvitation_enquiryId_fkey"
    FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BuyerInvitation"
    ADD CONSTRAINT "BuyerInvitation_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
