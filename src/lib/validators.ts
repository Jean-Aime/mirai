import { z } from "zod";

export const roleSchema = z.enum(["SUPER_ADMIN", "SALES_MANAGER", "CONTENT_EDITOR", "VIEWER"]);
export const unitStatusSchema = z.enum(["AVAILABLE", "RESERVED", "BOOKED", "SOLD", "UNAVAILABLE"]);
export const unitTypeSchema = z.enum(["ONE_BR", "TWO_BR", "THREE_BR", "PENTHOUSE"]);
export const crmStatusSchema = z.enum([
  "NEW",
  "CONTACTED",
  "VIEWING_SCHEDULED",
  "RESERVATION_DISCUSSED",
  "CLOSED",
]);
export const intentSchema = z.enum(["VIEWING", "DETAILS", "RESERVATION", "BUYER_REP"]);
export const timeOfDaySchema = z.enum(["MORNING", "AFTERNOON", "LATE_AFTERNOON"]);
export const reachBySchema = z.enum(["WHATSAPP", "EMAIL", "PHONE"]);
export const poiCategorySchema = z.enum([
  "LEISURE",
  "EMBASSY",
  "SHOPPING",
  "SCHOOL",
  "BUSINESS",
  "AIRPORT",
]);
export const galleryCategorySchema = z.enum([
  "EXTERIOR",
  "INTERIORS",
  "AMENITIES",
  "RENDERS",
  "LIFESTYLE",
  "ARCHITECTURE",
]);

export const RESIDENCE_PRICE_FLOOR = 50_000;
export const MIN_GALLERY_UPLOAD_WIDTH = 1600;

const dateValue = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Enter a valid date and time");

const httpUrl = (label: string) =>
  z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), `${label} must start with http:// or https://`);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : undefined));

// Accepts text, null or an empty string (empty clears the field).
const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v));

// ---------------------------------------------------------------------------
// Residences
// ---------------------------------------------------------------------------

export const residenceUpdateSchema = z
  .object({
    status: unitStatusSchema.optional(),
    priceUsd: z
      .number({ invalid_type_error: "Price must be a number" })
      .int("Use a whole dollar amount")
      .min(RESIDENCE_PRICE_FLOOR, `Price must be at least $${RESIDENCE_PRICE_FLOOR.toLocaleString("en-US")}`)
      .nullable()
      .optional(),
    aspect: z.string().trim().min(1, "Aspect is required").max(80).optional(),
    viewLabel: z.string().trim().min(1, "View label is required").max(120).optional(),
    bedrooms: z.number().int().min(0).max(12).optional(),
    bathrooms: z.number().int().min(1).max(12).optional(),
    areaSqm: z.number().int().min(20, "Area is too small").max(3000).optional(),
    thumbnailUrl: nullableText(500),
    floorPlanUrl: nullableText(500),
    internalNotes: nullableText(4000),
    reservationExpiresAt: dateValue.nullable().optional(),
    linkedEnquiryId: nullableText(40),
    // Structural fields — SUPER_ADMIN only (enforced in the service layer).
    id: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9 ]{1,8}$/, "Unit code must be 1–8 letters, digits or spaces")
      .optional(),
    type: unitTypeSchema.optional(),
    floor: z.number().int().min(0).max(60).optional(),
    floorLabel: z.string().trim().min(1).max(40).optional(),
    columnSlot: z.string().trim().min(1).max(4).optional(),
    meshNodeName: z
      .string()
      .trim()
      .min(1, "Mesh node name is required")
      .max(80)
      .regex(/^[A-Za-z0-9_.-]+$/, "Mesh node may only use letters, digits, _ . and -")
      .optional(),
  })
  .strict();

// ---------------------------------------------------------------------------
// Enquiries
// ---------------------------------------------------------------------------

