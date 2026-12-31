import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  randomInt,
} from "node:crypto";
import { Secret, TOTP } from "otpauth";
import QRCode from "qrcode";

const ISSUER = "MIRAI Golf View Apartment";
const PERIOD_SECONDS = 30;

function keyFor(purpose: string): Buffer {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must contain at least 32 characters for buyer account security.");
  }
  return Buffer.from(
    hkdfSync("sha256", Buffer.from(secret), Buffer.from("mirai-buyer-portal"), Buffer.from(purpose), 32)
  );
}

export function newTwoFactorSecret(): string {
  return new Secret({ size: 20 }).base32;
}

export function createBuyerInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashBuyerInvitationToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("base64url");
}

// One-time account action links (email verification and password reset).
export const createBuyerActionToken = createBuyerInvitationToken;
export const hashBuyerActionToken = hashBuyerInvitationToken;

export function createBuyerEmailOtp(): string {
  return randomInt(1_000_000).toString().padStart(6, "0");
}

export function hashBuyerEmailOtp(buyerId: string, code: string): string {
  return createHmac("sha256", keyFor("email-verification-otp"))
    .update(`${buyerId}\u0000${code.trim()}`, "utf8")
    .digest("base64url");
}

// 8-character Buyer ID. It is shown on the dashboard and used as the opening
// password for final PDFs, so ambiguous characters are left out.
const BUYER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function createBuyerCode(length = 8): string {
  let code = "";
  for (let index = 0; index < length; index += 1) {
    code += BUYER_CODE_ALPHABET[randomInt(BUYER_CODE_ALPHABET.length)];
  }
  return code;
}

export function hashBuyerCommitmentCode(buyerId: string, code: string): string {
  return createHmac("sha256", keyFor("commitment-letter-code"))
    .update(`${buyerId}\u0000${code.trim()}`, "utf8")
    .digest("base64url");
}

/** Decode a drawn-signature PNG data URL into bytes. */
export function decodeSignaturePng(dataUrl: string): Buffer {
  const prefix = "data:image/png;base64,";
  if (!dataUrl.startsWith(prefix)) throw new Error("Signature must be a PNG image.");
  return Buffer.from(dataUrl.slice(prefix.length), "base64");
}

export function createTwoFactorUri(email: string, secret: string): string {
  return new TOTP({
    issuer: ISSUER,
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: PERIOD_SECONDS,
    secret: Secret.fromBase32(secret),
  }).toString();
}

export async function createQrDataUrl(uri: string): Promise<string> {
  return QRCode.toDataURL(uri, { errorCorrectionLevel: "M", margin: 2, width: 240 });
}

export function encryptTwoFactorSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor("totp-encryption"), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${ciphertext.toString("base64url")}`;
}

export function decryptTwoFactorSecret(value: string): string {
  const [version, ivText, tagText, ciphertextText] = value.split(".");
  if (version !== "v1" || !ivText || !tagText || !ciphertextText) {
    throw new Error("Stored two-factor secret has an unsupported format.");
  }
  const decipher = createDecipheriv("aes-256-gcm", keyFor("totp-encryption"), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextText, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function encryptBuyerDocument(plaintext: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor("document-encryption"), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([Buffer.from("MRD1"), iv, cipher.getAuthTag(), ciphertext]);
}

export function decryptBuyerDocument(encrypted: Buffer): Buffer {
  if (encrypted.length < 32 || encrypted.subarray(0, 4).toString("ascii") !== "MRD1") {
    throw new Error("Stored buyer document has an unsupported format.");
  }
  const iv = encrypted.subarray(4, 16);
  const tag = encrypted.subarray(16, 32);
  const decipher = createDecipheriv("aes-256-gcm", keyFor("document-encryption"), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted.subarray(32)), decipher.final()]);
}

export function validateTotp(secret: string, token: string, lastAcceptedStep: number): number | null {
  const totp = new TOTP({
    issuer: ISSUER,
    secret: Secret.fromBase32(secret),
    digits: 6,
    period: PERIOD_SECONDS,
  });
  const delta = totp.validate({
    token: token.replace(/\s+/g, ""),
    window: 1,
    afterCounter: lastAcceptedStep,
  });
  if (delta === null) return null;
  return Math.floor(Date.now() / (PERIOD_SECONDS * 1000)) + delta;
}

export function generateRecoveryCodes(): { codes: string[]; hashes: string[] } {
  const codes = Array.from({ length: 10 }, () => {
    const raw = randomBytes(10).toString("hex").toUpperCase();
    return raw.replace(/(.{4})/g, "$1-").slice(0, -1);
  });
  return { codes, hashes: codes.map(hashRecoveryCode) };
}

export function hashRecoveryCode(code: string): string {
  const normalized = code.replace(/[^a-z0-9]/gi, "").toUpperCase();
  return createHmac("sha256", keyFor("recovery-codes")).update(normalized).digest("base64url");
}
