import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

vi.mock("@/lib/authz", () => ({
  requireActor: vi.fn(),
  requireBuyerActor: vi.fn(),
  getSessionActor: vi.fn(),
  getBuyerSessionActor: vi.fn(),
  clientIpFromHeaders: (headers: Headers) => {
    const forwarded = headers.get("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0].trim();
    return headers.get("x-real-ip") ?? "unknown";
  },
}));

import { prisma } from "@/lib/prisma";
import { resetMemoryRateLimits } from "@/lib/rate-limit";
import { requireActor, requireBuyerActor, type BuyerActor } from "@/lib/authz";
import type { Actor } from "@/lib/types";
import { getBuyerPortalConfig } from "@/lib/buyer-config";
import { validateDocumentUpload } from "@/lib/buyer-file-validation";
import { decryptBuyerDocument, hashBuyerEmailOtp } from "@/lib/buyer-security";
import { readBuyerDocument } from "@/lib/buyer-document-storage";
import { authenticateBuyer } from "@/lib/services/buyer-auth";
import { authenticateUnified } from "@/lib/services/unified-auth";
import {
  registerBuyer,
  requestBuyerPasswordReset,
  resendBuyerVerification,
  resetBuyerPassword,
  verifyBuyerEmail,
  verifyBuyerEmailOtp,
} from "@/lib/services/buyer-account";
import {
  addCaseNote,
  createDocumentRequest,
  createDocumentRequirement,
  deleteDocumentRequirement,
  getBuyerCaseForAdmin,
  getBuyerCaseForBuyer,
  getBuyerPortalOverview,
  listBuyerCasesForAdmin,
  listDocumentRequirements,
  respondToBuyerCase,
  reviewBuyerDocument,
  reviewBuyerPayment,
  staffTransitionBuyerCase,
  submitPaymentEvidence,
  transitionBuyerCase,
  updateBuyerCaseForBuyer,
  updateBuyerCaseSettings,
  updateDocumentRequirement,
} from "@/lib/services/buyer-portal";
import { updateResidence } from "@/lib/services/residences";
import { POST as registerPOST } from "@/app/api/account/register/route";
import { POST as verifyOtpPOST } from "@/app/api/account/email/verify-otp/route";
import { POST as documentsPOST } from "@/app/api/account/documents/route";
import { GET as buyerDownloadGET } from "@/app/api/account/documents/[id]/download/route";
import { GET as adminDownloadGET } from "@/app/api/admin/buyer-documents/[id]/download/route";

const TEST_PASSWORD = "StrongPass123!";
const PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n");

let admin: Actor;
let sales: Actor;
let editor: Actor;
let viewer: Actor;
let testUnitId: string;
const createdBuyerIds: string[] = [];
const trackedEntityIds = new Set<string>();
const trackedRequirementIds = new Set<string>();
const suiteStartedAt = new Date();

function assertLocalTestDatabase() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required for buyer portal integration tests.");
  const hostname = new URL(databaseUrl).hostname.replace(/^\[|\]$/g, "");
  if (!["localhost", "127.0.0.1", "::1"].includes(hostname)) {
    throw new Error("Buyer portal integration tests mutate data and may only run against a local PostgreSQL database.");
  }
}

async function actorFor(email: string): Promise<Actor> {
  return (await prisma.user.findUniqueOrThrow({
    where: { email },
    select: { id: true, email: true, name: true, role: true },
  })) as Actor;
}

async function cleanupTestBuyer(buyerId: string) {
  const cases = await prisma.buyerReservation.findMany({
    where: { buyerId },
    select: {
      id: true,
      documents: { select: { id: true, privateKey: true } },
      payments: { select: { id: true } },
      documentRequests: { select: { id: true } },
      notes: { select: { id: true } },
    },
  });
  const caseIds = cases.map((item) => item.id);
  for (const item of cases) {
    trackedEntityIds.add(item.id);
    for (const document of item.documents) {
      trackedEntityIds.add(document.id);
      if (document.privateKey && /^[a-f0-9-]{36}$/i.test(document.privateKey)) {
        const file = path.join(process.cwd(), ".private", "buyer-documents", `${document.privateKey}.enc`);
        await fs.unlink(file).catch(() => undefined);
      }
    }
    for (const payment of item.payments) trackedEntityIds.add(payment.id);
    for (const request of item.documentRequests) trackedEntityIds.add(request.id);
    for (const note of item.notes) trackedEntityIds.add(note.id);
  }

  await prisma.buyerPayment.deleteMany({ where: { reservationId: { in: caseIds } } });
  await prisma.buyerDocument.deleteMany({ where: { buyerId } });
  await prisma.buyerDocumentRequest.deleteMany({ where: { buyerId } });
  await prisma.buyerCaseNote.deleteMany({
    where: { OR: [{ reservationId: { in: caseIds } }, { authorBuyerId: buyerId }] },
  });
  await prisma.buyerCaseStatusHistory.deleteMany({ where: { reservationId: { in: caseIds } } });
  await prisma.buyerReservation.deleteMany({ where: { buyerId } });
  await prisma.buyerActivity.deleteMany({ where: { buyerId } });
  await prisma.buyerRecoveryCode.deleteMany({ where: { buyerId } });
  await prisma.buyerEmailToken.deleteMany({ where: { buyerId } });
  await prisma.buyerAccount.deleteMany({ where: { id: buyerId } });
}

