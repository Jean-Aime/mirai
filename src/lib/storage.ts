import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { del as deleteBlob, put as putBlob } from "@vercel/blob";
import fs from "node:fs/promises";
import path from "node:path";

// Prefer Vercel Blob, then S3-compatible storage, with local disk for development.

function vercelBlobToken(): string | null {
  return process.env.VERCEL_BLOB_PUBLIC_READ_WRITE_TOKEN || null;
}

function s3Config() {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_PUBLIC_URL, S3_REGION } =
    process.env;
  if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY || !S3_PUBLIC_URL) {
    return null;
  }
  return {
    endpoint: S3_ENDPOINT,
    bucket: S3_BUCKET,
    publicUrl: S3_PUBLIC_URL.replace(/\/$/, ""),
    region: S3_REGION ?? "auto",
    accessKeyId: S3_ACCESS_KEY_ID,
    secretAccessKey: S3_SECRET_ACCESS_KEY,
  };
}

export function storageMode(): "vercel-blob" | "s3" | "local" {
  if (vercelBlobToken()) return "vercel-blob";
  return s3Config() ? "s3" : "local";
}

export async function storeObject(key: string, body: Buffer, contentType: string): Promise<string> {
  const blobToken = vercelBlobToken();
  if (blobToken) {
    const blob = await putBlob(key, body, {
      access: "public",
      token: blobToken,
      contentType,
      cacheControlMaxAge: 31_536_000,
    });
    return blob.url;
  }

  const config = s3Config();
  if (config) {
    const client = new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    });
    await client.send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: "public, max-age=31536000, immutable",
      })
    );
    return `${config.publicUrl}/${key}`;
  }

  const filePath = path.join(process.cwd(), "public", "uploads", key);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, body);
  return `/uploads/${key}`;
}

/** Best-effort delete of a stored object. */
export async function deleteObjectByUrl(url: string | null | undefined): Promise<void> {
  if (!url) return;
  try {
    const blobToken = vercelBlobToken();
    if (blobToken && url.includes(".public.blob.vercel-storage.com/")) {
      await deleteBlob(url, { token: blobToken });
      return;
    }

    if (url.startsWith("/uploads/")) {
      const relative = url.replace(/^\/uploads\//, "").split("?")[0];
      const filePath = path.join(process.cwd(), "public", "uploads", relative);
      const uploadsRoot = path.join(process.cwd(), "public", "uploads");
      if (filePath.startsWith(uploadsRoot)) await fs.unlink(filePath);
      return;
    }
    const config = s3Config();
    if (config && url.startsWith(`${config.publicUrl}/`)) {
      const key = url.slice(config.publicUrl.length + 1);
      const client = new S3Client({
        region: config.region,
        endpoint: config.endpoint,
        forcePathStyle: true,
        credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
      });
      await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    }
  } catch {
    // Orphaned objects are harmless; the DB record is already gone.
  }
}
