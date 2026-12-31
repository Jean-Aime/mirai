import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { PDFDocument } from "@cantoo/pdf-lib";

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
import * as emailModule from "@/lib/email";
import { resetMemoryRateLimits } from "@/lib/rate-limit";
import { getBuyerSessionActor, requireActor, requireBuyerActor, type BuyerActor } from "@/lib/authz";
import { requireBuyerPageActor } from "@/lib/buyer-page-auth";
import type { Actor } from "@/lib/types";
import { getBuyerPortalConfig } from "@/lib/buyer-config";
import { KYC_DOCUMENT_FORMATS, validateDocumentUpload } from "@/lib/buyer-file-validation";
import { decryptBuyerDocument } from "@/lib/buyer-security";
import { readBuyerDocument, storeBuyerDocument } from "@/lib/buyer-document-storage";
import { authenticateBuyer } from "@/lib/services/buyer-auth";
import {
  registerBuyer,
  verifyBuyerEmail,
} from "@/lib/services/buyer-account";
import {
  acceptLegalDocuments,
  addCaseNote,
  createAgreementTemplateDraft,
  changeCommitmentResidence,
  createLegalReviewReminder,
  deleteLegalDocument,
  deleteBuyerAccountAndData,
  generateCommitmentLetter,
  getAgreementPreviewForBuyer,
  getBuyerCaseForAdmin,
  getBuyerCaseForBuyer,
  getBuyerPortalOverview,
  getLatestCommitmentLetterForBuyer,
  getLegalAcknowledgementState,
  getOwnedDocumentVerification,
  listAgreementTemplatesForAdmin,
  listBuyerCasesForAdmin,
  listLegalDocumentsForAdmin,
  publishAgreementTemplate,
  resubmitForReview,
  reviewKycDocument,
  reviewPaymentProof,
  sendCommitmentCode,
  signReservationAgreement,
  skipKyc,
  staffTransitionBuyerCase,
  updateBuyerCaseSettings,
  uploadKycDocument,
  uploadLegalDocument,
  uploadPaymentProof,
} from "@/lib/services/buyer-portal";
import {
  assertLetterConfigured,
  assertLetterGenerationAllowed,
  getProgramReadiness,
  getProgramSettings,
  saveProgramSettings,
} from "@/lib/buyer-program";
import { updateResidence } from "@/lib/services/residences";
import { POST as registerPOST } from "@/app/api/account/register/route";
import { GET as buyerDownloadGET } from "@/app/api/account/documents/[id]/download/route";
import { GET as adminDownloadGET } from "@/app/api/admin/buyer-documents/[id]/download/route";
import { POST as legalReminderPOST } from "@/app/api/admin/buyer-cases/[id]/legal-reminder/route";

const TEST_PASSWORD = "StrongPass123!";
const PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n");
const SIG_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const TEST_TEMPLATE =
  "RESERVATION AGREEMENT\n\nCompany: {{COMPANY_NAME}} ({{COMPANY_REGISTRATION}}), {{COMPANY_ADDRESS}}.\nBuyer: {{BUYER_NAME}}, {{BUYER_EMAIL}}, {{BUYER_COUNTRY}}, ID: {{BUYER_ID_DETAILS}}.\nResidence: {{RESIDENCE_ID}} — {{RESIDENCE_DESCRIPTION}} ({{RESIDENCE_VIEW}}).\nCommitted Amount: USD {{COMMITTED_AMOUNT}}.\nDate: {{AGREEMENT_DATE}}.\nSignatory: {{COMPANY_SIGNATORY_NAME}}, {{COMPANY_SIGNATORY_TITLE}}.";

let admin: Actor;
let sales: Actor;
let editor: Actor;
let viewer: Actor;
let testUnitId: string;
let testUnitId2: string;
let originalSettings: Awaited<ReturnType<typeof getProgramSettings>> | null = null;
const createdBuyerIds: string[] = [];
const trackedEntityIds = new Set<string>();
const trackedLegalDocumentIds: string[] = [];
const trackedTemplateIds: string[] = [];
let originalTemplateStates: { id: string; status: string }[] = [];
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

async function removeDocFile(privateKey: string | null | undefined) {
  if (privateKey && /^[a-f0-9-]{36}$/i.test(privateKey)) {
    const file = path.join(process.cwd(), ".private", "buyer-documents", `${privateKey}.enc`);
    await fs.unlink(file).catch(() => undefined);
  }
}

async function cleanupTestBuyer(buyerId: string) {
  const cases = await prisma.buyerReservation.findMany({
    where: { buyerId },
    select: {
      id: true,
      documents: { select: { id: true, privateKey: true } },
      payments: { select: { id: true } },
      notes: { select: { id: true } },
      statusHistory: { select: { id: true } },
    },
  });
  const caseIds = cases.map((item) => item.id);
  await prisma.buyerLegalAcknowledgement.deleteMany({
    where: { OR: [{ buyerId }, ...(caseIds.length > 0 ? [{ reservationId: { in: caseIds } }] : [])] },
  });
  for (const item of cases) {
    trackedEntityIds.add(item.id);
    for (const document of item.documents) {
      trackedEntityIds.add(document.id);
      await removeDocFile(document.privateKey);
    }
    for (const payment of item.payments) trackedEntityIds.add(payment.id);
    for (const note of item.notes) trackedEntityIds.add(note.id);
    for (const history of item.statusHistory) trackedEntityIds.add(history.id);
  }
  const legalDocs = await prisma.buyerLegalDocument.findMany({ select: { id: true, privateKey: true } });
  for (const document of legalDocs) {
    await removeDocFile(document.privateKey);
  }

  await prisma.buyerPayment.deleteMany({ where: { reservationId: { in: caseIds } } });
  await prisma.buyerDocument.deleteMany({ where: { buyerId } });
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

function programInput(overrides: Record<string, unknown> = {}) {
  return {
    companyName: "MIRAI Golf View Apartment",
    companyRegistration: "RW-TEST-REG-001",
    companyAddress: "36 KG 2 Ave, Kigali, Rwanda",
    companyContact: "sales@mirai.test",
    companySignatoryName: "A. Signatory",
    companySignatoryTitle: "Director",
    companySealText: "MIRAI company seal",
    instrumentDescription: "Reservation of the selected MIRAI residence",
    purposeOfFunds: "Payment for the selected residence under the Reservation Agreement",
    bankBeneficiaryName: "MIRAI Golf View Apartment",
    bankName: "Test Bank PLC",
    bankAccountNumber: "RW00TEST1234567890",
    bankSwiftCode: "TESTRWRW",
    bankRoutingNumber: "021000021",
    bankReferenceMemo: "",
    agreementTemplate: TEST_TEMPLATE,
    kycRequiredBeforeApproval: true,
    legalReviewComplete: false,
    legalReackPolicy: "ON_UPDATE",
    ...overrides,
  };
}

async function configureProgram(overrides: Record<string, unknown> = {}) {
  return saveProgramSettings(admin, programInput(overrides));
}

async function registerRaw(label: string, residenceId: string) {
  const email = `bp-${label}-${randomUUID()}@example.test`.toLowerCase();
  const payload = {
    firstName: "Portal",
    lastName: `Test ${label}`,
    email,
    phone: "+250 788 000 000",
    country: "Rwanda",
    password: TEST_PASSWORD,
    confirmPassword: TEST_PASSWORD,
    residenceId,
    source: "YOUTUBE",
    sourceOther: "",
  };
  const registered = await registerBuyer(payload, { ip: "127.0.0.1", baseUrl: "http://localhost:3000" });
  const buyer = await prisma.buyerAccount.findUniqueOrThrow({ where: { email } });
  createdBuyerIds.push(buyer.id);
  return { email, payload, registered, buyer };
}

async function createVerifiedBuyer(label: string, residenceId = testUnitId) {
  const raw = await registerRaw(label, residenceId);
  if (!raw.registered.devVerifyUrl) throw new Error("Development verification link was not returned.");
  const token = new URL(raw.registered.devVerifyUrl).searchParams.get("token");
  if (!token) throw new Error("Verification token missing.");
  await verifyBuyerEmail(token, { ip: "127.0.0.1", baseUrl: "http://localhost:3000" });
  const buyer = await prisma.buyerAccount.findUniqueOrThrow({ where: { email: raw.email } });
  return { buyer, email: raw.email, password: TEST_PASSWORD };
}

async function makeUnitAvailable(id: string, priceUsd: number) {
  await prisma.residence.update({ where: { id }, data: { status: "AVAILABLE", priceUsd } });
}

async function futureDate(days = 7) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

beforeAll(async () => {
  assertLocalTestDatabase();
  admin = await actorFor("admin@mirai.com");
  sales = await actorFor("sales@almasiresidence.com");
  editor = await actorFor("content@almasiresidence.com");
  viewer = await actorFor("viewer@almasiresidence.com");
  const existingSettings = await prisma.buyerPortalSettings.findUnique({ where: { id: "default" } });
  originalSettings = existingSettings;
  originalTemplateStates = await prisma.buyerAgreementTemplate.findMany({
    select: { id: true, status: true },
  });
  const suffix = randomUUID().replace(/-/g, "").slice(0, 5).toUpperCase();
  testUnitId = `ZP${suffix}A`;
  testUnitId2 = `ZP${suffix}B`;
  for (const [id, price] of [
    [testUnitId, 200000],
    [testUnitId2, 225000],
  ] as const) {
    await prisma.residence.create({
      data: {
        id,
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
        priceUsd: price,
        meshNodeName: `Unit_${id}`,
        sortOrder: 998,
      },
    });
    await prisma.auditLog.deleteMany({ where: { entityType: "Residence", entityId: id } });
  }
});

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("FRONTEND_ONLY", "");
  resetMemoryRateLimits();
  vi.mocked(requireActor).mockReset();
  vi.mocked(requireBuyerActor).mockReset();
  vi.mocked(getBuyerSessionActor).mockReset();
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
  const deletionTestInvitations = await prisma.buyerInvitation.findMany({
    where: { enquiry: { sourcePath: "/buyer-portal-test" } },
    select: { id: true },
  });
  await prisma.buyerInvitation.deleteMany({
    where: { id: { in: deletionTestInvitations.map((item) => item.id) } },
  });
  await prisma.enquiry.deleteMany({ where: { sourcePath: "/buyer-portal-test" } });
  if (trackedLegalDocumentIds.length > 0) {
    await prisma.auditLog.deleteMany({
      where: { entityId: { in: trackedLegalDocumentIds } },
    });
    await prisma.buyerLegalAcknowledgement.deleteMany({
      where: { legalDocumentId: { in: trackedLegalDocumentIds } },
    });
    await prisma.buyerLegalDocument.deleteMany({ where: { id: { in: trackedLegalDocumentIds } } });
  }
  // Remove legal uploads created by this suite even if not tracked by id.
  const testLegalDocs = await prisma.buyerLegalDocument.findMany({
    where: { title: { startsWith: "BP test legal" } },
    select: { id: true },
  });
  if (testLegalDocs.length > 0) {
    const ids = testLegalDocs.map((item) => item.id);
    await prisma.buyerLegalAcknowledgement.deleteMany({ where: { legalDocumentId: { in: ids } } });
    await prisma.auditLog.deleteMany({ where: { entityId: { in: ids } } });
    await prisma.buyerLegalDocument.deleteMany({ where: { id: { in: ids } } });
  }
  for (const templateId of trackedTemplateIds) {
    await prisma.auditLog.deleteMany({ where: { entityId: templateId } });
    await prisma.buyerAgreementTemplate.deleteMany({ where: { id: templateId } });
  }
  for (const state of originalTemplateStates) {
    await prisma.buyerAgreementTemplate.updateMany({
      where: { id: state.id },
      data: { status: state.status },
    });
  }
  if (trackedEntityIds.size > 0) {
    await prisma.auditLog.deleteMany({ where: { entityId: { in: Array.from(trackedEntityIds) } } });
  }
  await prisma.buyerReservation.deleteMany({ where: { residenceId: { in: [testUnitId, testUnitId2] } } });
  await prisma.residence.deleteMany({ where: { id: { in: [testUnitId, testUnitId2] } } });
  await prisma.auditLog.deleteMany({ where: { entityType: "Residence", entityId: { in: [testUnitId, testUnitId2] } } });

  if (originalSettings) {
    const { id: _id, updatedAt: _updatedAt, updatedById: _updatedById, ...restore } = originalSettings;
    await prisma.buyerPortalSettings.update({ where: { id: "default" }, data: restore });
  } else {
    await prisma.buyerPortalSettings.deleteMany({ where: { id: "default" } });
  }
  await prisma.$disconnect();
});