export const enquiryCreateSchema = z.object({
  intent: intentSchema,
  fullName: z.string().trim().min(2, "Enter your full name").max(100),
  email: z.string().trim().email("Enter a valid email address").max(160),
  phone: z.string().trim().min(6, "Enter a valid phone number").max(30),
  preferredDate: optionalText(10).refine(
    (v) => v === undefined || /^\d{4}-\d{2}-\d{2}$/.test(v),
    "Use YYYY-MM-DD for the preferred day"
  ),
  timeOfDay: timeOfDaySchema.optional().or(z.literal("")).transform((v) => (v ? v : undefined)),
  reachBy: reachBySchema.optional().or(z.literal("")).transform((v) => (v ? v : undefined)),
  notes: optionalText(2000),
  unitId: optionalText(16),
  sourcePath: optionalText(200),
  company: z.string().max(200).optional(),
});

export const enquiryUpdateSchema = z
  .object({
    crmStatus: crmStatusSchema.optional(),
    assignedToId: z.string().trim().max(40).nullable().optional(),
    addNote: z.string().trim().min(1, "Write a note first").max(2000).optional(),
    confirmViewing: z.boolean().optional(),
    reschedule: z
      .object({ preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"), timeOfDay: timeOfDaySchema })
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, "No changes were supplied");

// ---------------------------------------------------------------------------
// Media
// ---------------------------------------------------------------------------

const RAW_FILENAME_PATTERNS = [
  /(^|[\s_-])(img|dsc|pxl|dcim|screenshot|screen[\s_-]?shot|whatsapp|wa)[\s_-]*\d*/i,
  /\bbuilding[\s_-]*\d+\b/i,
  /\bhome[\s_-]+realistic\b/i,
  /\.(jpe?g|png|webp|avif|heic|gif|bmp|tiff?)\b/i,
  /^\s*(photo|image|picture|pic|untitled|final|copy)\b/i,
];

export const galleryTitleSchema = z
  .string()
  .trim()
  .min(3, "Title must be at least 3 characters")
  .max(100, "Title must be 100 characters or fewer")
  .superRefine((title, ctx) => {
    if (RAW_FILENAME_PATTERNS.some((pattern) => pattern.test(title))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Use a descriptive title, not a raw filename or camera export name (for example “Pool at dusk”, not “IMG_2041” or “building2”).",
      });
    }
  });

export const galleryCreateSchema = z.object({
  title: galleryTitleSchema,
  category: galleryCategorySchema,
  isPublished: z.boolean().optional().default(true),
});

export const galleryUpdateSchema = z
  .object({
    title: galleryTitleSchema.optional(),
    category: galleryCategorySchema.optional(),
    isPublished: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, "No changes were supplied");

export const tourSlideSchema = z.object({
  id: z.string().min(1),
  orderIndex: z.number().int().min(1).max(12),
  eyebrow: z.string().trim().min(1, "Eyebrow is required").max(60),
  title: z.string().trim().min(1, "Title is required").max(100),
  subtitle: z.string().trim().max(300),
  imageUrl: z.string().trim().min(1, "Image URL is required").max(500),
});

export const tourSaveSchema = z.object({
  slides: z.array(tourSlideSchema).min(1).max(12),
});

export const coordinateTriplet = z
  .string()
  .trim()
  .regex(
    /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/,
    "Use three comma-separated numbers: x, y, z"
  );

export const hotspotSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .regex(/^[a-z0-9-]+$/, "Hotspot id must be lowercase letters, digits or dashes"),
  label: z.string().trim().min(1, "Label is required").max(40),
  camera: coordinateTriplet,
  target: coordinateTriplet,
});

export const mediaConfigSchema = z
  .object({
    filmUrl: httpUrl("Film URL"),
    default3DLighting: z.enum(["day", "sunset", "night"]),
    hotspots: z.array(hotspotSchema).min(1, "Keep at least one hotspot").max(12),
  })
  .strict();

// ---------------------------------------------------------------------------
// Content
// ---------------------------------------------------------------------------

export const milestoneRowSchema = z.object({
  id: z.string().optional(),
  percentage: z
    .number({ invalid_type_error: "Percentage must be a number" })
    .int("Use a whole percentage")
    .min(1, "Each milestone must be at least 1%")
    .max(100, "A milestone cannot exceed 100%"),
  title: z.string().trim().min(1, "Title is required").max(80),
  subtitle: z.string().trim().max(200),
});

