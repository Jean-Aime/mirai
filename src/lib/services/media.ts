import crypto from "node:crypto";
import sharp from "sharp";
import type { Metadata as SharpMetadata } from "sharp";
import type { GalleryCategory, Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { ApiError } from "../errors";
import { assertPermission } from "../rbac";
import { logAudit, snapshot } from "../audit";
import { revalidateTags } from "../cache";
import { storeObject, deleteObjectByUrl } from "../storage";
import {
  MIN_GALLERY_UPLOAD_WIDTH,
  galleryCreateSchema,
  galleryUpdateSchema,
  mediaConfigSchema,
  tourSaveSchema,
} from "../validators";
import { slugify } from "../format";
import { CACHE_TAGS, type Actor } from "../types";
import type { ServiceMeta } from "./residences";

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp", "avif", "heif", "gif", "tiff"]);

/**
 * Validate, process (WebP + AVIF + blur placeholder) and store a gallery upload.
 * Rejects files narrower than 1600px and raw filename / camera export titles.
 */
export async function addGalleryItemFromBuffer(
  actor: Actor,
  params: { buffer: Buffer; filename: string; title: string; category: string; isPublished?: boolean },
  meta: ServiceMeta = {}
) {
  assertPermission(actor, "editMedia");

  if (!params.buffer || params.buffer.length === 0) {
    throw new ApiError(422, "No image file was received.");
  }
  if (params.buffer.length > MAX_UPLOAD_BYTES) {
    throw new ApiError(413, "Image must be 20 MB or smaller.");
  }

  let imageMeta: SharpMetadata;
  try {
    imageMeta = await sharp(params.buffer).metadata();
  } catch {
    throw new ApiError(422, "The uploaded file is not a valid image.");
  }

  if (!imageMeta.format || !ALLOWED_FORMATS.has(imageMeta.format)) {
    throw new ApiError(422, "Unsupported image format. Use JPG, PNG, WebP or AVIF.");
  }

  const width = imageMeta.width ?? 0;
  const height = imageMeta.height ?? 0;
  if (width < MIN_GALLERY_UPLOAD_WIDTH) {
    throw new ApiError(
      422,
      `Image is ${width}px wide. Uploads must be at least ${MIN_GALLERY_UPLOAD_WIDTH}px wide so the gallery stays sharp.`
    );
  }

  const filename = (params.filename ?? "").trim();
  const title = (params.title ?? "").trim();
  const baseName = filename.replace(/\.[^.]+$/, "").trim().toLowerCase();

  if (title.toLowerCase() === baseName || title.toLowerCase() === filename.toLowerCase()) {
    throw new ApiError(422, "Use a descriptive title, not the original file name.");
  }

  const parsed = galleryCreateSchema.parse({
    title,
    category: params.category,
    isPublished: params.isPublished ?? true,
  });

  const keyBase = `gallery/${Date.now()}-${slugify(parsed.title).slice(0, 44) || "image"}-${crypto
    .randomBytes(4)
    .toString("hex")}`;

  const resized = sharp(params.buffer, { failOn: "none" })
    .rotate()
    .resize({ width: Math.min(width, 2400), withoutEnlargement: true });

  const webp = await resized.clone().webp({ quality: 82 }).toBuffer();
  const avif = await resized.clone().avif({ quality: 50 }).toBuffer();
  const outMeta = await sharp(webp).metadata();
  const blur = await sharp(params.buffer, { failOn: "none" })
    .rotate()
    .resize({ width: 16 })
    .webp({ quality: 30 })
    .toBuffer();

  const [imageUrl, avifUrl] = await Promise.all([
    storeObject(`${keyBase}.webp`, webp, "image/webp"),
    storeObject(`${keyBase}.avif`, avif, "image/avif"),
  ]);

  const last = await prisma.galleryItem.aggregate({ _max: { sortOrder: true } });
  const created = await prisma.galleryItem.create({
    data: {
      title: parsed.title,
      category: parsed.category as GalleryCategory,
      imageUrl,
      avifUrl,
      width: outMeta.width ?? width,
      height: outMeta.height ?? height,
      blurDataUrl: `data:image/webp;base64,${blur.toString("base64")}`,
      sortOrder: (last._max.sortOrder ?? -1) + 1,
      isPublished: parsed.isPublished,
    },
  });

  await logAudit(prisma, {
    actor,
    entityType: "GalleryItem",
    entityId: created.id,
    action: "CREATE",
    after: snapshot(created),
    ipAddress: meta.ip ?? null,
  });
  await revalidateTags([CACHE_TAGS.gallery]);
  return created;
}

export async function updateGalleryItem(
  actor: Actor,
  id: string,
  rawInput: unknown,
  meta: ServiceMeta = {}
) {
  assertPermission(actor, "editMedia");
  const input = galleryUpdateSchema.parse(rawInput);
  const ids = Object.keys(input);

  const existing = await prisma.galleryItem.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Gallery item not found.");

  const data: Prisma.GalleryItemUncheckedUpdateInput = {};
  for (const key of ids) {
    if (key === "title") data.title = input.title;
    if (key === "category") data.category = input.category;
    if (key === "isPublished") data.isPublished = input.isPublished;
    if (key === "sortOrder") data.sortOrder = input.sortOrder;
  }

  const before = snapshot(existing);
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.galleryItem.update({ where: { id }, data });
    await logAudit(tx, {
      actor,
      entityType: "GalleryItem",
      entityId: id,
      action: "UPDATE",
      before,
      after: snapshot(row),
      ipAddress: meta.ip ?? null,
    });
    return row;
  });

  await revalidateTags([CACHE_TAGS.gallery]);
  return updated;
}