describe("registration, email link verification and Buyer ID", () => {
  it("redirects signed-out buyer pages to the sign-in page", async () => {
    vi.mocked(getBuyerSessionActor).mockResolvedValue(null);
    await expect(requireBuyerPageActor()).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT"),
    });
  });

  it("registers through the API, verifies by emailed link, creates the commitment and emails a Buyer ID", async () => {
    await configureProgram();
    await makeUnitAvailable(testUnitId, 200000);

    const email = `bp-register-${randomUUID()}@example.test`.toLowerCase();
    const response = await registerPOST(
      new Request("http://localhost:3000/api/account/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          host: "localhost:3000",
          "x-forwarded-for": "198.51.100.10",
        },
        body: JSON.stringify({
          firstName: "New",
          lastName: "Portal Buyer",
          email,
          phone: "+250 788 111 222",
          country: "Rwanda",
          residenceId: testUnitId,
          source: "YOUTUBE",
          sourceOther: "",
          password: TEST_PASSWORD,
          confirmPassword: TEST_PASSWORD,
        }),
      })
    );
    expect(response.status).toBe(201);
    const result = (await response.json()) as { message: string; devVerifyUrl?: string };
    expect(result.message).toMatch(/verification link/i);
    expect(result.devVerifyUrl).toContain("/account/verify-email?token=");

    const buyer = await prisma.buyerAccount.findUniqueOrThrow({ where: { email } });
    createdBuyerIds.push(buyer.id);
    expect(buyer.emailVerifiedAt).toBeNull();
    expect(buyer.buyerCode).toBeNull();
    expect(buyer.firstName).toBe("New");
    expect(buyer.lastName).toBe("Portal Buyer");
    const registeredCase = await prisma.buyerReservation.findFirstOrThrow({ where: { buyerId: buyer.id } });
    trackedEntityIds.add(registeredCase.id);
    expect(registeredCase.status).toBe("REGISTERED");
    expect(registeredCase.residenceId).toBe(testUnitId);
    expect(registeredCase.priceUsd).toBe(200000);
    expect(await authenticateBuyer({ email, password: TEST_PASSWORD })).toBeNull();

    const token = new URL(result.devVerifyUrl!).searchParams.get("token")!;
    const verifyResponse = await verifyBuyerEmail(token, { ip: "127.0.0.1", baseUrl: "http://localhost:3000" });
    expect(verifyResponse.message).toMatch(/verified/i);
    // One-time token.
    await expect(verifyBuyerEmail(token, { ip: "127.0.0.1", baseUrl: "http://localhost:3000" })).rejects.toMatchObject({ status: 410 });

    const verified = await prisma.buyerAccount.findUniqueOrThrow({ where: { email } });
    expect(verified.emailVerifiedAt).not.toBeNull();
    expect(verified.buyerCode).toMatch(/^[A-Z0-9]{8}$/);
    const caseAfterVerify = await prisma.buyerReservation.findUniqueOrThrow({ where: { id: registeredCase.id } });
    expect(caseAfterVerify.status).toBe("PLEDGE_CREATED");
    expect(await authenticateBuyer({ email, password: TEST_PASSWORD })).toMatchObject({
      id: buyer.id,
      accountType: "BUYER",
      buyerEmailVerified: true,
    });

    // Unknown tokens fail closed; resending for an already-verified account never reveals account existence.
    await expect(verifyBuyerEmail("A".repeat(43), { baseUrl: "http://localhost:3000" })).rejects.toMatchObject({ status: 410 });
  });
});

describe("document validation and private storage rules", () => {
  it("validates size, extension, declared type, file signature and HEIC images", () => {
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

    const heicBytes = Buffer.concat([
      Buffer.from([0x00, 0x00, 0x00, 0x18]),
      Buffer.from("ftypheic"),
      Buffer.from([0x00, 0x00, 0x00, 0x00]),
      Buffer.from("mif1heic"),
    ]);
    expect(
      validateDocumentUpload({ bytes: heicBytes, filename: "passport.heic", allowedFormats: [...KYC_DOCUMENT_FORMATS] }).format
    ).toBe("heic");
    expect(
      validateDocumentUpload({ bytes: heicBytes, filename: "passport.heic", declaredMime: "image/heic", allowedFormats: [...KYC_DOCUMENT_FORMATS] }).mime
    ).toBe("image/heic");
    expect(() => validateDocumentUpload({ bytes: heicBytes, filename: "passport.heic" })).toThrow(/Allowed formats/);

    expect(() => validateDocumentUpload({ bytes: Buffer.from("<html>not a pdf</html>"), filename: "id.pdf" })).toThrow(/valid PDF/);
    expect(() => validateDocumentUpload({ bytes: PDF_BYTES, filename: "id.png" })).toThrow(/extension does not match/);
    expect(() => validateDocumentUpload({ bytes: PDF_BYTES, filename: "id.pdf", declaredMime: "image/png" })).toThrow(/type does not match/);
    expect(() => validateDocumentUpload({ bytes: PDF_BYTES, filename: "id.pdf", allowedFormats: ["png"] })).toThrow(/Allowed formats/);
    expect(() => validateDocumentUpload({ bytes: Buffer.alloc(1024 * 1024 + 1), filename: "big.pdf", maxSizeMb: 1 })).toThrow(/1 MB or smaller/);
    expect(() => validateDocumentUpload({ bytes: PDF_BYTES, filename: "no-extension" })).toThrow(/extension/);
  });
});

