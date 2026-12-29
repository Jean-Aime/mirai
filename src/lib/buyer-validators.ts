import { z } from "zod";
import { CASE_STATUSES } from "./buyer-workflow";

export const strongPasswordSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(72, "Use at most 72 characters.")
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password must be at most 72 UTF-8 bytes.")
  .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), "Use at least one letter and one number.");

const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.").max(160);
const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, "This link is not valid.");

export const buyerRegisterSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name.").max(100),
    email: emailSchema,
    password: strongPasswordSchema,
    phone: z.string().trim().max(40).optional().or(z.literal("")),
    country: z.string().trim().max(80).optional().or(z.literal("")),
  })
  .strict();

export const buyerEmailSchema = z.object({ email: emailSchema }).strict();

export const buyerEmailOtpSchema = z
  .object({
    email: emailSchema,
    code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code."),
  })
  .strict();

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

export const buyerCaseUpdateSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name.").max(100).optional(),
    phone: z.string().trim().max(40).nullable().optional(),
    country: z.string().trim().max(80).nullable().optional(),
    residenceId: z.string().trim().max(16).nullable().optional(),
    submit: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, "No changes were supplied.");

export const buyerCaseRespondSchema = z
  .object({ body: z.string().trim().min(2, "Write a message first.").max(4000) })
  .strict();

const documentFormatSchema = z.enum(["pdf", "jpg", "jpeg", "png"]);
const documentTypeSchema = z.enum([
  "IDENTITY",
  "PROOF_OF_ADDRESS",
  "AGREEMENT",
  "PAYMENT_RECEIPT",
  "OTHER",
]);

export const documentRequirementCreateSchema = z
  .object({
    key: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9-]{2,40}$/, "Use lowercase letters, digits and dashes."),
    type: documentTypeSchema,
    title: z.string().trim().min(2).max(120),
    reason: z.string().trim().min(2).max(1000),
    allowedFormats: z.array(documentFormatSchema).min(1).max(4).default(["pdf", "jpg", "jpeg", "png"]),
    maxSizeMb: z.number().int().min(1).max(25).default(10),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(999).optional().default(0),
  })
  .strict();

export const documentRequirementUpdateSchema = documentRequirementCreateSchema
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, "No changes were supplied.");

export const documentRequestCreateSchema = z
  .object({
    requirementId: z.string().trim().min(1).max(40).optional(),
    type: documentTypeSchema.optional(),
    title: z.string().trim().min(2).max(120).optional(),
    reason: z.string().trim().min(2).max(1000).optional(),
    allowedFormats: z.array(documentFormatSchema).min(1).max(4).optional(),
    maxSizeMb: z.number().int().min(1).max(25).optional(),
    staffNote: z.string().trim().max(1000).optional().nullable(),
  })
  .strict();

export const caseNoteSchema = z
  .object({
    body: z.string().trim().min(1, "Write a note first.").max(4000),
    visibility: z.enum(["INTERNAL", "BUYER"]).default("INTERNAL"),
  })
  .strict();

export const caseTransitionSchema = z
  .object({
    status: z.enum(CASE_STATUSES),
    reason: z.string().trim().max(1000).optional().nullable(),
  })
  .strict();

export const caseSettingsSchema = z
  .object({
    assignedToId: z.string().trim().min(1).max(40).nullable().optional(),
    paymentEvidenceEnabled: z.boolean().optional(),
    nextStep: z.string().trim().max(300).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, "No changes were supplied.");

export const paymentEvidenceSchema = z
  .object({
    amountUsd: z.number().int().positive("Enter the amount you paid.").max(100_000_000),
    receiptReference: z.string().trim().max(120).optional().or(z.literal("")),
    note: z.string().trim().max(1000).optional().or(z.literal("")),
    documentId: z.string().trim().min(1).max(40).optional(),
  })
  .strict()
  .refine((data) => Boolean(data.receiptReference) || Boolean(data.documentId), "Add a payment reference or upload a receipt first.");

export const paymentReviewSchema = z
  .object({
    action: z.enum(["CONFIRM", "REJECT"]),
    reason: z.string().trim().max(1000).optional().nullable(),
    verifiedAmountUsd: z.number().int().positive().max(100_000_000).optional(),
    receiptReference: z.string().trim().max(120).optional().nullable(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.action === "REJECT" && !data.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "Explain why the reported payment was rejected.",
      });
    }
  });

export const buyerDocumentReviewSchema = z
  .object({
    status: z.enum(["APPROVED", "NEEDS_ACTION", "AVAILABLE"]),
    note: z.string().trim().max(1000).optional().nullable(),
  })
  .strict();

export const documentRequestUpdateSchema = z
  .object({ status: z.enum(["CANCELLED"]) })
  .strict();

export const buyerProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    phone: z.string().trim().max(40).optional().nullable(),
    country: z.string().trim().max(80).optional().nullable(),
  })
  .strict();
