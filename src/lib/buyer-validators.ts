import { z } from "zod";
import { CASE_STATUSES, KYC_DOCUMENT_TYPES } from "./buyer-workflow";
import { decodeSignaturePng } from "./buyer-security";

export const strongPasswordSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(72, "Use at most 72 characters.")
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password must be at most 72 UTF-8 bytes.")
  .refine(
    (value) => /[A-Z]/.test(value) && /[a-z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9]/.test(value),
    "Use at least one uppercase letter, one lowercase letter, a number and a special character."
  );

const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.").max(160);
const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, "This link is not valid.");
const namePartSchema = z.string().trim().min(1, "This field is required.").max(60);
const requiredShortText = (label: string, max = 120) =>
  z.string().trim().min(1, `${label} is required.`).max(max);
const optionalText = (max = 200) => z.string().trim().max(max).optional().or(z.literal(""));

export const buyerRegisterSchema = z
  .object({
    firstName: namePartSchema,
    lastName: namePartSchema,
    email: emailSchema,
    phone: z.string().trim().min(5, "Enter your phone number.").max(40),
    country: z.string().trim().min(2, "Enter your country of residence.").max(80),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
    residenceId: z.string().trim().min(1, "Choose a residence of interest.").max(16),
    source: z.enum(["YOUTUBE", "FRIEND_FAMILY", "TELEGRAM", "WHATSAPP", "LINKEDIN", "OTHER"]),
    sourceOther: optionalText(120),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmPassword"],
        message: "The passwords do not match.",
      });
    }
  });

export const buyerEmailSchema = z.object({ email: emailSchema }).strict();
export const buyerTokenSchema = z.object({ token: tokenSchema }).strict();

export const buyerPasswordResetSchema = z
  .object({ token: tokenSchema, password: strongPasswordSchema })
  .strict();

export const buyerLoginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(200),
  })
  .strict();

export const buyerProfileSchema = z
  .object({
    firstName: namePartSchema,
    lastName: namePartSchema,
    phone: z.string().trim().max(40).nullable().optional(),
    country: z.string().trim().max(80).nullable().optional(),
  })
  .strict();

export const residenceChangeSchema = z
  .object({ residenceId: z.string().trim().min(1, "Choose a residence.").max(16) })
  .strict();

export const kycDocumentTypeSchema = z.enum(KYC_DOCUMENT_TYPES);
export const kycUploadMetaSchema = z.object({ documentType: kycDocumentTypeSchema }).strict();

const signatureDataUrlSchema = z
  .string()
  .min(40, "Draw your signature first.")
  .max(600_000, "The signature image is too large.")
  .refine((value) => value.startsWith("data:image/png;base64,"), "Signature must be a PNG image.")
  .refine((value) => {
    try {
      const bytes = decodeSignaturePng(value);
      if (bytes.length < 40 || bytes.length > 300_000) return false;
      // PNG signature: 89 50 4E 47 0D 0A 1A 0A
      return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    } catch {
      return false;
    }
  }, "Draw a valid signature on the signing pad.");

export const agreementSignSchema = z
  .object({
    firstName: namePartSchema,
    lastName: namePartSchema,
    signature: signatureDataUrlSchema,
    agreed: z.literal(true, {
      errorMap: () => ({ message: "Confirm that you read the reservation agreement before signing." }),
    }),
  })
  .strict();

export const commitmentLetterSchema = z
  .object({
    code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
    firstName: namePartSchema,
    lastName: namePartSchema,
    nationality: requiredShortText("Nationality", 80),
    documentType: z.enum(["Passport", "National ID", "Driving licence", "Other"]),
    idNumber: requiredShortText("ID number", 60),
    expectedFundingDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the expected funding date as YYYY-MM-DD."),
    signature: signatureDataUrlSchema,
  })
  .strict();

export const caseNoteSchema = z
  .object({
    body: z.string().trim().min(1, "Write a note first.").max(4000),
    visibility: z.enum(["INTERNAL", "BUYER"]).default("INTERNAL"),
  })
  .strict();

export const staffTransitionSchema = z
  .object({
    status: z.enum(CASE_STATUSES),
    reason: z.string().trim().max(1000).optional().nullable(),
  })
  .strict();

export const caseSettingsSchema = z
  .object({
    assignedToId: z.string().trim().min(1).max(40).nullable().optional(),
    nextStep: z.string().trim().max(300).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, "No changes were supplied.");

export const kycReviewSchema = z
  .object({
    status: z.enum(["APPROVED", "NEEDS_ACTION", "REJECTED"]),
    note: z.string().trim().max(1000).optional().nullable(),
  })
  .strict();

export const paymentProofReviewSchema = z
  .object({
    action: z.enum(["CONFIRM", "NEEDS_ACTION"]),
    note: z.string().trim().max(1000).optional().nullable(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.action === "NEEDS_ACTION" && !data.note) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["note"],
        message: "Explain what is wrong with the payment proof.",
      });
    }
  });

export const programSettingsSchema = z
  .object({
    companyName: z.string().trim().max(160),
    companyRegistration: z.string().trim().max(120),
    companyAddress: z.string().trim().max(240),
    companyContact: z.string().trim().max(200),
    companySignatoryName: z.string().trim().max(120),
    companySignatoryTitle: z.string().trim().max(120),
    companySealText: z.string().trim().max(200),
    instrumentDescription: z.string().trim().max(300),
    purposeOfFunds: z.string().trim().max(400),
    bankBeneficiaryName: z.string().trim().max(160),
    bankName: z.string().trim().max(160),
    bankAccountNumber: z.string().trim().max(80),
    bankSwiftCode: z.string().trim().max(40),
    bankRoutingNumber: z.string().trim().max(40),
    bankReferenceMemo: z.string().trim().max(120),
    agreementTemplate: z.string().max(80_000),
    kycRequiredBeforeApproval: z.boolean(),
    legalReviewComplete: z.boolean(),
    legalReackPolicy: z.enum(["ON_UPDATE", "NONE"]).optional(),
  })
  .strict();

export const legalDocumentMetaSchema = z
  .object({
    title: z.string().trim().min(2, "Enter a document title.").max(120),
    description: z.string().trim().max(500).optional().nullable(),
    category: z.enum(["LEGAL", "POLICY", "TERMS", "PRIVACY", "OTHER"]).optional(),
    effectiveAt: z
      .string()
      .trim()
      .refine(
        (value) => value === "" || !Number.isNaN(new Date(value).getTime()),
        "Enter a valid effective date."
      )
      .optional()
      .nullable(),
    sortOrder: z.number().int().min(0).max(999).optional(),
    isActive: z.boolean().optional(),
    replaceDocumentId: z.string().trim().min(1).max(60).optional(),
  })
  .strict();

export const legalDocumentCreateSchema = legalDocumentMetaSchema;
export const legalDocumentUpdateSchema = legalDocumentMetaSchema
  .omit({ replaceDocumentId: true })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, "No changes were supplied.");

export const paymentProofMetaSchema = z
  .object({
    amountUsd: z.coerce
      .number()
      .int("Enter the amount in whole US dollars.")
      .positive("Enter the amount you sent.")
      .max(1_000_000_000),
    paymentDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the payment date as YYYY-MM-DD."),
    transactionReference: z
      .string()
      .trim()
      .min(3, "Enter the bank transaction reference.")
      .max(120),
  })
  .strict();

export const agreementTemplateDraftSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    body: z.string().min(100, "The agreement template is too short.").max(80_000),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict();