async function createVerifiedBuyer(label: string) {
  const email = `bp-${label}-${randomUUID()}@example.test`.toLowerCase();
  const registered = await registerBuyer(
    { name: `Portal Test ${label}`, email, password: TEST_PASSWORD },
    { ip: "127.0.0.1" }
  );
  if (!registered.devVerifyCode) throw new Error("Development verification code was not returned.");
  await verifyBuyerEmailOtp({ email, code: registered.devVerifyCode }, { ip: "127.0.0.1" });
  const buyer = await prisma.buyerAccount.findUniqueOrThrow({ where: { email } });
  createdBuyerIds.push(buyer.id);
  return { buyer, email, password: TEST_PASSWORD };
}

function buyerActorFor(buyer: {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  country?: string | null;
}): BuyerActor {
  return {
    id: buyer.id,
    email: buyer.email,
    name: buyer.name,
    phone: buyer.phone ?? null,
    country: buyer.country ?? null,
    emailVerified: true,
  };
}

async function buyerCaseId(buyerId: string) {
  const overview = await getBuyerPortalOverview(buyerId);
  if (!overview.currentCase) throw new Error("Buyer has no active case.");
  return overview.currentCase.id;
}

async function submitProfileAndCase(buyerId: string, residenceId: string | null) {
  return updateBuyerCaseForBuyer(
    buyerId,
    {
      name: "Portal Test Buyer",
      phone: "+250 788 000 000",
      country: "Rwanda",
      residenceId,
      submit: true,
    },
    { ip: "127.0.0.1" }
  );
}

async function ensureUnitAvailable() {
  await prisma.residence.update({ where: { id: testUnitId }, data: { status: "AVAILABLE", priceUsd: 200000 } });
}