export const milestonesSaveSchema = z
  .object({ milestones: z.array(milestoneRowSchema).min(1, "Add at least one milestone").max(8) })
  .superRefine((data, ctx) => {
    const sum = data.milestones.reduce((acc, m) => acc + m.percentage, 0);
    if (sum !== 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["milestones"],
        message: `Payment milestones must total exactly 100% (they currently total ${sum}%).`,
      });
    }
    const ids = data.milestones.map((m) => m.id).filter(Boolean);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["milestones"], message: "Duplicate milestone rows." });
    }
  });

export const faqRowSchema = z.object({
  id: z.string().optional(),
  question: z.string().trim().min(5, "Question is too short").max(300),
  answer: z.string().trim().min(5, "Answer is too short").max(4000),
  isPublished: z.boolean().default(true),
});

export const faqsSaveSchema = z.object({
  faqs: z.array(faqRowSchema).min(1).max(40),
});

export const faqInputSchema = faqRowSchema.omit({ id: true });

export const poiSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(100),
  category: poiCategorySchema,
  lat: z.number({ invalid_type_error: "Latitude must be a number" }).min(-90, "Latitude must be between -90 and 90").max(90, "Latitude must be between -90 and 90"),
  lng: z.number({ invalid_type_error: "Longitude must be a number" }).min(-180, "Longitude must be between -180 and 180").max(180, "Longitude must be between -180 and 180"),
  driveMinutes: z.number().int().min(0).max(240),
  sortOrder: z.number().int().min(0).max(200).optional(),
});

export const poiUpdateSchema = poiSchema
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, "No changes were supplied");

export const amenityUpdateSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(80),
    subtitle: z.string().trim().max(240),
    imageUrl: z.string().trim().min(1, "Image URL is required").max(500),
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, "No changes were supplied");

export const legalSaveSchema = z
  .object({
    privacyMd: z.string().max(30000),
    termsMd: z.string().max(30000),
    developerName: z.string().trim().min(1, "Developer name is required").max(100),
    contractorName: z.string().trim().min(1, "Contractor name is required").max(100),
  })
  .strict();

// ---------------------------------------------------------------------------
// Settings & users
// ---------------------------------------------------------------------------

export const settingsSchema = z
  .object({
    address: z.string().trim().min(5, "Address is required").max(200),
    phone: z.string().trim().min(5, "Phone is required").max(40),
    email: z.string().trim().email("Enter a valid email address").max(160),
    whatsapp: z
      .string()
      .trim()
      .min(6, "WhatsApp number is required")
      .max(20)
      .regex(/^\d+$/, "Use digits only, including the country code (no + or spaces)"),
    facebookUrl: httpUrl("Facebook URL"),
    instagramUrl: httpUrl("Instagram URL"),
    mapsUrl: httpUrl("Google Maps URL"),
    siteLat: z.number({ invalid_type_error: "Latitude must be a number" }).min(-90).max(90),
    siteLng: z.number({ invalid_type_error: "Longitude must be a number" }).min(-180).max(180),
    handoverLabel: z.string().trim().min(1, "Handover label is required").max(40),
    buyingSteps: z
      .array(
        z.object({
          title: z.string().trim().min(1, "Step title is required").max(100),
          description: z.string().trim().max(600),
        })
      )
      .min(1, "Add at least one step")
      .max(8),
    reservingCopy: z.string().max(8000),
    buyingAbroadCopy: z.string().max(8000),
  })
  .strict();

export const buyingContentSchema = z
  .object({
    handoverLabel: z.string().trim().min(1, "Handover label is required").max(40),
    buyingSteps: z
      .array(
        z.object({
          title: z.string().trim().min(1, "Step title is required").max(100),
          description: z.string().trim().max(600),
        })
      )
      .min(1, "Add at least one step")
      .max(8),
    reservingCopy: z.string().max(8000),
    buyingAbroadCopy: z.string().max(8000),
  })
  .strict();

export const userInviteSchema = z.object({
  name: z.string().trim().min(2, "Enter the team member's name").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(160),
  role: roleSchema,
  password: z.string().min(8, "Password must be at least 8 characters").max(100).optional().or(z.literal("")),
});

export const userUpdateSchema = z
  .object({
    role: roleSchema.optional(),
    isActive: z.boolean().optional(),
    revokeSessions: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, "No changes were supplied");

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});
