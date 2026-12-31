import path from "node:path";
import { ApiError } from "./errors";

export const MAX_DOCUMENT_SIZE_MB = 10;
export const ALLOWED_DOCUMENT_FORMATS = ["pdf", "jpg", "jpeg", "png"] as const;
export const KYC_DOCUMENT_FORMATS = ["pdf", "jpg", "jpeg", "png", "heic"] as const;
export type DocumentFormat = (typeof KYC_DOCUMENT_FORMATS)[number];

type DetectedMime = "application/pdf" | "image/jpeg" | "image/png" | "image/heic";

const MIME_BY_EXTENSION: Record<string, DetectedMime> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".heic": "image/heic",
};

const FORMATS_BY_MIME: Record<DetectedMime, string[]> = {
  "application/pdf": ["pdf"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/heic": ["heic"],
};

const HEIC_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs", "mif1", "msf1"]);

export function detectDocumentMime(bytes: Buffer): DetectedMime | null {
  if (bytes.length >= 5 && bytes.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(4, 8).toString("ascii") === "ftyp" &&
    HEIC_BRANDS.has(bytes.subarray(8, 12).toString("ascii").toLowerCase())
  ) {
    return "image/heic";
  }
  return null;
}

/** Keep only a simple base filename. Never trust a browser-provided path. */
export function sanitizeDocumentFilename(name: string): string {
  const base = path.basename(String(name ?? "").replaceAll("\\", "/"));
  const cleaned = base.replace(/[^A-Za-z0-9._-]/g, "_").replace(/^\.+/, "").slice(0, 120);
  return cleaned || "buyer-document";
}

export function normalizeAllowedFormats(formats: string[] | null | undefined): string[] {
  const input = (formats ?? []).map((format) => format.trim().toLowerCase()).filter(Boolean);
  if (input.length === 0) return [...ALLOWED_DOCUMENT_FORMATS];
  return Array.from(new Set(input));
}

export interface ValidatedDocument {
  mime: DetectedMime;
  format: string;
  safeName: string;
  sizeBytes: number;
}

export function validateDocumentUpload(input: {
  bytes: Buffer;
  filename: string;
  declaredMime?: string | null;
  maxSizeMb?: number | null;
  allowedFormats?: string[] | null;
}): ValidatedDocument {
  const maxSizeMb = input.maxSizeMb ?? MAX_DOCUMENT_SIZE_MB;
  if (!Number.isFinite(maxSizeMb) || maxSizeMb < 1 || maxSizeMb > 25) {
    throw new ApiError(422, "The document size limit is not valid.");
  }
  if (input.bytes.length < 1) throw new ApiError(422, "Choose a file to upload.");
  if (input.bytes.length > maxSizeMb * 1024 * 1024) {
    throw new ApiError(413, `The file must be ${maxSizeMb} MB or smaller.`);
  }

  const detected = detectDocumentMime(input.bytes);
  if (!detected) {
    throw new ApiError(422, "Only valid PDF, JPEG, PNG or HEIC documents are accepted.");
  }

  const safeName = sanitizeDocumentFilename(input.filename);
  const extension = path.extname(safeName).toLowerCase();
  if (!extension || !MIME_BY_EXTENSION[extension]) {
    throw new ApiError(422, "The file must have a .pdf, .jpg, .jpeg, .png or .heic extension.");
  }
  if (MIME_BY_EXTENSION[extension] !== detected) {
    throw new ApiError(422, "The file extension does not match the file contents.");
  }

  const declaredRaw = (input.declaredMime ?? "").trim().toLowerCase();
  const declared = declaredRaw === "image/heif" ? "image/heic" : declaredRaw;
  if (declared && declared !== "application/octet-stream" && declared !== detected) {
    throw new ApiError(422, "The file type does not match the file contents.");
  }

  const allowed = normalizeAllowedFormats(input.allowedFormats).map((item) =>
    item.startsWith(".") ? item.slice(1) : item
  );
  if (!allowed.includes(extension.slice(1))) {
    throw new ApiError(422, `Allowed formats for this upload: ${allowed.join(", ")}.`);
  }
  const format = FORMATS_BY_MIME[detected][0];
  return { mime: detected, format, safeName, sizeBytes: input.bytes.length };
}