beforeAll(async () => {
  assertLocalTestDatabase();
  admin = await actorFor("admin@mirai.com");
  sales = await actorFor("sales@almasiresidence.com");
  editor = await actorFor("content@almasiresidence.com");
  viewer = await actorFor("viewer@almasiresidence.com");
  testUnitId = `ZP${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;
  await prisma.residence.create({
    data: {
      id: testUnitId,
      type: "TWO_BR",
      bedrooms: 2,
      bathrooms: 2,
      areaSqm: 100,
      floor: 3,
      floorLabel: "Floor 3",
      columnSlot: "A",
      aspect: "Test",
      viewLabel: "Test view",
      status: "AVAILABLE",
      priceUsd: 200000,
      meshNodeName: `Unit_${testUnitId}`,
      sortOrder: 999,
    },
  });
  await prisma.auditLog.deleteMany({ where: { entityType: "Residence", entityId: testUnitId } });
});

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("FRONTEND_ONLY", "");
  resetMemoryRateLimits();
  vi.mocked(requireActor).mockReset();
  vi.mocked(requireBuyerActor).mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

afterAll(async () => {
  const leftovers = await prisma.buyerAccount.findMany({
    where: { email: { endsWith: "@example.test" }, createdAt: { gte: suiteStartedAt } },
    select: { id: true },
  });
  for (const { id } of leftovers) {
    if (!createdBuyerIds.includes(id)) createdBuyerIds.push(id);
  }
  for (const buyerId of createdBuyerIds) {
    await cleanupTestBuyer(buyerId);
  }
  if (trackedRequirementIds.size > 0) {
    await prisma.auditLog.deleteMany({
      where: { entityId: { in: Array.from(trackedRequirementIds) } },
    });
    await prisma.buyerDocumentRequirement.deleteMany({
      where: { id: { in: Array.from(trackedRequirementIds) } },
    });
  }
  if (trackedEntityIds.size > 0) {
    await prisma.auditLog.deleteMany({
      where: { entityId: { in: Array.from(trackedEntityIds) } },
    });
  }
  await prisma.buyerReservation.deleteMany({ where: { residenceId: testUnitId } });
  await prisma.residence.deleteMany({ where: { id: testUnitId } });
  await prisma.auditLog.deleteMany({ where: { entityType: "Residence", entityId: testUnitId } });
  await prisma.$disconnect();
});

describe("public registration, email verification and account recovery", () => {
  it("creates an unverified account and DRAFT case, blocks sign-in until verification, and recovers the password", async () => {
    const email = `bp-register-${randomUUID()}@example.test`;
    const response = await registerPOST(
      new Request("http://localhost:3000/api/account/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          host: "localhost:3000",
          "x-forwarded-for": "198.51.100.10",
        },
        body: JSON.stringify({
          name: "New Portal Buyer",
          email,
          password: TEST_PASSWORD,
          phone: "+250 788 111 222",
          country: "Rwanda",
        }),
      })
    );
    expect(response.status).toBe(201);
    const result = (await response.json()) as { message: string; devVerifyCode?: string };
    expect(result.message).toMatch(/verify/i);
    expect(result.devVerifyCode).toMatch(/^\d{6}$/);

    const buyer = await prisma.buyerAccount.findUniqueOrThrow({ where: { email } });
    createdBuyerIds.push(buyer.id);
    expect(buyer.emailVerifiedAt).toBeNull();
    const draftCase = await prisma.buyerReservation.findFirstOrThrow({ where: { buyerId: buyer.id } });
    expect(draftCase.status).toBe("DRAFT");
    expect(draftCase.residenceId).toBeNull();
    trackedEntityIds.add(draftCase.id);

    // Unverified account cannot sign in (verification gate).
    expect(await authenticateBuyer({ email, password: TEST_PASSWORD })).toBeNull();

    await expect(verifyBuyerEmailOtp({ email, code: "111111" }, {})).rejects.toMatchObject({ status: 410 });
    const expiredCode = result.devVerifyCode!;
    const otpToken = await prisma.buyerEmailToken.findUniqueOrThrow({
      where: { tokenHash: hashBuyerEmailOtp(buyer.id, expiredCode) },
    });
    await prisma.buyerEmailToken.update({
      where: { id: otpToken.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    await expect(verifyBuyerEmailOtp({ email, code: expiredCode }, {})).rejects.toMatchObject({ status: 410 });
    const resent = await resendBuyerVerification({ email }, { ip: "127.0.0.1" });
    expect(resent.devVerifyCode).toMatch(/^\d{6}$/);
    const verifyResponse = await verifyOtpPOST(
      new Request("http://localhost:3000/api/account/email/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", host: "localhost:3000", "x-forwarded-for": "198.51.100.10" },
        body: JSON.stringify({ email, code: resent.devVerifyCode }),
      })
    );
    expect(verifyResponse.status).toBe(200);
    await expect(verifyBuyerEmailOtp({ email, code: resent.devVerifyCode }, {})).resolves.toMatchObject({
      message: "Your email is already verified. You can sign in.",
    });
    const usedOtp = await prisma.buyerEmailToken.findUniqueOrThrow({
      where: { tokenHash: hashBuyerEmailOtp(buyer.id, resent.devVerifyCode!) },
    });
    expect(usedOtp.usedAt).not.toBeNull();

    const verified = await prisma.buyerAccount.findUniqueOrThrow({ where: { email } });
    expect(verified.emailVerifiedAt).not.toBeNull();
    await prisma.buyerAccount.update({ where: { id: buyer.id }, data: { twoFactorEnabled: true } });
    const authenticated = await authenticateBuyer({ email, password: TEST_PASSWORD });
    expect(authenticated).toMatchObject({ id: buyer.id, accountType: "BUYER", buyerEmailVerified: true });
    expect(await authenticateUnified({ email, password: TEST_PASSWORD })).toMatchObject({
      id: buyer.id,
      accountType: "BUYER",
      buyerEmailVerified: true,
    });

    // Legacy links remain one-time, and unknown tokens fail closed.
    await expect(verifyBuyerEmail("A".repeat(43), {})).rejects.toMatchObject({ status: 410 });
    const generic = await resendBuyerVerification({ email: `missing-${randomUUID()}@example.test` }, {});
    expect(generic.devVerifyCode).toBeUndefined();

    // Secure account recovery sends a one-time reset link and revokes the old password.
    const resetRequest = await requestBuyerPasswordReset({ email }, { baseUrl: "https://mirai.test", ip: "127.0.0.1" });
    expect(resetRequest.devResetUrl).toContain("/account/reset-password?token=");
    const resetToken = new URL(resetRequest.devResetUrl!).searchParams.get("token")!;
    const newPassword = "NewStrongPass456!";
    await resetBuyerPassword({ token: resetToken, password: newPassword }, { ip: "127.0.0.1" });
    expect(await authenticateBuyer({ email, password: TEST_PASSWORD })).toBeNull();
    const afterReset = await authenticateBuyer({ email, password: newPassword });
    expect(afterReset?.id).toBe(buyer.id);
    await expect(resetBuyerPassword({ token: resetToken, password: "AnotherPass789!" }, {})).rejects.toMatchObject({ status: 410 });
  });
});

describe("document validation and private storage rules", () => {
  it("validates size, extension, declared type and file signature", () => {
    const pdf = validateDocumentUpload({
      bytes: PDF_BYTES,
      filename: "../../evil.pdf",
      declaredMime: "application/pdf",
      maxSizeMb: 10,
      allowedFormats: ["pdf"],
    });
    expect(pdf).toMatchObject({ mime: "application/pdf", format: "pdf", safeName: "evil.pdf", sizeBytes: PDF_BYTES.length });

    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(validateDocumentUpload({ bytes: pngBytes, filename: "scan.png" }).mime).toBe("image/png");

    expect(() => validateDocumentUpload({ bytes: Buffer.from("<html>not a pdf</html>"), filename: "id.pdf" })).toThrow(/valid PDF/);
    expect(() => validateDocumentUpload({ bytes: PDF_BYTES, filename: "id.png" })).toThrow(/extension does not match/);
    expect(() => validateDocumentUpload({ bytes: PDF_BYTES, filename: "id.pdf", declaredMime: "image/png" })).toThrow(/type does not match/);
    expect(() => validateDocumentUpload({ bytes: PDF_BYTES, filename: "id.pdf", allowedFormats: ["png"] })).toThrow(/Allowed formats/);
    expect(() =>
      validateDocumentUpload({ bytes: Buffer.alloc(1024 * 1024 + 1), filename: "big.pdf", maxSizeMb: 1 })
    ).toThrow(/1 MB or smaller/);
    expect(() =>
      validateDocumentUpload({ bytes: PDF_BYTES, filename: "no-extension" })
    ).toThrow(/extension/);
  });
});

describe("buyer ownership, downloads and staff RBAC", () => {
  it("enforces ownership, encrypts private files, allows authorized downloads and audits staff access", async () => {
    const buyerA = await createVerifiedBuyer("ownerA");
    const buyerB = await createVerifiedBuyer("ownerB");
    await submitProfileAndCase(buyerA.buyer.id, null);
    await ensureUnitAvailable();
    const caseA = await buyerCaseId(buyerA.buyer.id);

    const identity = await prisma.buyerDocumentRequirement.findFirstOrThrow({ where: { key: "identity-document" } });
    const request = await createDocumentRequest(sales, caseA, { requirementId: identity.id, staffNote: "Use a clear scan" });
    trackedEntityIds.add(request.id);

    vi.mocked(requireBuyerActor).mockResolvedValue(buyerActorFor(buyerA.buyer));
    const form = new FormData();
    form.set("requestId", request.id);
    form.set("file", new File([new Uint8Array(PDF_BYTES)], "id.pdf", { type: "application/pdf" }));
    const uploadResponse = await documentsPOST(
      new Request("http://localhost:3000/api/account/documents", {
        method: "POST",
        headers: { host: "localhost:3000" },
        body: form,
      })
    );
    expect(uploadResponse.status).toBe(201);
    const uploaded = (await uploadResponse.json()) as { document: { id: string; status: string }; message: string };
    expect(uploaded.document.status).toBe("PENDING_REVIEW");
    expect(uploaded.message).toMatch(/Awaiting review/i);

    const stored = await prisma.buyerDocument.findUniqueOrThrow({ where: { id: uploaded.document.id } });
    trackedEntityIds.add(stored.id);
    expect(stored.privateKey).toMatch(/^[a-f0-9-]{36}$/i);
    expect(stored.privateKey).not.toContain("/uploads/");
    expect(stored.mimeType).toBe("application/pdf");
    expect(stored.originalName).toBe("id.pdf");
    expect(stored.sizeBytes).toBe(PDF_BYTES.length);
    const encrypted = await readBuyerDocument(stored.privateKey!);
    expect(encrypted.subarray(0, 4).toString("ascii")).toBe("MRD1");
    expect(encrypted.equals(PDF_BYTES)).toBe(false);
    expect(decryptBuyerDocument(encrypted).equals(PDF_BYTES)).toBe(true);

    // A rejected file never creates a row.
    const badForm = new FormData();
    badForm.set("type", "IDENTITY");
    badForm.set("file", new File([new Uint8Array(Buffer.from("<script>alert(1)</script>"))], "fake.pdf", { type: "application/pdf" }));
    const badResponse = await documentsPOST(
      new Request("http://localhost:3000/api/account/documents", {
        method: "POST",
        headers: { host: "localhost:3000" },
        body: badForm,
      })
    );
    expect(badResponse.status).toBe(422);

    // Owner download works with no-store attachment headers.
    const download = await buyerDownloadGET(
      new Request(`http://localhost:3000/api/account/documents/${uploaded.document.id}/download`, {
        headers: { host: "localhost:3000" },
      }),
      { params: Promise.resolve({ id: uploaded.document.id }) }
    );
    expect(download.status).toBe(200);
    expect(download.headers.get("cache-control")).toBe("private, no-store");
    expect(download.headers.get("content-disposition")).toContain("attachment");
    expect(download.headers.get("content-type")).toBe("application/octet-stream");
    expect(Buffer.from(await download.arrayBuffer()).equals(PDF_BYTES)).toBe(true);

    // Another buyer cannot download, upload into, or respond to this case.
    vi.mocked(requireBuyerActor).mockResolvedValue(buyerActorFor(buyerB.buyer));
    const foreignDownload = await buyerDownloadGET(
      new Request(`http://localhost:3000/api/account/documents/${uploaded.document.id}/download`),
      { params: Promise.resolve({ id: uploaded.document.id }) }
    );
    expect(foreignDownload.status).toBe(404);
    const foreignForm = new FormData();
    foreignForm.set("requestId", request.id);
    foreignForm.set("file", new File([new Uint8Array(PDF_BYTES)], "id.pdf", { type: "application/pdf" }));
    const foreignUpload = await documentsPOST(
      new Request("http://localhost:3000/api/account/documents", { method: "POST", headers: { host: "localhost:3000" }, body: foreignForm })
    );
    expect(foreignUpload.status).toBe(404);
    await expect(respondToBuyerCase(buyerB.buyer.id, caseA, { body: "Trying to change another case" })).rejects.toMatchObject({ status: 404 });
    await expect(
      submitPaymentEvidence(buyerB.buyer.id, caseA, { amountUsd: 1000, receiptReference: "FOREIGN" })
    ).rejects.toMatchObject({ status: 404 });
    await expect(getBuyerCaseForBuyer(buyerB.buyer.id, caseA)).rejects.toMatchObject({ status: 404 });

    // Staff RBAC is enforced in services and routes.
    expect(await getBuyerPortalOverview(buyerB.buyer.id).then((o) => o.currentCase?.status)).toBe("DRAFT");
    await expect(reviewBuyerDocument(viewer, uploaded.document.id, { status: "APPROVED" })).rejects.toMatchObject({ status: 403 });
    await expect(createDocumentRequest(editor, caseA, { requirementId: identity.id })).rejects.toMatchObject({ status: 403 });
    await expect(listBuyerCasesForAdmin(viewer, {})).rejects.toMatchObject({ status: 403 });
    await expect(createDocumentRequirement(editor, {
      key: `editor-${randomUUID().slice(0, 8)}`,
      type: "OTHER",
      title: "Editor requirement",
      reason: "Not allowed",
    })).rejects.toMatchObject({ status: 403 });

    vi.mocked(requireActor).mockResolvedValue(viewer);
    const viewerDownload = await adminDownloadGET(
      new Request(`http://localhost:3000/api/admin/buyer-documents/${uploaded.document.id}/download`),
      { params: Promise.resolve({ id: uploaded.document.id }) }
    );
    expect(viewerDownload.status).toBe(403);

    vi.mocked(requireActor).mockResolvedValue(sales);
    const adminDownload = await adminDownloadGET(
      new Request(`http://localhost:3000/api/admin/buyer-documents/${uploaded.document.id}/download`, {
        headers: { host: "localhost:3000", "x-forwarded-for": "203.0.113.5" },
      }),
      { params: Promise.resolve({ id: uploaded.document.id }) }
    );
    expect(adminDownload.status).toBe(200);
    expect(Buffer.from(await adminDownload.arrayBuffer()).equals(PDF_BYTES)).toBe(true);
    const accessLog = await prisma.auditLog.findFirst({
      where: { entityType: "BuyerDocument", entityId: uploaded.document.id, action: "DOWNLOAD" },
    });
    expect(accessLog?.actorId).toBe(sales.id);

    // Internal notes are not exposed to the buyer; buyer-visible messages are.
    const internalNote = await addCaseNote(admin, caseA, { body: "INTERNAL ONLY secret note", visibility: "INTERNAL" });
    const visibleNote = await addCaseNote(admin, caseA, { body: "Please send a clearer copy", visibility: "BUYER" });
    trackedEntityIds.add(internalNote.id);
    trackedEntityIds.add(visibleNote.id);
    const overview = await getBuyerPortalOverview(buyerA.buyer.id);
    const noteBodies = overview.currentCase?.notes.map((note) => note.body) ?? [];
    expect(noteBodies).toContain("Please send a clearer copy");
    expect(noteBodies).not.toContain("INTERNAL ONLY secret note");
    const adminDetail = await getBuyerCaseForAdmin(admin, caseA);
    expect(adminDetail.notes.map((note) => note.body)).toContain("INTERNAL ONLY secret note");
  });
});

