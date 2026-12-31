import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DEMO_EMAIL = "demo.buyer@mirai.test";
const DEMO_RESERVATION_ID = "demo-buyer-reservation";
const DEMO_BUYER_CODE = "DEMO7X3K";

async function main() {
  if (process.env.BUYER_DEMO_SEED !== "true") {
    throw new Error("Set BUYER_DEMO_SEED=true to explicitly enable local buyer demo seeding.");
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Buyer demo data must never be seeded into a production database.");
  }

  const password = process.env.BUYER_SEED_PASSWORD;
  if (!password || password.length < 16 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Set BUYER_SEED_PASSWORD to a unique password between 16 and 72 UTF-8 bytes.");
  }

  const existingReservation = await prisma.buyerReservation.findUnique({
    where: { id: DEMO_RESERVATION_ID },
    select: { residenceId: true, priceUsd: true },
  });
  const residence = existingReservation
    ? { id: existingReservation.residenceId, priceUsd: existingReservation.priceUsd }
    : await prisma.residence.findFirst({
        where: { status: "AVAILABLE", priceUsd: { not: null } },
        select: { id: true, priceUsd: true },
        orderBy: { sortOrder: "asc" },
      });
  const priceUsd = existingReservation?.priceUsd ?? residence?.priceUsd;
  if (!residence || priceUsd === null || priceUsd === undefined) {
    throw new Error("No priced, available residence exists for the buyer demo request.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const buyer = await prisma.buyerAccount.upsert({
    where: { email: DEMO_EMAIL },
    create: {
      email: DEMO_EMAIL,
      name: "MIRAI Demo Buyer",
      firstName: "MIRAI",
      lastName: "Demo Buyer",
      buyerCode: DEMO_BUYER_CODE,
      source: "Local development fixture",
      passwordHash,
      // Local development fixture only; never seed this account in production.
      emailVerifiedAt: new Date(),
    },
    update: { emailVerifiedAt: new Date(), buyerCode: DEMO_BUYER_CODE },
    select: { id: true },
  });

  await prisma.$transaction(async (transaction) => {
    const reservation = await transaction.buyerReservation.upsert({
      where: { id: DEMO_RESERVATION_ID },
      create: {
        id: DEMO_RESERVATION_ID,
        buyerId: buyer.id,
        residenceId: residence.id,
        status: "PLEDGE_CREATED",
        priceUsd,
      },
      update: {},
      select: { id: true, residenceId: true },
    });

    await transaction.buyerCaseStatusHistory.upsert({
      where: { id: "demo-buyer-history-pledge" },
      create: {
        id: "demo-buyer-history-pledge",
        reservationId: reservation.id,
        toStatus: "PLEDGE_CREATED",
        changedByBuyerId: buyer.id,
        reason: "Demo fixture: email verified — commitment created",
      },
      update: {},
    });

    await transaction.buyerActivity.upsert({
      where: { id: "demo-buyer-account-registered" },
      create: {
        id: "demo-buyer-account-registered",
        buyerId: buyer.id,
        action: "ACCOUNT_REGISTERED",
        details: { demo: true },
      },
      update: {},
    });
    await transaction.buyerActivity.upsert({
      where: { id: "demo-buyer-request-submitted" },
      create: {
        id: "demo-buyer-request-submitted",
        buyerId: buyer.id,
        action: "RESIDENCE_REQUESTED",
        entityType: "BuyerReservation",
        entityId: reservation.id,
        details: { demo: true, residenceId: reservation.residenceId },
      },
      update: {},
    });
  });

  console.log("Seeded local buyer portal demo data.");
  console.log(`Buyer sign-in: ${DEMO_EMAIL}`);
  console.log("Initial password: use BUYER_SEED_PASSWORD from your local .env");
  console.log(`Demo Buyer ID (PDF password in the demo fixture): ${DEMO_BUYER_CODE}`);
  console.log("Configure company, bank and legal documents in /admin/buyers/settings before generating letters.");
}

main()
  .catch((error) => {
    console.error("Buyer demo seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
