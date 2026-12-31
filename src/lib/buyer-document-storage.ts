import { del, get, put } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApiError } from "@/lib/errors";

const PRIVATE_DOCUMENT_PREFIX = "buyer-documents/";
const LOCAL_DOCUMENT_ID = /^[a-f0-9-]{36}$/i;

function privateBlobToken(): string | null {
  return process.env.VERCEL_BLOB_PRIVATE_READ_WRITE_TOKEN || null;
}

function localDocumentPath(privateKey: string): string {
  if (!LOCAL_DOCUMENT_ID.test(privateKey)) {
    throw new ApiError(404, "Document not found.");
  }
  return path.join(process.cwd(), ".private", "buyer-documents", `${privateKey}.enc`);
}

export async function storeBuyerDocument(encrypted: Buffer): Promise<string> {
  const id = randomUUID();
  const token = privateBlobToken();
  if (token) {
    const blob = await put(`${PRIVATE_DOCUMENT_PREFIX}${id}.enc`, encrypted, {
      access: "private",
      token,
      contentType: "application/octet-stream",
    });
    return blob.pathname;
  }

  if (process.env.NODE_ENV !== "development") {
    throw new ApiError(503, "Private document storage is not configured.");
  }

  const filePath = localDocumentPath(id);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, encrypted, { flag: "wx" });
  return id;
}

export async function readBuyerDocument(privateKey: string): Promise<Buffer> {
  if (privateKey.startsWith(PRIVATE_DOCUMENT_PREFIX)) {
    const token = privateBlobToken();
    if (!token) throw new ApiError(503, "Private document storage is not configured.");
    if (!/^buyer-documents\/[a-f0-9-]{36}\.enc$/i.test(privateKey)) {
      throw new ApiError(404, "Document not found.");
    }
    const blob = await get(privateKey, { access: "private", token, useCache: false });
    if (!blob || blob.statusCode !== 200) throw new ApiError(404, "Document not found.");
    return Buffer.from(await new Response(blob.stream).arrayBuffer());
  }

  if (process.env.NODE_ENV !== "development") {
    throw new ApiError(503, "Private document storage is not configured.");
  }
  return readFile(localDocumentPath(privateKey));
}

export async function deleteBuyerDocument(privateKey: string): Promise<void> {
  if (privateKey.startsWith(PRIVATE_DOCUMENT_PREFIX)) {
    const token = privateBlobToken();
    if (!token) throw new ApiError(503, "Private document storage is not configured.");
    if (!/^buyer-documents\/[a-f0-9-]{36}\.enc$/i.test(privateKey)) {
      throw new ApiError(404, "Document not found.");
    }
    await del(privateKey, { token });
    return;
  }

  if (process.env.NODE_ENV !== "development") {
    throw new ApiError(503, "Private document storage is not configured.");
  }
  try {
    await unlink(localDocumentPath(privateKey));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return;
    throw error;
  }
}