describe("purchase case workflow and payment reconciliation", () => {
  it("enforces allowed transitions, approval reasons, reservation, payment confirmation and completion auditing", async () => {
    const buyer = await createVerifiedBuyer("workflow");
    await ensureUnitAvailable();
    await submitProfileAndCase(buyer.buyer.id, testUnitId);
    const caseId = await buyerCaseId(buyer.buyer.id);

    await expect(
      transitionBuyerCase({
        caseId,
        toStatus: "APPROVED_TO_PROCEED",
        actor: { type: "BUYER", buyerId: buyer.buyer.id },
      })
    ).rejects.toMatchObject({ status: 409 });
    await expect(staffTransitionBuyerCase(editor, caseId, { status: "AWAITING_REVIEW" })).rejects.toMatchObject({ status: 403 });
    await expect(staffTransitionBuyerCase(sales, caseId, { status: "COMPLETE" })).rejects.toMatchObject({ status: 409 });
    await expect(staffTransitionBuyerCase(sales, caseId, { status: "APPROVED_TO_PROCEED" })).rejects.toMatchObject({ status: 422 });
    await expect(
      submitPaymentEvidence(buyer.buyer.id, caseId, { amountUsd: 50000, receiptReference: "TOO-EARLY" })
    ).rejects.toMatchObject({ status: 403 });

    const approved = await staffTransitionBuyerCase(sales, caseId, {
      status: "APPROVED_TO_PROCEED",
      reason: "Profile reviewed and approved to proceed",
    });
    expect(approved.status).toBe("APPROVED_TO_PROCEED");

    await updateBuyerCaseSettings(admin, caseId, {
      assignedToId: sales.id,
      paymentEvidenceEnabled: true,
      nextStep: "We will confirm the reservation details next.",
    });
    const forBuyer = await getBuyerCaseForBuyer(buyer.buyer.id, caseId);
    expect(forBuyer.nextStep).toContain("reservation details");

    await ensureUnitAvailable();
    const reserved = await staffTransitionBuyerCase(sales, caseId, { status: "RESERVATION_IN_PROGRESS" });
    expect(reserved.status).toBe("RESERVATION_IN_PROGRESS");
    expect((await prisma.residence.findUniqueOrThrow({ where: { id: testUnitId } })).status).toBe("RESERVED");
    await expect(updateResidence(admin, testUnitId, { status: "AVAILABLE" })).rejects.toMatchObject({ status: 409 });

    const evidence = await submitPaymentEvidence(
      buyer.buyer.id,
      caseId,
      { amountUsd: 50000, receiptReference: "TX-TEST-1", note: "Reservation deposit" },
      { ip: "127.0.0.1" }
    );
    expect(evidence.payment.status).toBe("PENDING");
    const afterEvidence = await prisma.buyerReservation.findUniqueOrThrow({ where: { id: caseId } });
    expect(afterEvidence.status).toBe("PAYMENT_EVIDENCE_SUBMITTED");
    expect(afterEvidence.confirmedAmountUsd).toBe(0);

    await expect(reviewBuyerPayment(viewer, evidence.payment.id, { action: "CONFIRM" })).rejects.toMatchObject({ status: 403 });
    const confirmed = await reviewBuyerPayment(
      sales,
      evidence.payment.id,
      { action: "CONFIRM", verifiedAmountUsd: 50000 },
      { ip: "203.0.113.9" }
    );
    expect(confirmed.status).toBe("CONFIRMED");
    const paymentRow = await prisma.buyerPayment.findUniqueOrThrow({ where: { id: evidence.payment.id } });
    trackedEntityIds.add(paymentRow.id);
    expect(paymentRow.verifiedById).toBe(sales.id);
    expect(paymentRow.verifiedAt).not.toBeNull();
    expect(paymentRow.verifiedAmountUsd).toBe(50000);
    const afterConfirm = await prisma.buyerReservation.findUniqueOrThrow({ where: { id: caseId } });
    expect(afterConfirm.confirmedAmountUsd).toBe(50000);
    expect(afterConfirm.status).toBe("PAYMENT_CONFIRMED");
    const confirmAudit = await prisma.auditLog.findFirst({
      where: { entityType: "BuyerPayment", entityId: paymentRow.id, action: "CONFIRM" },
    });
    expect(confirmAudit?.actorId).toBe(sales.id);
    const confirmActivity = await prisma.buyerActivity.findFirst({
      where: { buyerId: buyer.buyer.id, action: "PAYMENT_CONFIRMED" },
    });
    expect(confirmActivity?.entityId).toBe(paymentRow.id);

    const complete = await staffTransitionBuyerCase(sales, caseId, { status: "COMPLETE" });
    expect(complete.status).toBe("COMPLETE");
    const history = await prisma.buyerCaseStatusHistory.findMany({ where: { reservationId: caseId }, orderBy: { createdAt: "asc" } });
    expect(history.map((entry) => entry.toStatus)).toEqual([
      "DRAFT",
      "SUBMITTED",
      "APPROVED_TO_PROCEED",
      "RESERVATION_IN_PROGRESS",
      "PAYMENT_EVIDENCE_SUBMITTED",
      "PAYMENT_CONFIRMED",
      "COMPLETE",
    ]);
  });

  it("requires a residence before reservation starts and supports rejecting reported payment evidence", async () => {
    const buyer = await createVerifiedBuyer("reject-payment");
    await submitProfileAndCase(buyer.buyer.id, null);
    const caseId = await buyerCaseId(buyer.buyer.id);
    await staffTransitionBuyerCase(sales, caseId, { status: "APPROVED_TO_PROCEED", reason: "Approved without a chosen unit" });
    await expect(staffTransitionBuyerCase(sales, caseId, { status: "RESERVATION_IN_PROGRESS" })).rejects.toMatchObject({ status: 422 });
    await updateBuyerCaseSettings(sales, caseId, { paymentEvidenceEnabled: true });
    await ensureUnitAvailable();
    await updateBuyerCaseForBuyer(buyer.buyer.id, { residenceId: testUnitId });
    await staffTransitionBuyerCase(sales, caseId, { status: "RESERVATION_IN_PROGRESS" });

    const evidence = await submitPaymentEvidence(buyer.buyer.id, caseId, { amountUsd: 25000, receiptReference: "TX-BAD" });
    await expect(reviewBuyerPayment(sales, evidence.payment.id, { action: "REJECT" })).rejects.toThrow(/Explain why/);
    const rejected = await reviewBuyerPayment(sales, evidence.payment.id, {
      action: "REJECT",
      reason: "Receipt is unreadable. Send a clear copy.",
    });
    expect(rejected.status).toBe("REJECTED");
    const paymentRow = await prisma.buyerPayment.findUniqueOrThrow({ where: { id: evidence.payment.id } });
    trackedEntityIds.add(paymentRow.id);
    expect(paymentRow.reviewNote).toContain("unreadable");
    const afterReject = await prisma.buyerReservation.findUniqueOrThrow({ where: { id: caseId } });
    expect(afterReject.status).toBe("MORE_INFO_NEEDED");
    expect(afterReject.confirmedAmountUsd).toBe(0);
    expect(afterReject.decisionReason).toContain("Receipt is unreadable");
    const rejectAudit = await prisma.auditLog.findFirst({
      where: { entityType: "BuyerPayment", entityId: paymentRow.id, action: "REJECT" },
    });
    expect(rejectAudit?.actorId).toBe(sales.id);
  });
});

