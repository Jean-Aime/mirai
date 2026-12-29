import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const blob = vi.hoisted(() => ({
  del: vi.fn(),
  get: vi.fn(),
  put: vi.fn(),
}));

vi.mock("@vercel/blob", () => blob);

import { deleteBuyerDocument, readBuyerDocument, storeBuyerDocument } from "@/lib/buyer-document-storage";
import { deleteObjectByUrl, storageMode, storeObject } from "@/lib/storage";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL_BLOB_PUBLIC_READ_WRITE_TOKEN", "public-token");
  vi.stubEnv("VERCEL_BLOB_PRIVATE_READ_WRITE_TOKEN", "private-token");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Vercel Blob storage", () => {
  it("uses the public store for media uploads and deletes", async () => {
    blob.put.mockResolvedValue({
      pathname: "gallery/image.webp",
      url: "https://store.public.blob.vercel-storage.com/gallery/image.webp",
    });

    expect(storageMode()).toBe("vercel-blob");
    const url = await storeObject("gallery/image.webp", Buffer.from("image"), "image/webp");
    await deleteObjectByUrl(url);

    expect(blob.put).toHaveBeenCalledWith(
      "gallery/image.webp",
      Buffer.from("image"),
      expect.objectContaining({ access: "public", token: "public-token" })
    );
    expect(blob.del).toHaveBeenCalledWith(url, { token: "public-token" });
  });

  it("encrypts files before storing them in the private store and supports authenticated reads", async () => {
    const encrypted = Buffer.from("encrypted-document");
    const pathname = "buyer-documents/123e4567-e89b-42d3-a456-426614174000.enc";
    blob.put.mockResolvedValue({ pathname });
    blob.get.mockResolvedValue({
      statusCode: 200,
      stream: new Response(encrypted).body,
      blob: {},
    });

    const key = await storeBuyerDocument(encrypted);
    const downloaded = await readBuyerDocument(key);
    await deleteBuyerDocument(key);

    expect(key).toBe(pathname);
    expect(blob.put).toHaveBeenCalledWith(
      expect.stringMatching(/^buyer-documents\/[a-f0-9-]{36}\.enc$/i),
      encrypted,
      expect.objectContaining({ access: "private", token: "private-token" })
    );
    expect(downloaded).toEqual(encrypted);
    expect(blob.get).toHaveBeenCalledWith(pathname, {
      access: "private",
      token: "private-token",
      useCache: false,
    });
    expect(blob.del).toHaveBeenCalledWith(pathname, { token: "private-token" });
  });

  it("refuses private uploads outside development when private storage is not configured", async () => {
    vi.stubEnv("VERCEL_BLOB_PRIVATE_READ_WRITE_TOKEN", "");

    await expect(storeBuyerDocument(Buffer.from("encrypted"))).rejects.toMatchObject({
      status: 503,
    });
  });
});