describe("nine-stage commitment flow, KYC, e-signature, letter, payment and final PDFs", () => {
  it("runs registration to completion with ownership checks, RBAC, DRAFT markings and password-protected final PDFs", async () => {
    await configureProgram();
    await makeUnitAvailable(testUnitId, 200000);
    await makeUnitAvailable(testUnitId2, 225000);

    // Staff publish a legal document (PDF only).
    const legalDoc = await uploadLegalDocument(
      admin,
      { bytes: PDF_BYTES, filename: "legal-documents-pack.pdf", declaredMime: "application/pdf" },
      { title: "BP test legal documents pack", description: "For local test", sortOrder: 1, isActive: true },
      { ip: "203.0.113.7" }
    );
    trackedLegalDocumentIds.push(legalDoc.id);
    expect((await listLegalDocumentsForAdmin(admin)).some((item) => item.id === legalDoc.id)).toBe(true);
    await expect(
      uploadLegalDocument(viewer, { bytes: PDF_BYTES, filename: "x.pdf" }, { title: "Not allowed upload" })
    ).rejects.toMatchObject({ status: 403 });

    const buyer = await createVerifiedBuyer("flow");
    const buyerId = buyer.buyer.id;
    const caseId = (await getBuyerPortalOverview(buyerId)).currentCase!.id;
    trackedEntityIds.add(caseId);
    expect((await getBuyerCaseForBuyer(buyerId, caseId)).status).toBe("PLEDGE_CREATED");

    const foreign = await createVerifiedBuyer("foreign", testUnitId2);
    await expect(getBuyerCaseForBuyer(foreign.buyer.id, caseId)).rejects.toMatchObject({ status: 404 });

    // Stage 3: legal documents read.
    const legal = await acceptLegalDocuments(buyerId, { ip: "127.0.0.1" });
    expect(legal.status).toBe("LEGAL_READ");
    expect((await prisma.buyerReservation.findUniqueOrThrow({ where: { id: caseId } })).legalAcceptedAt).not.toBeNull();

    // Stage 4: KYC upload through the multipart route (PDF/Passport).
    vi.mocked(requireBuyerActor).mockResolvedValue(buyerActorFor(buyer.buyer));
    const kycForm = new FormData();
    kycForm.set("documentType", "Passport");
    kycForm.set("file", new File([new Uint8Array(PDF_BYTES)], "passport.pdf", { type: "application/pdf" }));
    const { POST: kycPOST } = await import("@/app/api/account/kyc/route");
    const kycResponse = await kycPOST(
      new Request("http://localhost:3000/api/account/kyc", {
        method: "POST",
        headers: { host: "localhost:3000", "x-forwarded-for": "198.51.100.20" },
        body: kycForm,
      })
    );
    expect(kycResponse.status).toBe(201);
    const kycJson = (await kycResponse.json()) as {
      document: { id: string; type: string; status: string; reservationId: string | null };
      status: string;
    };
    expect(kycJson.status).toBe("KYC_COMPLETED");
    expect(kycJson.document).toMatchObject({ type: "KYC", status: "PENDING_REVIEW", reservationId: caseId });
    const kycDocId = kycJson.document.id;
    trackedEntityIds.add(kycDocId);
    const storedKyc = await prisma.buyerDocument.findUniqueOrThrow({ where: { id: kycDocId } });
    expect(storedKyc.privateKey).not.toContain("/uploads/");
    const encrypted = await readBuyerDocument(storedKyc.privateKey!);
    expect(encrypted.subarray(0, 4).toString("ascii")).toBe("MRD1");
    expect(encrypted.equals(PDF_BYTES)).toBe(false);
    expect(decryptBuyerDocument(encrypted).equals(PDF_BYTES)).toBe(true);

    // Invalid KYC file is rejected without creating a row.
    const badForm = new FormData();
    badForm.set("documentType", "Passport");
    badForm.set("file", new File([new Uint8Array(Buffer.from("<script>alert(1)</script>"))], "fake.pdf", { type: "application/pdf" }));
    const badResponse = await kycPOST(
      new Request("http://localhost:3000/api/account/kyc", { method: "POST", headers: { host: "localhost:3000" }, body: badForm })
    );
    expect(badResponse.status).toBe(422);

    // Another buyer cannot download or verify this KYC document.
    vi.mocked(requireBuyerActor).mockResolvedValue(buyerActorFor(foreign.buyer));
    const foreignDownload = await buyerDownloadGET(
      new Request(`http://localhost:3000/api/account/documents/${kycDocId}/download`),
      { params: Promise.resolve({ id: kycDocId }) }
    );
    expect(foreignDownload.status).toBe(404);
    await expect(getOwnedDocumentVerification(foreign.buyer.id, kycDocId)).rejects.toMatchObject({ status: 404 });

    // Stage 5: draw and submit the signature on screen.
    const signed = await signReservationAgreement(
      buyerId,
      { firstName: "Portal", lastName: "Test flow", signature: SIG_PNG_DATA_URL, agreed: true },
      { ip: "127.0.0.1" }
    );
    expect(signed.status).toBe("AWAITING_REVIEW");
    expect(signed.document).toMatchObject({ type: "SIGNED_AGREEMENT", status: "PENDING_REVIEW" });
    const signedDocId = signed.document.id;
    trackedEntityIds.add(signedDocId);
    expect(signed.message).toMatch(/Awaiting review/i);
    let buyerView = await getBuyerCaseForBuyer(buyerId, caseId);
    expect(buyerView.status).toBe("AWAITING_REVIEW");
    expect(buyerView.agreementSnapshot).toContain("MIRAI Golf View Apartment");
    expect(buyerView.agreementSnapshot).toContain("200,000.00");
    expect(buyerView.agreementSignerName).toBe("Portal Test flow");
    expect(buyerView.legalAcceptedAt).not.toBeNull();
    expect(buyerView.kycCompletedAt).not.toBeNull();

    // Staff RBAC and KYC-before-approval guard.
    await expect(staffTransitionBuyerCase(editor, caseId, { status: "APPROVED" })).rejects.toMatchObject({ status: 403 });
    await expect(listBuyerCasesForAdmin(viewer, {})).rejects.toMatchObject({ status: 403 });
    await expect(getBuyerCaseForAdmin(viewer, caseId)).rejects.toMatchObject({ status: 403 });
    await expect(reviewKycDocument(viewer, kycDocId, { status: "APPROVED" })).rejects.toMatchObject({ status: 403 });
    await expect(reviewPaymentProof(viewer, caseId, { action: "CONFIRM" })).rejects.toMatchObject({ status: 403 });
    await expect(staffTransitionBuyerCase(sales, caseId, { status: "APPROVED" })).rejects.toMatchObject({ status: 422 });

    // Stage 6-7: staff approve KYC, then approve the commitment (amount + residence lock).
    const approvedKyc = await reviewKycDocument(sales, kycDocId, { status: "APPROVED", note: "Clear passport copy" }, { ip: "203.0.113.5" });
    expect(approvedKyc.status).toBe("APPROVED");
    const kycAudit = await prisma.auditLog.findFirst({
      where: { entityType: "BuyerDocument", entityId: kycDocId, action: "APPROVE" },
    });
    expect(kycAudit?.actorId).toBe(sales.id);

    const approved = await staffTransitionBuyerCase(
      sales,
      caseId,
      { status: "APPROVED", reason: "Documents and agreement checked" },
      { ip: "203.0.113.5" }
    );
    expect(approved.status).toBe("APPROVED");
    expect((await prisma.residence.findUniqueOrThrow({ where: { id: testUnitId } })).status).toBe("RESERVED");
    expect((await prisma.buyerReservation.findUniqueOrThrow({ where: { id: caseId } })).confirmedAmountUsd).toBe(0);
    await expect(updateResidence(admin, testUnitId, { status: "AVAILABLE" })).rejects.toMatchObject({ status: 409 });
    await expect(changeCommitmentResidence(buyerId, { residenceId: testUnitId2 })).rejects.toMatchObject({ status: 409 });

    // Queue filters find the approved application; staff detail exposes the Buyer ID and legal acknowledgements.
    const approvedQueue = await listBuyerCasesForAdmin(sales, { q: buyer.email, queue: "approved" });
    expect(approvedQueue.cases.some((item) => item.id === caseId)).toBe(true);
    const byBuyerId = await listBuyerCasesForAdmin(sales, { q: buyer.buyer.buyerCode!, queue: "approved" });
    expect(byBuyerId.cases.some((item) => item.id === caseId)).toBe(true);
    const adminDetail = await getBuyerCaseForAdmin(sales, caseId);
    expect(adminDetail.buyer.buyerCode).toBe(buyer.buyer.buyerCode);
    expect(adminDetail.legalAcknowledgements.some((ack) => ack.documentVersion === 1)).toBe(true);
    expect(adminDetail.agreementStatus).toBe("SIGNED");
    expect(adminDetail.agreementSnapshot).toContain("200,000.00");

    // Stages 9-10: verification code and 2-page DRAFT commitment letter.
    const codeResult = await sendCommitmentCode(buyerId, { ip: "127.0.0.1" });
    const code = codeResult.devCode;
    expect(code).toMatch(/^\d{6}$/);
    const fundingDate = await futureDate(7);
    const letterPayload = {
      code: "000000",
      firstName: "Portal",
      lastName: "Test flow",
      nationality: "Rwanda",
      documentType: "Passport" as const,
      idNumber: "PP1234567",
      expectedFundingDate: fundingDate,
      signature: SIG_PNG_DATA_URL,
    };
    await expect(
      generateCommitmentLetter(buyerId, { ...letterPayload, code: code === "000000" ? "111111" : "000000" })
    ).rejects.toMatchObject({ status: 410 });
    const letter = await generateCommitmentLetter(buyerId, { ...letterPayload, code }, { ip: "127.0.0.1" });
    expect(letter.reference).toMatch(/^MCC-[A-F0-9]{8}$/);
    expect(letter.draft).toBe(true);
    // The same 6-digit code cannot be reused.
    await expect(generateCommitmentLetter(buyerId, { ...letterPayload, code })).rejects.toMatchObject({ status: 410 });
    const letterPdf = await getLatestCommitmentLetterForBuyer(buyerId);
    expect(letterPdf.fileName).toContain(letter.reference);
    expect(letterPdf.content.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const parsedLetter = await PDFDocument.load(letterPdf.content);
    expect(parsedLetter.getPageCount()).toBe(2);
    const caseAfterLetter = await prisma.buyerReservation.findUniqueOrThrow({ where: { id: caseId } });
    expect(caseAfterLetter.commitmentLetterReference).toBe(letter.reference);
    expect(caseAfterLetter.commitmentLetterGeneratedAt).not.toBeNull();
    const snapshot = caseAfterLetter.commitmentLetter as {
      draft: boolean;
      reference: string;
      bank: { bankName: string; accountNumber: string; swiftCode: string };
      investor: { fullName: string; documentType: string; idNumber: string };
      committedAmountUsd: number;
    };
    expect(snapshot).toMatchObject({
      draft: true,
      reference: letter.reference,
      committedAmountUsd: 200000,
    });
    expect(snapshot.bank).toMatchObject({ bankName: "Test Bank PLC", accountNumber: "RW00TEST1234567890", swiftCode: "TESTRWRW" });
    expect(snapshot.investor).toMatchObject({ fullName: "Portal Test flow", documentType: "Passport", idNumber: "PP1234567" });

    // Stage 8: upload payment proof with amount, date and bank reference -> Payment sent with a SUBMITTED payment.
    const paymentDate = new Date().toISOString().slice(0, 10);
    const proof = await uploadPaymentProof({
      buyerId,
      bytes: PDF_BYTES,
      filename: "wire-receipt.pdf",
      declaredMime: "application/pdf",
      amountUsd: 200000,
      paymentDate,
      transactionReference: "WIRE-REF-0001",
      ip: "127.0.0.1",
    });
    expect(proof.status).toBe("PAYMENT_SENT");
    expect(proof.document).toMatchObject({ type: "PAYMENT_PROOF", status: "PENDING_REVIEW" });
    trackedEntityIds.add(proof.document.id);
    let payment = await prisma.buyerPayment.findFirstOrThrow({ where: { reservationId: caseId, status: "SUBMITTED" } });
    trackedEntityIds.add(payment.id);
    expect(payment).toMatchObject({
      amountUsd: 200000,
      receiptReference: "WIRE-REF-0001",
      evidenceDocumentId: proof.document.id,
    });
    expect(payment.paidAt?.toISOString().slice(0, 10)).toBe(paymentDate);
    await expect(
      uploadPaymentProof({
        buyerId,
        bytes: PDF_BYTES,
        filename: "again.pdf",
        declaredMime: "application/pdf",
        amountUsd: 200000,
        paymentDate,
        transactionReference: "WIRE-REF-0002",
      })
    ).rejects.toMatchObject({ status: 409 });

    // Staff send the proof back for action: returns to Approved, residence stays reserved.
    await expect(reviewPaymentProof(sales, caseId, { action: "NEEDS_ACTION" })).rejects.toThrow(/Explain what is wrong/);
    const needsAction = await reviewPaymentProof(
      sales,
      caseId,
      { action: "NEEDS_ACTION", note: "Receipt is unreadable. Send the bank confirmation PDF." },
      { ip: "203.0.113.9" }
    );
    expect(needsAction.status).toBe("APPROVED");
    const rejectedPayment = await prisma.buyerPayment.findUniqueOrThrow({ where: { id: payment.id } });
    expect(rejectedPayment.status).toBe("CHANGES_REQUESTED");
    expect(rejectedPayment.reviewNote).toContain("unreadable");
    expect((await prisma.buyerDocument.findUniqueOrThrow({ where: { id: proof.document.id } })).status).toBe("NEEDS_ACTION");
    expect((await prisma.residence.findUniqueOrThrow({ where: { id: testUnitId } })).status).toBe("RESERVED");

    // Buyer uploads a new proof; staff confirm payment and the case completes.
    const secondProof = await uploadPaymentProof({
      buyerId,
      bytes: PDF_BYTES,
      filename: "wire-receipt-2.pdf",
      declaredMime: "application/pdf",
      amountUsd: 200000,
      paymentDate,
      transactionReference: "WIRE-REF-0002",
      ip: "127.0.0.1",
    });
    expect(secondProof.status).toBe("PAYMENT_SENT");
    trackedEntityIds.add(secondProof.document.id);
    payment = await prisma.buyerPayment.findFirstOrThrow({
      where: { reservationId: caseId, status: "SUBMITTED" },
      orderBy: { createdAt: "desc" },
    });
    trackedEntityIds.add(payment.id);
    expect(payment.id).not.toBe(rejectedPayment.id);

    const confirmed = await reviewPaymentProof(
      sales,
      caseId,
      { action: "CONFIRM", note: "Wire received in full" },
      { ip: "203.0.113.9" }
    );
    expect(confirmed.status).toBe("COMPLETE");
    expect(confirmed.verifiedAmountUsd).toBe(200000);
    expect(confirmed.finalDocumentIds).toHaveLength(2);
    const paymentRow = await prisma.buyerPayment.findUniqueOrThrow({ where: { id: payment.id } });
    expect(paymentRow).toMatchObject({
      status: "CONFIRMED",
      verifiedAmountUsd: 200000,
      verifiedById: sales.id,
    });
    expect(paymentRow.verifiedAt).not.toBeNull();
    const completeCase = await prisma.buyerReservation.findUniqueOrThrow({ where: { id: caseId } });
    expect(completeCase).toMatchObject({ status: "COMPLETE", confirmedAmountUsd: 200000 });
    expect(completeCase.completedAt).not.toBeNull();
    const confirmAudit = await prisma.auditLog.findFirst({
      where: { entityType: "BuyerPayment", entityId: payment.id, action: "CONFIRM" },
    });
    expect(confirmAudit?.actorId).toBe(sales.id);
    expect(
      await prisma.buyerActivity.findFirst({ where: { buyerId, action: "PAYMENT_CONFIRMED" } })
    ).not.toBeNull();

    // Status history covers the whole nine-stage flow including the needs-action loop.
    const history = await prisma.buyerCaseStatusHistory.findMany({
      where: { reservationId: caseId },
      orderBy: { createdAt: "asc" },
    });
    expect(history.map((entry) => entry.toStatus)).toEqual([
      "REGISTERED",
      "PLEDGE_CREATED",
      "LEGAL_READ",
      "KYC_COMPLETED",
      "AWAITING_REVIEW",
      "APPROVED",
      "PAYMENT_SENT",
      "APPROVED",
      "PAYMENT_SENT",
      "COMPLETE",
    ]);

    // Final documents: two encrypted PDFs, hash-verifiable, password-protected with the Buyer ID.
    const finalDocs = await prisma.buyerDocument.findMany({
      where: { reservationId: caseId, isFinal: true },
      orderBy: { createdAt: "asc" },
    });
    expect(finalDocs.map((doc) => doc.type).sort()).toEqual(["APPROVED_AGREEMENT", "SIGNED_AGREEMENT"]);
    expect(finalDocs.every((doc) => doc.status === "AVAILABLE" && !doc.isFinal === false)).toBe(true);
    expect(finalDocs.every((doc) => /^[a-f0-9]{64}$/.test(doc.sha256 ?? ""))).toBe(true);
    expect(finalDocs.every((doc) => doc.originalName?.endsWith(".pdf"))).toBe(true);

    vi.mocked(requireBuyerActor).mockResolvedValue(buyerActorFor(buyer.buyer));
    for (const finalDoc of finalDocs) {
      trackedEntityIds.add(finalDoc.id);
      const meta = await getOwnedDocumentVerification(buyerId, finalDoc.id);
      expect(meta.algorithm).toBe("SHA-256");
      expect(meta.sha256).toBe(finalDoc.sha256);
      const download = await buyerDownloadGET(
        new Request(`http://localhost:3000/api/account/documents/${finalDoc.id}/download`, {
          headers: { host: "localhost:3000" },
        }),
        { params: Promise.resolve({ id: finalDoc.id }) }
      );
      expect(download.status).toBe(200);
      expect(download.headers.get("content-type")).toBe("application/pdf");
      expect(download.headers.get("cache-control")).toBe("private, no-store");
      expect(download.headers.get("content-disposition")).toContain("attachment");
      const bytes = Buffer.from(await download.arrayBuffer());
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(finalDoc.sha256);
      expect(bytes.includes(Buffer.from("/Encrypt"))).toBe(true);
      // Without the Buyer ID password the PDF cannot be parsed; with it, both pages load.
      await expect(PDFDocument.load(bytes)).rejects.toThrow();
      const decrypted = await PDFDocument.load(bytes, { password: buyer.buyer.buyerCode! });
      expect(decrypted.getPageCount()).toBeGreaterThanOrEqual(1);
      // Ownership: another buyer gets 404 for verify and download.
      await expect(getOwnedDocumentVerification(foreign.buyer.id, finalDoc.id)).rejects.toMatchObject({ status: 404 });
      vi.mocked(requireBuyerActor).mockResolvedValue(buyerActorFor(foreign.buyer));
      const foreignFinal = await buyerDownloadGET(
        new Request(`http://localhost:3000/api/account/documents/${finalDoc.id}/download`),
        { params: Promise.resolve({ id: finalDoc.id }) }
      );
      expect(foreignFinal.status).toBe(404);
      vi.mocked(requireBuyerActor).mockResolvedValue(buyerActorFor(buyer.buyer));
    }

    // Staff download + audit.
    vi.mocked(requireActor).mockResolvedValue(sales);
    const adminDownload = await adminDownloadGET(
      new Request(`http://localhost:3000/api/admin/buyer-documents/${kycDocId}/download`, {
        headers: { host: "localhost:3000", "x-forwarded-for": "203.0.113.5" },
      }),
      { params: Promise.resolve({ id: kycDocId }) }
    );
    expect(adminDownload.status).toBe(200);
    expect(Buffer.from(await adminDownload.arrayBuffer()).equals(PDF_BYTES)).toBe(true);
    const accessLog = await prisma.auditLog.findFirst({
      where: { entityType: "BuyerDocument", entityId: kycDocId, action: "DOWNLOAD" },
    });
    expect(accessLog?.actorId).toBe(sales.id);
    vi.mocked(requireActor).mockResolvedValue(viewer);
    const viewerDownload = await adminDownloadGET(
      new Request(`http://localhost:3000/api/admin/buyer-documents/${kycDocId}/download`),
      { params: Promise.resolve({ id: kycDocId }) }
    );
    expect(viewerDownload.status).toBe(403);

    // Internal notes stay hidden from the buyer; buyer-visible messages and next-step text show in the portal.
    const internalNote = await addCaseNote(admin, caseId, { body: "INTERNAL ONLY secret note", visibility: "INTERNAL" });
    const visibleNote = await addCaseNote(admin, caseId, { body: "Please keep your final PDFs private", visibility: "BUYER" });
    trackedEntityIds.add(internalNote.id);
    trackedEntityIds.add(visibleNote.id);
    await updateBuyerCaseSettings(sales, caseId, { assignedToId: sales.id, nextStep: "Save your final documents offline." });
    buyerView = await getBuyerCaseForBuyer(buyerId, caseId);
    expect(buyerView.notes.map((note) => note.body)).toContain("Please keep your final PDFs private");
    expect(buyerView.notes.map((note) => note.body)).not.toContain("INTERNAL ONLY secret note");
    expect(buyerView.nextStep).toBe("Save your final documents offline.");
    expect((await getBuyerCaseForAdmin(admin, caseId)).notes.map((note) => note.body)).toContain("INTERNAL ONLY secret note");
    expect((await listBuyerCasesForAdmin(sales, { q: buyer.email, queue: "complete" })).cases.some((item) => item.id === caseId)).toBe(true);
  });
});

describe("admin legal review reminders", () => {
  it("emails a verified buyer a direct link and refuses reminders after the legal step is complete", async () => {
    await configureProgram();
    await makeUnitAvailable(testUnitId, 200000);
    const buyer = await createVerifiedBuyer("legal-reminder");
    const caseId = (await getBuyerPortalOverview(buyer.buyer.id)).currentCase!.id;
    trackedEntityIds.add(caseId);

    await expect(createLegalReviewReminder(viewer, caseId)).rejects.toMatchObject({ status: 403 });

    const legalDoc = await uploadLegalDocument(
      admin,
      { bytes: PDF_BYTES, filename: "legal-reminder-documents.pdf", declaredMime: "application/pdf" },
      { title: "BP test legal reminder", description: "For reminder test", sortOrder: 1, isActive: true }
    );
    trackedLegalDocumentIds.push(legalDoc.id);

    const sendEmail = vi.spyOn(emailModule, "sendBuyerEmail").mockResolvedValue({ transport: "local-outbox" });
    vi.stubEnv("APP_BASE_URL", "http://localhost:3000");
    vi.mocked(requireActor).mockResolvedValue(admin);
    const response = await legalReminderPOST(
      new Request(`http://localhost:3000/api/admin/buyer-cases/${caseId}/legal-reminder`, {
        method: "POST",
        headers: { host: "localhost:3000", origin: "http://localhost:3000" },
      }),
      { params: Promise.resolve({ id: caseId }) }
    );
    expect(response.status).toBe(201);
    expect((await response.json()).message).toMatch(/reminder sent/i);
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: buyer.email,
        subject: "Action requested: review MIRAI legal documents",
        text: expect.stringContaining("http://localhost:3000/account/legal"),
      })
    );
    sendEmail.mockRestore();

    const reminderNote = await prisma.buyerCaseNote.findFirstOrThrow({
      where: { reservationId: caseId, visibility: "BUYER" },
      orderBy: { createdAt: "desc" },
    });
    expect(reminderNote.body).toMatch(/review the published documents/i);
    const activity = await prisma.buyerActivity.findFirst({
      where: { buyerId: buyer.buyer.id, action: "LEGAL_REVIEW_REMINDER_SENT", entityId: caseId },
    });
    expect(activity).not.toBeNull();

    await acceptLegalDocuments(buyer.buyer.id);
    await expect(createLegalReviewReminder(admin, caseId)).rejects.toMatchObject({ status: 409 });
  });
});

