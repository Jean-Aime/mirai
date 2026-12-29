import { beforeEach, describe, expect, it, vi } from "vitest";
import { Secret, TOTP } from "otpauth";
import {
  decryptBuyerDocument,
  decryptTwoFactorSecret,
  encryptBuyerDocument,
  encryptTwoFactorSecret,
  createBuyerInvitationToken,
  createBuyerEmailOtp,
  generateRecoveryCodes,
  hashBuyerInvitationToken,
  hashBuyerEmailOtp,
  hashRecoveryCode,
  validateTotp,
} from "@/lib/buyer-security";

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "test-auth-secret-for-mirai-buyer-portal-security");
});

describe("buyer account security helpers", () => {
  it("encrypts and decrypts TOTP secrets and rejects tampering", () => {
    const encrypted = encryptTwoFactorSecret("JBSWY3DPEHPK3PXP");
    expect(decryptTwoFactorSecret(encrypted)).toBe("JBSWY3DPEHPK3PXP");
    expect(() => decryptTwoFactorSecret(`${encrypted.slice(0, -2)}xx`)).toThrow();
  });

  it("encrypts private buyer documents and rejects corrupted ciphertext", () => {
    const original = Buffer.from("%PDF-1.7 sample document");
    const encrypted = encryptBuyerDocument(original);
    expect(encrypted.equals(original)).toBe(false);
    expect(decryptBuyerDocument(encrypted)).toEqual(original);

    const tampered = Buffer.from(encrypted);
    tampered[tampered.length - 1] ^= 0xff;
    expect(() => decryptBuyerDocument(tampered)).toThrow();
  });

  it("accepts a current authenticator token only once", () => {
    const secret = new Secret({ size: 20 });
    const token = new TOTP({ secret }).generate();
    const acceptedStep = validateTotp(secret.base32, token, -1);

    expect(acceptedStep).not.toBeNull();
    expect(validateTotp(secret.base32, token, acceptedStep!)).toBeNull();
    expect(validateTotp(secret.base32, "000000", -1)).toBeNull();
  });

  it("creates distinct one-time recovery codes and hashes normalized input", () => {
    const { codes, hashes } = generateRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    expect(new Set(hashes).size).toBe(10);
    const firstCode = codes[0];
    expect(firstCode).toBeDefined();
    if (firstCode) expect(hashRecoveryCode(firstCode)).toBe(hashRecoveryCode(firstCode.replace(/-/g, "")));
  });

  it("creates high-entropy invitation tokens and stores only deterministic hashes", () => {
    const first = createBuyerInvitationToken();
    const second = createBuyerInvitationToken();

    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second).not.toBe(first);
    expect(hashBuyerInvitationToken(first)).toBe(hashBuyerInvitationToken(first));
    expect(hashBuyerInvitationToken(first)).not.toBe(first);
    expect(hashBuyerInvitationToken(first)).not.toBe(hashBuyerInvitationToken(second));
  });

  it("creates six-digit email codes and hashes them with buyer-specific HMACs", () => {
    const code = createBuyerEmailOtp();
    expect(code).toMatch(/^\d{6}$/);
    expect(hashBuyerEmailOtp("buyer-1", code)).toBe(hashBuyerEmailOtp("buyer-1", code));
    expect(hashBuyerEmailOtp("buyer-1", code)).not.toBe(code);
    expect(hashBuyerEmailOtp("buyer-2", code)).not.toBe(hashBuyerEmailOtp("buyer-1", code));
  });
});
