-- Add the buyer portal case lifecycle values. Kept in its own migration so the
-- new enum values are committed before later migrations use them.
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'DRAFT';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'SUBMITTED';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'DOCUMENTS_REQUESTED';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'AWAITING_REVIEW';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'MORE_INFO_NEEDED';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'APPROVED_TO_PROCEED';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'RESERVATION_IN_PROGRESS';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'PAYMENT_EVIDENCE_SUBMITTED';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'PAYMENT_CONFIRMED';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'COMPLETE';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'REJECTED';
ALTER TYPE "BuyerReservationStatus" ADD VALUE IF NOT EXISTS 'CLOSED';