export async function deleteGalleryItem(actor: Actor, id: string, meta: ServiceMeta = {}) {
  assertPermission(actor, "editMedia");
  const existing = await prisma.galleryItem.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Gallery item not found.");

  const before = snapshot(existing);
  await prisma.$transaction(async (tx) => {
    await tx.galleryItem.delete({ where: { id } });
    await logAudit(tx, {
      actor,
      entityType: "GalleryItem",
      entityId: id,
      action: "DELETE",
      before,
      ipAddress: meta.ip ?? null,
    });
  });

  await deleteObjectByUrl(existing.imageUrl);
  await deleteObjectByUrl(existing.avifUrl);
  await revalidateTags([CACHE_TAGS.gallery]);
  return { id };
}

/** Save the 6 penthouse tour frames (order, copy and image). */
export async function saveTourSlides(actor: Actor, rawInput: unknown, meta: ServiceMeta = {}) {
  assertPermission(actor, "editMedia");
  const { slides } = tourSaveSchema.parse(rawInput);

  const indexes = slides.map((s) => s.orderIndex);
  if (new Set(indexes).size !== indexes.length) {
    throw new ApiError(422, "Each tour frame needs a unique position number.");
  }

  const existing = await prisma.tourSlide.findMany({ orderBy: { orderIndex: "asc" } });
  const existingById = new Map(existing.map((s) => [s.id, s]));
  for (const slide of slides) {
    if (!existingById.has(slide.id)) throw new ApiError(404, "A tour frame no longer exists. Reload the page.");
  }

  const saved = await prisma.$transaction(async (tx) => {
    const rows = [];
    for (const slide of slides) {
      const before = existingById.get(slide.id)!;
      const row = await tx.tourSlide.update({
        where: { id: slide.id },
        data: {
          orderIndex: slide.orderIndex,
          eyebrow: slide.eyebrow,
          title: slide.title,
          subtitle: slide.subtitle,
          imageUrl: slide.imageUrl,
        },
      });
      rows.push(row);
      await logAudit(tx, {
        actor,
        entityType: "TourSlide",
        entityId: slide.id,
        action: "UPDATE",
        before: snapshot(before),
        after: snapshot(row),
        ipAddress: meta.ip ?? null,
      });
    }
    return rows;
  });

  await revalidateTags([CACHE_TAGS.tour]);
  return saved;
}

/** Save film URL, default 3D lighting preset and hotspot labels / camera coordinates. */
export async function saveMediaConfig(actor: Actor, rawInput: unknown, meta: ServiceMeta = {}) {
  assertPermission(actor, "editMedia");
  const input = mediaConfigSchema.parse(rawInput);

  const existing = await prisma.siteSettings.findUnique({ where: { id: "default" } });
  if (!existing) throw new ApiError(404, "Site settings are not initialised. Run the seed.");

  const before = {
    filmUrl: existing.filmUrl,
    default3DLighting: existing.default3DLighting,
    hotspots: existing.hotspots,
  };

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.siteSettings.update({
      where: { id: "default" },
      data: {
        filmUrl: input.filmUrl,
        default3DLighting: input.default3DLighting,
        hotspots: input.hotspots as unknown as Prisma.InputJsonValue,
      },
    });
    await logAudit(tx, {
      actor,
      entityType: "SiteSettings",
      entityId: "default",
      action: "UPDATE",
      before,
      after: { filmUrl: row.filmUrl, default3DLighting: row.default3DLighting, hotspots: row.hotspots },
      ipAddress: meta.ip ?? null,
    });
    return row;
  });

  await revalidateTags([CACHE_TAGS.settings, CACHE_TAGS.tour]);
  return updated;
}