describe("residence change, KYC skip, requested changes and closure", () => {
  it("handles skipping KYC, changing residence after signing, staff changes requested, and rejection/closure release", async () => {
    await configureProgram({ kycRequiredBeforeApproval: false });
    await makeUnitAvailable(testUnitId, 200000);
    await makeUnitAvailable(testUnitId2, 225000);

    const buyer = await createVerifiedBuyer("residence", testUnitId);
    const buyerId = buyer.buyer.id;
    const caseId = (await getBuyerPortalOverview(buyerId)).currentCase!.id;
    trackedEntityIds.add(caseId);

    await acceptLegalDocuments(buyerId);
    const skipped = await skipKyc(buyerId, { ip: "127.0.0.1" });
    expect(skipped.status).toBe("KYC_COMPLETED");
    expect(skipped.message).toMatch(/skipped/i);
    let caseRow = await prisma.buyerReservation.findUniqueOrThrow({ where: { id: caseId } });
    expect(caseRow.kycSkippedAt).not.toBeNull();
    expect(caseRow.kycCompletedAt).not.toBeNull();

    const firstSign = await signReservationAgreement(
      buyerId,
      { firstName: "Portal", lastName: "Test residence", signature: SIG_PNG_DATA_URL, agreed: true },
      { ip: "127.0.0.1" }
    );
    expect(firstSign.status).toBe("AWAITING_REVIEW");
    const firstSignedDocId = firstSign.document.id;
    trackedEntityIds.add(firstSignedDocId);

    // Changing the residence after signing resets the signature and returns to the signing step.
    const changed = await changeCommitmentResidence(buyerId, { residenceId: testUnitId2 }, { ip: "127.0.0.1" });
    expect(changed.status).toBe("KYC_COMPLETED");
    expect(changed.priceUsd).toBe(225000);
    caseRow = await prisma.buyerReservation.findUniqueOrThrow({ where: { id: caseId } });
    expect(caseRow).toMatchObject({
      status: "KYC_COMPLETED",
      residenceId: testUnitId2,
      priceUsd: 225000,
      agreementSignedAt: null,
      agreementSignatureKey: null,
      agreementSnapshot: null,
    });
    const supersededDoc = await prisma.buyerDocument.findUniqueOrThrow({ where: { id: firstSignedDocId } });
    expect(supersededDoc.status).toBe("NEEDS_ACTION");
    expect(supersededDoc.reviewNote).toMatch(/changed the residence/i);

    // Re-sign with the new residence and amount.
    const secondSign = await signReservationAgreement(
      buyerId,
      { firstName: "Portal", lastName: "Test residence", signature: SIG_PNG_DATA_URL, agreed: true },
      { ip: "127.0.0.1" }
    );
    expect(secondSign.status).toBe("AWAITING_REVIEW");
    trackedEntityIds.add(secondSign.document.id);
    const afterSecondSign = await getBuyerCaseForBuyer(buyerId, caseId);
    expect(afterSecondSign.agreementSnapshot).toContain("225,000.00");
    expect(afterSecondSign.agreementSnapshot).toContain(testUnitId2);
    expect(afterSecondSign.agreementVersion).toBe(2);

    // KYC is not required by this program setting, so approval succeeds after skipping KYC.
    const approved = await staffTransitionBuyerCase(sales, caseId, {
      status: "APPROVED",
      reason: "Approved after re-signing",
    });
    expect(approved.status).toBe("APPROVED");
    expect((await prisma.residence.findUniqueOrThrow({ where: { id: testUnitId2 } })).status).toBe("RESERVED");
    expect((await prisma.residence.findUniqueOrThrow({ where: { id: testUnitId } })).status).toBe("AVAILABLE");

    // Reason is required for requested changes; releasing an approved application frees the residence.
    await expect(staffTransitionBuyerCase(sales, caseId, { status: "CHANGES_REQUESTED" })).rejects.toMatchObject({ status: 422 });
    const changes = await staffTransitionBuyerCase(sales, caseId, {
      status: "CHANGES_REQUESTED",
      reason: "Confirm the spelling of your legal name and sign again.",
    });
    expect(changes.status).toBe("CHANGES_REQUESTED");
    expect((await prisma.residence.findUniqueOrThrow({ where: { id: testUnitId2 } })).status).toBe("AVAILABLE");
    const changesView = await getBuyerCaseForBuyer(buyerId, caseId);
    expect(changesView.decisionReason).toContain("spelling of your legal name");
    await expect(staffTransitionBuyerCase(sales, caseId, { status: "APPROVED" })).rejects.toMatchObject({ status: 409 });

    // Buyer can resubmit the existing signed agreement directly; staff ask for another change, the buyer re-signs with the corrected spelling, and staff approve again.
    expect((await resubmitForReview(buyerId)).status).toBe("AWAITING_REVIEW");
    await expect(resubmitForReview(buyerId)).rejects.toMatchObject({ status: 409 });
    const secondChange = await staffTransitionBuyerCase(sales, caseId, {
      status: "CHANGES_REQUESTED",
      reason: "Use the exact spelling of your legal name and sign again.",
    });
    expect(secondChange.status).toBe("CHANGES_REQUESTED");
    const thirdSign = await signReservationAgreement(
      buyerId,
      { firstName: "Portal", lastName: "Test Residence", signature: SIG_PNG_DATA_URL, agreed: true },
      { ip: "127.0.0.1" }
    );
    expect(thirdSign.status).toBe("AWAITING_REVIEW");
    trackedEntityIds.add(thirdSign.document.id);
    await staffTransitionBuyerCase(sales, caseId, { status: "APPROVED" });
    expect((await prisma.residence.findUniqueOrThrow({ where: { id: testUnitId2 } })).status).toBe("RESERVED");

    // Rejection requires a reason and releases the residence; then closure is allowed from Rejected.
    await expect(staffTransitionBuyerCase(sales, caseId, { status: "REJECTED" })).rejects.toMatchObject({ status: 422 });
    const rejected = await staffTransitionBuyerCase(sales, caseId, { status: "REJECTED", reason: "Checks not completed." });
    expect(rejected.status).toBe("REJECTED");
    expect((await prisma.residence.findUniqueOrThrow({ where: { id: testUnitId2 } })).status).toBe("AVAILABLE");
    await expect(staffTransitionBuyerCase(sales, caseId, { status: "CLOSED" })).rejects.toMatchObject({ status: 422 });
    const closed = await staffTransitionBuyerCase(sales, caseId, { status: "CLOSED", reason: "Closed after rejection." });
    expect(closed.status).toBe("CLOSED");
    await expect(staffTransitionBuyerCase(sales, caseId, { status: "APPROVED" })).rejects.toMatchObject({ status: 409 });
    await expect(acceptLegalDocuments(buyerId)).rejects.toMatchObject({ status: 409 });
  });
});