describe("document requests, review, rejection, closure, search and templates", () => {
  it("handles request upload, staff review, more information, rejection, closure, pagination and requirement templates", async () => {
    const buyer = await createVerifiedBuyer("docs");
    await submitProfileAndCase(buyer.buyer.id, null);
    const caseId = await buyerCaseId(buyer.buyer.id);
    const identity = await prisma.buyerDocumentRequirement.findFirstOrThrow({ where: { key: "identity-document" } });
    expect(identity.maxSizeMb).toBeGreaterThan(0);

    const request = await createDocumentRequest(sales, caseId, { requirementId: identity.id, staffNote: "Clearest page first" });
    trackedEntityIds.add(request.id);
    const caseAfterRequest = await getBuyerCaseForBuyer(buyer.buyer.id, caseId);
    expect(caseAfterRequest.status).toBe("DOCUMENTS_REQUESTED");
    expect(caseAfterRequest.documentRequests[0]).toMatchObject({ title: identity.title, status: "REQUESTED" });
    expect(caseAfterRequest.documentRequests[0].allowedFormats).toEqual(identity.allowedFormats);

    vi.mocked(requireBuyerActor).mockResolvedValue(buyerActorFor(buyer.buyer));
    const uploadForm = new FormData();
    uploadForm.set("requestId", request.id);
    uploadForm.set("file", new File([new Uint8Array(PDF_BYTES)], "identity.pdf", { type: "application/pdf" }));
    const uploadResponse = await documentsPOST(
      new Request("http://localhost:3000/api/account/documents", { method: "POST", headers: { host: "localhost:3000" }, body: uploadForm })
    );
    expect(uploadResponse.status).toBe(201);
    const uploadJson = (await uploadResponse.json()) as { document: { id: string } };
    const firstDocId = uploadJson.document.id;
    trackedEntityIds.add(firstDocId);
    let buyerView = await getBuyerCaseForBuyer(buyer.buyer.id, caseId);
    expect(buyerView.status).toBe("AWAITING_REVIEW");
    expect(buyerView.documentRequests[0].status).toBe("SUBMITTED");
    expect(buyerView.documents[0].status).toBe("PENDING_REVIEW");

    // Queue filters find the case; pagination returns page metadata.
    const reviewQueue = await listBuyerCasesForAdmin(sales, { q: buyer.email, queue: "review", pageSize: 5 });
    expect(reviewQueue.cases.some((item) => item.id === caseId)).toBe(true);
    expect(reviewQueue.total).toBeGreaterThanOrEqual(1);
    const documentQueue = await listBuyerCasesForAdmin(sales, { q: buyer.email, queue: "documents", pageSize: 1, page: 1 });
    expect(documentQueue.cases.some((item) => item.id === caseId)).toBe(true);
    expect(documentQueue.pageSize).toBe(1);
    expect(documentQueue.totalPages).toBeGreaterThanOrEqual(1);

    const needsAction = await reviewBuyerDocument(sales, firstDocId, { status: "NEEDS_ACTION", note: "Photo is blurry" });
    expect(needsAction.status).toBe("NEEDS_ACTION");
    buyerView = await getBuyerCaseForBuyer(buyer.buyer.id, caseId);
    expect(buyerView.documents[0].reviewNote).toBe("Photo is blurry");
    expect(buyerView.documentRequests[0].status).toBe("NEEDS_ACTION");

    const reuploadForm = new FormData();
    reuploadForm.set("requestId", request.id);
    reuploadForm.set("file", new File([new Uint8Array(PDF_BYTES)], "identity-clear.pdf", { type: "application/pdf" }));
    const reupload = await documentsPOST(
      new Request("http://localhost:3000/api/account/documents", { method: "POST", headers: { host: "localhost:3000" }, body: reuploadForm })
    );
    expect(reupload.status).toBe(201);
    const secondDocId = ((await reupload.json()) as { document: { id: string } }).document.id;
    trackedEntityIds.add(secondDocId);
    const approved = await reviewBuyerDocument(sales, secondDocId, { status: "APPROVED", note: "Readable copy received" });
    expect(approved.status).toBe("APPROVED");
    const reviewAudit = await prisma.auditLog.findFirst({
      where: { entityType: "BuyerDocument", entityId: secondDocId, action: "APPROVE" },
    });
    expect(reviewAudit?.actorId).toBe(sales.id);

    const moreInfo = await staffTransitionBuyerCase(sales, caseId, {
      status: "MORE_INFO_NEEDED",
      reason: "Confirm your current residential address.",
    });
    expect(moreInfo.status).toBe("MORE_INFO_NEEDED");
    const responded = await respondToBuyerCase(buyer.buyer.id, caseId, { body: "I live at KG 5 Ave, Kigali." });
    expect(responded.status).toBe("SUBMITTED");
    buyerView = await getBuyerCaseForBuyer(buyer.buyer.id, caseId);
    expect(buyerView.notes.some((note) => note.body.includes("KG 5 Ave") && note.authorBuyer)).toBe(true);

    const rejected = await staffTransitionBuyerCase(sales, caseId, { status: "REJECTED", reason: "Eligibility check not met." });
    expect(rejected.status).toBe("REJECTED");
    const rejectedView = await getBuyerCaseForBuyer(buyer.buyer.id, caseId);
    expect(rejectedView.decisionReason).toBe("Eligibility check not met.");
    await expect(respondToBuyerCase(buyer.buyer.id, caseId, { body: "Late reply" })).rejects.toMatchObject({ status: 409 });
    await expect(createDocumentRequest(sales, caseId, { requirementId: identity.id })).rejects.toMatchObject({ status: 409 });
    const closed = await staffTransitionBuyerCase(sales, caseId, { status: "CLOSED", reason: "Case closed after rejection." });
    expect(closed.status).toBe("CLOSED");
    await expect(staffTransitionBuyerCase(sales, caseId, { status: "AWAITING_REVIEW" })).rejects.toMatchObject({ status: 409 });

    // Requirement template CRUD and file limits.
    const key = `test-req-${randomUUID().slice(0, 8)}`;
    const created = await createDocumentRequirement(admin, {
      key,
      type: "OTHER",
      title: "Test requirement",
      reason: "Needed for test coverage",
      allowedFormats: ["pdf"],
      maxSizeMb: 5,
      sortOrder: 50,
    });
    trackedRequirementIds.add(created.id);
    expect((await listDocumentRequirements(true)).some((item) => item.id === created.id)).toBe(true);
    const updatedReq = await updateDocumentRequirement(admin, created.id, { maxSizeMb: 7, isActive: false });
    expect(updatedReq.maxSizeMb).toBe(7);
    expect(updatedReq.isActive).toBe(false);
    await expect(createDocumentRequest(admin, caseId, { requirementId: created.id })).rejects.toMatchObject({ status: 422 });
    const deleted = await deleteDocumentRequirement(admin, created.id);
    expect(deleted.id).toBe(created.id);
    expect((await listDocumentRequirements(true)).some((item) => item.id === created.id)).toBe(false);
  });
});

describe("production configuration fails closed", () => {
  it("blocks registration, sign-in and uploads when required production settings are missing", async () => {
    const buyer = await createVerifiedBuyer("config");
    const email = `cfg-${randomUUID()}@example.test`;

    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", "");
    vi.stubEnv("VERCEL_BLOB_PRIVATE_READ_WRITE_TOKEN", "");
    vi.stubEnv("VERCEL_BLOB_PUBLIC_READ_WRITE_TOKEN", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("APP_BASE_URL", "");

    const config = getBuyerPortalConfig();
    expect(config.ready).toBe(false);
    expect(config.mode).toBe("production");
    const issueText = config.issues.join(" ");
    expect(issueText).toMatch(/RESEND_API_KEY/);
    expect(issueText).toMatch(/EMAIL_FROM/);
    expect(issueText).toMatch(/VERCEL_BLOB_PRIVATE_READ_WRITE_TOKEN/);
    expect(issueText).toMatch(/VERCEL_BLOB_PUBLIC_READ_WRITE_TOKEN/);
    expect(issueText).toMatch(/UPSTASH_REDIS_REST_URL/);
    expect(issueText).toMatch(/APP_BASE_URL/);

    await expect(
      registerBuyer({ name: "Blocked Buyer", email, password: TEST_PASSWORD }, {})
    ).rejects.toMatchObject({ status: 503 });
    expect(await prisma.buyerAccount.findUnique({ where: { email } })).toBeNull();

    expect(await authenticateBuyer({ email: buyer.email, password: TEST_PASSWORD })).toBeNull();

    vi.mocked(requireBuyerActor).mockResolvedValue(buyerActorFor(buyer.buyer));
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.stubEnv("EMAIL_FROM", "portal@example.test");
    vi.stubEnv("APP_BASE_URL", "https://mirai.example");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-redis-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify([{ result: 1 }, { result: 1 }, { result: 60_000 }]), { status: 200 })
      )
    );
    const form = new FormData();
    form.set("type", "IDENTITY");
    form.set("file", new File([new Uint8Array(PDF_BYTES)], "id.pdf", { type: "application/pdf" }));
    const uploadResponse = await documentsPOST(
      new Request("http://localhost:3000/api/account/documents", { method: "POST", headers: { host: "localhost:3000" }, body: form })
    );
    expect(uploadResponse.status).toBe(503);
    const uploadError = (await uploadResponse.json()) as { error: string };
    expect(uploadError.error).toMatch(/VERCEL_BLOB_PRIVATE_READ_WRITE_TOKEN/);
  });
});