describe("admin buyer account deletion", () => {
  it("permanently removes buyer data and files while preserving the enquiry for a fresh invitation", async () => {
    const raw = await registerRaw("delete", testUnitId);
    if (!raw.registered.devVerifyUrl) throw new Error("Development verification link was not returned.");
    const verificationToken = new URL(raw.registered.devVerifyUrl).searchParams.get("token");
    if (!verificationToken) throw new Error("Verification token missing.");
    await verifyBuyerEmail(verificationToken, { ip: "127.0.0.1", baseUrl: "http://localhost:3000" });
    const buyer = await prisma.buyerAccount.findUniqueOrThrow({ where: { email: raw.email } });
    const buyerCase = await prisma.buyerReservation.findFirstOrThrow({ where: { buyerId: buyer.id } });
    const privateKey = await storeBuyerDocument(Buffer.from("sensitive buyer upload"));
    const enquiry = await prisma.enquiry.create({
      data: {
        intent: "RESERVATION",
        fullName: buyer.name,
        email: buyer.email,
        phone: buyer.phone ?? "",
        sourcePath: "/buyer-portal-test",
      },
    });
    const invitation = await prisma.buyerInvitation.create({
      data: {
        enquiryId: enquiry.id,
        createdById: admin.id,
        email: buyer.email,
        name: buyer.name,
        tokenHash: randomUUID(),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        acceptedAt: new Date(),
      },
    });
    await prisma.buyerAccount.update({ where: { id: buyer.id }, data: { invitationId: invitation.id } });
    await prisma.buyerReservation.update({
      where: { id: buyerCase.id },
      data: { sourceEnquiryId: enquiry.id, status: "APPROVED" },
    });
    await prisma.residence.update({ where: { id: testUnitId }, data: { status: "RESERVED" } });
    await prisma.buyerDocument.create({
      data: {
        buyerId: buyer.id,
        reservationId: buyerCase.id,
        type: "IDENTITY",
        title: "Test identity document",
        privateKey,
        mimeType: "application/pdf",
        sizeBytes: 22,
      },
    });
    await prisma.buyerDocumentRequest.create({
      data: {
        buyerId: buyer.id,
        reservationId: buyerCase.id,
        documentType: "IDENTITY",
        title: "Proof of identity",
        reason: "Confirm the buyer's identity",
        allowedFormats: ["pdf"],
      },
    });
    await prisma.buyerPayment.create({
      data: { reservationId: buyerCase.id, label: "Test payment", amountUsd: 100 },
    });
    await prisma.buyerCaseNote.create({
      data: { reservationId: buyerCase.id, authorBuyerId: buyer.id, body: "Test buyer note" },
    });
    await prisma.buyerRecoveryCode.create({
      data: { buyerId: buyer.id, codeHash: randomUUID() },
    });
    await prisma.buyerEmailToken.create({
      data: {
        buyerId: buyer.id,
        type: "PASSWORD_RESET",
        tokenHash: randomUUID(),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    trackedEntityIds.add(buyer.id);

    await expect(deleteBuyerAccountAndData(viewer, buyer.id)).rejects.toMatchObject({ status: 403 });
    const deleted = await deleteBuyerAccountAndData(sales, buyer.id, { ip: "203.0.113.5" });

    expect(deleted).toMatchObject({ id: buyer.id, email: buyer.email, casesDeleted: 1, documentsDeleted: 1 });
    expect(await prisma.buyerAccount.findUnique({ where: { id: buyer.id } })).toBeNull();
    expect(await prisma.buyerReservation.count({ where: { buyerId: buyer.id } })).toBe(0);
    expect(await prisma.buyerDocument.count({ where: { buyerId: buyer.id } })).toBe(0);
    expect(await prisma.buyerDocumentRequest.count({ where: { buyerId: buyer.id } })).toBe(0);
    expect(await prisma.buyerPayment.count({ where: { reservationId: buyerCase.id } })).toBe(0);
    expect(await prisma.buyerActivity.count({ where: { buyerId: buyer.id } })).toBe(0);
    expect(await prisma.buyerRecoveryCode.count({ where: { buyerId: buyer.id } })).toBe(0);
    expect(await prisma.buyerEmailToken.count({ where: { buyerId: buyer.id } })).toBe(0);
    expect((await prisma.enquiry.findUniqueOrThrow({ where: { id: enquiry.id } })).email).toBe(buyer.email);
    const resetInvitation = await prisma.buyerInvitation.findUniqueOrThrow({ where: { id: invitation.id } });
    expect(resetInvitation.acceptedAt).toBeNull();
    expect(resetInvitation.revokedAt).not.toBeNull();
    expect((await prisma.residence.findUniqueOrThrow({ where: { id: testUnitId } })).status).toBe("AVAILABLE");
    await expect(readBuyerDocument(privateKey)).rejects.toBeDefined();
    expect(
      await prisma.auditLog.findFirst({
        where: { entityType: "BuyerAccount", entityId: buyer.id, action: "DELETE", actorId: sales.id },
      })
    ).not.toBeNull();

    const restarted = await registerBuyer(raw.payload, { ip: "127.0.0.1", baseUrl: "http://localhost:3000" });
    expect(restarted.message).toMatch(/verification link/i);
    const restartedBuyer = await prisma.buyerAccount.findUniqueOrThrow({ where: { email: buyer.email } });
    createdBuyerIds.push(restartedBuyer.id);

    await prisma.buyerInvitation.delete({ where: { id: invitation.id } });
    await prisma.enquiry.delete({ where: { id: enquiry.id } });
  });
});

describe("program configuration and production fail-closed", () => {
  it("blocks commitment letters when bank settings are missing and fails closed in production", async () => {
    // Missing bank settings: readiness reports the missing fields and letters are refused.
    const incomplete = await configureProgram({ bankName: "", bankBeneficiaryName: "", bankAccountNumber: "", bankSwiftCode: "" });
    const readiness = getProgramReadiness(incomplete);
    expect(readiness.draft).toBe(true);
    expect(readiness.readyForAgreement).toBe(true);
    expect(readiness.readyForLetter).toBe(false);
    expect(readiness.letterMissing).toEqual(
      expect.arrayContaining(["Bank beneficiary name", "Bank name", "Bank account number / IBAN", "SWIFT / BIC code"])
    );
    expect(() => assertLetterConfigured(incomplete)).toThrow(/Bank name/);
    // Before legal review is recorded, a DRAFT letter with placeholders is allowed.
    expect(() => assertLetterGenerationAllowed(incomplete)).not.toThrow();
    // Once legal review is marked complete, missing letter settings fail closed.
    expect(() => assertLetterGenerationAllowed({ ...incomplete, legalReviewComplete: true })).toThrow(/Bank name/);

    // Restore a complete configuration for the production guard check.
    await configureProgram();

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
    expect(issueText).toMatch(/APP_BASE_URL/);

    await expect(
      registerBuyer(
        {
          firstName: "Blocked",
          lastName: "Buyer",
          email,
          phone: "+250 788 000 000",
          country: "Rwanda",
          residenceId: testUnitId,
          source: "YOUTUBE",
          password: TEST_PASSWORD,
          confirmPassword: TEST_PASSWORD,
        },
        { ip: "127.0.0.1", baseUrl: "https://mirai.example" }
      )
    ).rejects.toMatchObject({ status: 503 });
    expect(await prisma.buyerAccount.findUnique({ where: { email } })).toBeNull();
    expect(await authenticateBuyer({ email: buyer.email, password: TEST_PASSWORD })).toBeNull();

    await expect(
      uploadKycDocument({
        buyerId: buyer.buyer.id,
        documentType: "Passport",
        bytes: PDF_BYTES,
        filename: "passport.pdf",
        declaredMime: "application/pdf",
      })
    ).rejects.toMatchObject({ status: 503 });
  });

  it("lets an approved buyer generate a DRAFT letter with placeholders and upload payment proof before bank settings exist", async () => {
    await configureProgram({
      kycRequiredBeforeApproval: false,
      legalReviewComplete: false,
      companySignatoryName: "",
      companySignatoryTitle: "",
      bankName: "",
      bankBeneficiaryName: "",
      bankAccountNumber: "",
      bankSwiftCode: "",
    });
    await makeUnitAvailable(testUnitId, 310000);
    const buyer = await createVerifiedBuyer("draftletter");
    const buyerId = buyer.buyer.id;
    const caseId = (await getBuyerPortalOverview(buyerId)).currentCase!.id;
    trackedEntityIds.add(caseId);

    await acceptLegalDocuments(buyerId, { ip: "127.0.0.1" });
    await skipKyc(buyerId, { ip: "127.0.0.1" });
    await signReservationAgreement(
      buyerId,
      { firstName: "Portal", lastName: "Test draftletter", signature: SIG_PNG_DATA_URL, agreed: true },
      { ip: "127.0.0.1" }
    );
    await staffTransitionBuyerCase(sales, caseId, { status: "APPROVED", reason: "Draft letter test" }, { ip: "203.0.113.5" });

    const codeResult = await sendCommitmentCode(buyerId, { ip: "127.0.0.1" });
    expect(codeResult.devCode).toMatch(/^\d{6}$/);
    const generated = await generateCommitmentLetter(
      buyerId,
      {
        code: codeResult.devCode,
        firstName: "Portal",
        lastName: "Test draftletter",
        nationality: "Rwanda",
        documentType: "Passport",
        idNumber: "RW-DRAFT-001",
        expectedFundingDate: await futureDate(7),
        signature: SIG_PNG_DATA_URL,
      },
      { ip: "127.0.0.1" }
    );
    expect(generated.draft).toBe(true);
    const letter = await getLatestCommitmentLetterForBuyer(buyerId);
    expect(letter.content.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const overview = await getBuyerPortalOverview(buyerId);
    expect(overview.currentCase?.commitmentLetterReference).toBe(generated.reference);

    const proof = await uploadPaymentProof({
      buyerId,
      bytes: Buffer.from(PDF_BYTES),
      filename: "wire-receipt.pdf",
      declaredMime: "application/pdf",
      amountUsd: 310000,
      paymentDate: new Date().toISOString().slice(0, 10),
      transactionReference: "WIRE-DRAFT-001",
      ip: "127.0.0.1",
    });
    expect(proof.status).toBe("PAYMENT_SENT");
    expect(proof.document.type).toBe("PAYMENT_PROOF");
  });
});

describe("versioned legal documents, agreement templates and payment details", () => {
  it("keeps legal document versions and acknowledgements, and applies the configured re-acknowledgement policy", async () => {
    await configureProgram({ kycRequiredBeforeApproval: false, legalReackPolicy: "ON_UPDATE" });
    await makeUnitAvailable(testUnitId, 200000);

    const legalV1 = await uploadLegalDocument(
      admin,
      { bytes: PDF_BYTES, filename: "legal-v1.pdf", declaredMime: "application/pdf" },
      {
        title: "BP test legal versioned pack",
        description: "Version 1",
        category: "POLICY",
        sortOrder: 2,
        isActive: true,
        effectiveAt: new Date(Date.now() - 60_000).toISOString(),
      },
      { ip: "203.0.113.30" }
    );
    trackedLegalDocumentIds.push(legalV1.id);
    expect(legalV1).toMatchObject({ version: 1, category: "POLICY", isActive: true });
    expect(legalV1.documentKey).toBeTruthy();

    const buyer = await createVerifiedBuyer("legal-version");
    const buyerId = buyer.buyer.id;
    const caseId = (await getBuyerPortalOverview(buyerId)).currentCase!.id;
    trackedEntityIds.add(caseId);

    const initialState = await getLegalAcknowledgementState(buyerId);
    const activeIds = initialState.documents.map((document) => document.id);
    expect(activeIds).toContain(legalV1.id);
    await expect(
      acceptLegalDocuments(buyerId, { ip: "127.0.0.1", documentIds: activeIds.filter((id) => id !== legalV1.id) })
    ).rejects.toMatchObject({ status: 409 });
    const accepted = await acceptLegalDocuments(buyerId, { ip: "127.0.0.1", documentIds: activeIds });
    expect(accepted.status).toBe("LEGAL_READ");
    expect(accepted.changed).toBe(true);
    const firstAck = await prisma.buyerLegalAcknowledgement.findFirstOrThrow({
      where: { reservationId: caseId, legalDocumentId: legalV1.id },
    });
    expect(firstAck).toMatchObject({ buyerId, documentVersion: 1 });

    // Publishing a replacement keeps version 1 on record and creates version 2.
    const legalV2 = await uploadLegalDocument(
      admin,
      { bytes: PDF_BYTES, filename: "legal-v2.pdf", declaredMime: "application/pdf" },
      {
        title: "BP test legal versioned pack",
        description: "Version 2",
        category: "POLICY",
        replaceDocumentId: legalV1.id,
        isActive: true,
      },
      { ip: "203.0.113.30" }
    );
    trackedLegalDocumentIds.push(legalV2.id);
    expect(legalV2).toMatchObject({ version: 2, isActive: true, category: "POLICY" });
    expect(legalV2.documentKey).toBe(legalV1.documentKey);
    const oldV1 = await prisma.buyerLegalDocument.findUniqueOrThrow({ where: { id: legalV1.id } });
    expect(oldV1.isActive).toBe(false);
    expect(oldV1.supersededAt).not.toBeNull();
    expect(oldV1.version).toBe(1);
    const oldAck = await prisma.buyerLegalAcknowledgement.findMany({
      where: { reservationId: caseId, legalDocumentId: legalV1.id },
    });
    expect(oldAck).toHaveLength(1);
    expect(oldAck[0]).toMatchObject({ documentVersion: 1, acknowledgedAt: firstAck.acknowledgedAt });

    const afterUpdate = await getLegalAcknowledgementState(buyerId);
    expect(afterUpdate.requiresReack).toBe(true);
    expect(afterUpdate.outstandingDocumentIds).toContain(legalV2.id);
    await skipKyc(buyerId, { ip: "127.0.0.1" });
    await expect(
      signReservationAgreement(buyerId, {
        firstName: "Portal",
        lastName: "Test legal-version",
        signature: SIG_PNG_DATA_URL,
        agreed: true,
      })
    ).rejects.toMatchObject({ status: 409 });

    await expect(
      acceptLegalDocuments(buyerId, {
        ip: "127.0.0.1",
        documentIds: afterUpdate.documents.map((document) => document.id),
      })
    ).resolves.toMatchObject({ status: "KYC_COMPLETED", changed: true });
    const acknowledgements = await prisma.buyerLegalAcknowledgement.findMany({
      where: { reservationId: caseId },
      orderBy: { acknowledgedAt: "asc" },
    });
    expect(acknowledgements.some((ack) => ack.legalDocumentId === legalV1.id && ack.documentVersion === 1)).toBe(true);
    expect(acknowledgements.some((ack) => ack.legalDocumentId === legalV2.id && ack.documentVersion === 2)).toBe(true);
    expect((await getLegalAcknowledgementState(buyerId)).requiresReack).toBe(false);
    const signed = await signReservationAgreement(buyerId, {
      firstName: "Portal",
      lastName: "Test legal-version",
      signature: SIG_PNG_DATA_URL,
      agreed: true,
    });
    expect(signed.status).toBe("AWAITING_REVIEW");
    trackedEntityIds.add(signed.document.id);

    // A version with buyer acknowledgements cannot be deleted.
    await expect(deleteLegalDocument(admin, legalV1.id)).rejects.toMatchObject({ status: 409 });

    // With policy NONE a new version does not block signing.
    await configureProgram({ kycRequiredBeforeApproval: false, legalReackPolicy: "NONE" });
    const buyerTwo = await createVerifiedBuyer("legal-policy-none");
    const stateTwo = await getLegalAcknowledgementState(buyerTwo.buyer.id);
    await acceptLegalDocuments(buyerTwo.buyer.id, {
      ip: "127.0.0.1",
      documentIds: stateTwo.documents.map((document) => document.id),
    });
    await skipKyc(buyerTwo.buyer.id, { ip: "127.0.0.1" });
    const legalV3 = await uploadLegalDocument(
      admin,
      { bytes: PDF_BYTES, filename: "legal-v3.pdf", declaredMime: "application/pdf" },
      {
        title: "BP test legal versioned pack",
        description: "Version 3",
        category: "POLICY",
        replaceDocumentId: legalV2.id,
        isActive: true,
      },
      { ip: "203.0.113.30" }
    );
    trackedLegalDocumentIds.push(legalV3.id);
    expect(legalV3.version).toBe(3);
    expect((await getLegalAcknowledgementState(buyerTwo.buyer.id)).requiresReack).toBe(false);
    const signedTwo = await signReservationAgreement(buyerTwo.buyer.id, {
      firstName: "Portal",
      lastName: "Test legal-policy-none",
      signature: SIG_PNG_DATA_URL,
      agreed: true,
    });
    expect(signedTwo.status).toBe("AWAITING_REVIEW");
    trackedEntityIds.add(signedTwo.document.id);
  });

  it("publishes versioned agreement templates and keeps earlier signed agreements unchanged", async () => {
    await configureProgram({ kycRequiredBeforeApproval: false, legalReackPolicy: "ON_UPDATE" });
    await makeUnitAvailable(testUnitId, 200000);

    await expect(
      createAgreementTemplateDraft(viewer, { body: `${TEST_TEMPLATE}\nTemplate marker: FORBIDDEN` })
    ).rejects.toMatchObject({ status: 403 });
    await expect(listAgreementTemplatesForAdmin(viewer)).rejects.toMatchObject({ status: 403 });

    const draftOne = await createAgreementTemplateDraft(
      admin,
      { title: "Reservation Agreement", body: `${TEST_TEMPLATE}\nTemplate marker: VERSION-ONE`, notes: "First test version" },
      { ip: "203.0.113.31" }
    );
    trackedTemplateIds.push(draftOne.id);
    expect(draftOne.status).toBe("DRAFT");
    const publishedOne = await publishAgreementTemplate(admin, draftOne.id, { ip: "203.0.113.31" });
    expect(publishedOne.status).toBe("PUBLISHED");
    expect(publishedOne.publishedAt).not.toBeNull();
    expect((await getProgramSettings()).agreementTemplate).toContain("VERSION-ONE");

    const buyerOne = await createVerifiedBuyer("template-one");
    const buyerOneCaseId = (await getBuyerPortalOverview(buyerOne.buyer.id)).currentCase!.id;
    trackedEntityIds.add(buyerOneCaseId);
    const stateOne = await getLegalAcknowledgementState(buyerOne.buyer.id);
    await acceptLegalDocuments(buyerOne.buyer.id, {
      ip: "127.0.0.1",
      documentIds: stateOne.documents.map((document) => document.id),
    });
    await skipKyc(buyerOne.buyer.id, { ip: "127.0.0.1" });
    expect(
      (await prisma.buyerReservation.findUniqueOrThrow({ where: { id: buyerOneCaseId } })).agreementStatus
    ).toBe("PENDING_BUYER_SIGNATURE");

    const preview = await getAgreementPreviewForBuyer(buyerOne.buyer.id);
    expect(preview.templateVersion).toBe(publishedOne.version);
    expect(preview.content.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const previewPdf = await PDFDocument.load(preview.content);
    expect(previewPdf.getPageCount()).toBeGreaterThanOrEqual(1);

    const signedOne = await signReservationAgreement(buyerOne.buyer.id, {
      firstName: "Portal",
      lastName: "Test template-one",
      signature: SIG_PNG_DATA_URL,
      agreed: true,
    });
    trackedEntityIds.add(signedOne.document.id);
    const caseOne = await prisma.buyerReservation.findUniqueOrThrow({ where: { id: buyerOneCaseId } });
    expect(caseOne.agreementTemplateId).toBe(draftOne.id);
    expect(caseOne.agreementTemplateVersion).toBe(publishedOne.version);
    expect(caseOne.agreementStatus).toBe("SIGNED");
    expect(caseOne.agreementSnapshot).toContain("VERSION-ONE");
    const firstSnapshot = caseOne.agreementSnapshot;

    const draftTwo = await createAgreementTemplateDraft(
      admin,
      { title: "Reservation Agreement", body: `${TEST_TEMPLATE}\nTemplate marker: VERSION-TWO`, notes: "Second test version" },
      { ip: "203.0.113.31" }
    );
    trackedTemplateIds.push(draftTwo.id);
    const publishedTwo = await publishAgreementTemplate(admin, draftTwo.id, { ip: "203.0.113.31" });
    expect(publishedTwo.version).toBeGreaterThan(publishedOne.version);
    const firstVersionRow = await prisma.buyerAgreementTemplate.findUniqueOrThrow({ where: { id: draftOne.id } });
    expect(firstVersionRow.status).toBe("SUPERSEDED");
    expect((await getProgramSettings()).agreementTemplate).toContain("VERSION-TWO");

    const buyerTwo = await createVerifiedBuyer("template-two");
    const buyerTwoCaseId = (await getBuyerPortalOverview(buyerTwo.buyer.id)).currentCase!.id;
    trackedEntityIds.add(buyerTwoCaseId);
    const stateTwo = await getLegalAcknowledgementState(buyerTwo.buyer.id);
    await acceptLegalDocuments(buyerTwo.buyer.id, {
      ip: "127.0.0.1",
      documentIds: stateTwo.documents.map((document) => document.id),
    });
    await skipKyc(buyerTwo.buyer.id, { ip: "127.0.0.1" });
    const signedTwo = await signReservationAgreement(buyerTwo.buyer.id, {
      firstName: "Portal",
      lastName: "Test template-two",
      signature: SIG_PNG_DATA_URL,
      agreed: true,
    });
    trackedEntityIds.add(signedTwo.document.id);
    const caseTwo = await prisma.buyerReservation.findUniqueOrThrow({ where: { id: buyerTwoCaseId } });
    expect(caseTwo.agreementTemplateId).toBe(draftTwo.id);
    expect(caseTwo.agreementTemplateVersion).toBe(publishedTwo.version);
    expect(caseTwo.agreementSnapshot).toContain("VERSION-TWO");

    // The earlier signed agreement is unchanged by the new template version.
    const caseOneAfter = await prisma.buyerReservation.findUniqueOrThrow({ where: { id: buyerOneCaseId } });
    expect(caseOneAfter.agreementSnapshot).toBe(firstSnapshot);
    expect(caseOneAfter.agreementTemplateVersion).toBe(publishedOne.version);
    const templates = await listAgreementTemplatesForAdmin(admin);
    expect(templates.some((template) => template.id === draftOne.id && template.status === "SUPERSEDED")).toBe(true);
    expect(templates.some((template) => template.id === draftTwo.id && template.status === "PUBLISHED")).toBe(true);
  });

  it("enforces KYC changes requested, rejection, resubmission and approval only after KYC approval", async () => {
    await configureProgram({ kycRequiredBeforeApproval: true });
    await makeUnitAvailable(testUnitId, 200000);
    const buyer = await createVerifiedBuyer("kyc-loop");
    const buyerId = buyer.buyer.id;
    const caseId = (await getBuyerPortalOverview(buyerId)).currentCase!.id;
    trackedEntityIds.add(caseId);
    const legalState = await getLegalAcknowledgementState(buyerId);
    await acceptLegalDocuments(buyerId, {
      ip: "127.0.0.1",
      documentIds: legalState.documents.map((document) => document.id),
    });
    const uploaded = await uploadKycDocument({
      buyerId,
      documentType: "Passport",
      bytes: PDF_BYTES,
      filename: "passport-one.pdf",
      declaredMime: "application/pdf",
      ip: "127.0.0.1",
    });
    const firstKycId = uploaded.document.id;
    trackedEntityIds.add(firstKycId);
    expect(uploaded.status).toBe("KYC_COMPLETED");
    const signed = await signReservationAgreement(buyerId, {
      firstName: "Portal",
      lastName: "Test kyc-loop",
      signature: SIG_PNG_DATA_URL,
      agreed: true,
    });
    trackedEntityIds.add(signed.document.id);

    const changes = await reviewKycDocument(sales, firstKycId, {
      status: "NEEDS_ACTION",
      note: "The expiry date is unreadable. Upload a clearer copy.",
    });
    expect(changes.status).toBe("NEEDS_ACTION");
    await expect(
      staffTransitionBuyerCase(sales, caseId, { status: "APPROVED", reason: "Try approval before KYC" })
    ).rejects.toMatchObject({ status: 422 });

    const second = await uploadKycDocument({
      buyerId,
      documentType: "National ID",
      bytes: PDF_BYTES,
      filename: "id-two.pdf",
      declaredMime: "application/pdf",
    });
    const secondKycId = second.document.id;
    trackedEntityIds.add(secondKycId);
    const rejected = await reviewKycDocument(sales, secondKycId, {
      status: "REJECTED",
      note: "Wrong document. Upload your passport photo page.",
    });
    expect(rejected.status).toBe("REJECTED");
    await expect(
      staffTransitionBuyerCase(sales, caseId, { status: "APPROVED", reason: "KYC still not approved" })
    ).rejects.toMatchObject({ status: 422 });

    const third = await uploadKycDocument({
      buyerId,
      documentType: "Passport",
      bytes: PDF_BYTES,
      filename: "passport-three.pdf",
      declaredMime: "application/pdf",
    });
    const thirdKycId = third.document.id;
    trackedEntityIds.add(thirdKycId);
    const approvedKyc = await reviewKycDocument(sales, thirdKycId, { status: "APPROVED", note: "Clear copy" });
    expect(approvedKyc.status).toBe("APPROVED");
    const statuses = await prisma.buyerDocument.findMany({
      where: { reservationId: caseId, type: "KYC" },
      orderBy: { createdAt: "asc" },
      select: { status: true },
    });
    expect(statuses.map((item) => item.status)).toEqual(["NEEDS_ACTION", "REJECTED", "APPROVED"]);

    const approved = await staffTransitionBuyerCase(sales, caseId, {
      status: "APPROVED",
      reason: "KYC approved and agreement reviewed",
    });
    expect(approved.status).toBe("APPROVED");
    expect((await prisma.residence.findUniqueOrThrow({ where: { id: testUnitId } })).status).toBe("RESERVED");
  });

  it("rejects incomplete payment proof submissions, future payment dates and duplicate registrations", async () => {
    await configureProgram({ kycRequiredBeforeApproval: true });
    await makeUnitAvailable(testUnitId, 200000);
    const buyer = await createVerifiedBuyer("pay-validate");
    vi.mocked(requireBuyerActor).mockResolvedValue(buyerActorFor(buyer.buyer));
    const { POST: paymentProofPOST } = await import("@/app/api/account/pledge/payment-proof/route");

    const missingForm = new FormData();
    missingForm.set("file", new File([new Uint8Array(PDF_BYTES)], "receipt.pdf", { type: "application/pdf" }));
    const missingResponse = await paymentProofPOST(
      new Request("http://localhost:3000/api/account/pledge/payment-proof", {
        method: "POST",
        headers: { host: "localhost:3000", "x-forwarded-for": "198.51.100.55" },
        body: missingForm,
      })
    );
    expect(missingResponse.status).toBe(422);
    expect(((await missingResponse.json()) as { error: string }).error).toMatch(/amount/i);

    const badDateForm = new FormData();
    badDateForm.set("amountUsd", "200000");
    badDateForm.set("paymentDate", "2999-01-01");
    badDateForm.set("transactionReference", "REF-12345");
    badDateForm.set("file", new File([new Uint8Array(PDF_BYTES)], "receipt.pdf", { type: "application/pdf" }));
    const badDateResponse = await paymentProofPOST(
      new Request("http://localhost:3000/api/account/pledge/payment-proof", {
        method: "POST",
        headers: { host: "localhost:3000", "x-forwarded-for": "198.51.100.56" },
        body: badDateForm,
      })
    );
    expect(badDateResponse.status).toBe(422);
    expect(((await badDateResponse.json()) as { error: string }).error).toMatch(/future/i);

    const raw = await registerRaw("duplicate", testUnitId);
    const second = await registerBuyer(raw.payload, { ip: "127.0.0.1", baseUrl: "http://localhost:3000" });
    expect(second.message).toMatch(/If this email can be registered/i);
    expect(await prisma.buyerAccount.count({ where: { email: raw.email } })).toBe(1);
    expect(await prisma.buyerReservation.count({ where: { buyerId: raw.buyer.id } })).toBe(1);
  });
});
