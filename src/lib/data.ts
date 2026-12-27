import { unstable_cache } from "next/cache";
import { prisma } from "./prisma";
import { CACHE_TAGS } from "./types";

// Cached public data getters. Every admin mutation revalidates the matching
// tag (see src/lib/cache.ts), so the public site and 3D page pick up changes
// on the next request.

export const getSettings = unstable_cache(
  async () => prisma.siteSettings.findUnique({ where: { id: "default" } }),
  ["almasi-settings"],
  { tags: [CACHE_TAGS.settings] }
);

export const getResidences = unstable_cache(
  async () => prisma.residence.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
  ["almasi-residences"],
  { tags: [CACHE_TAGS.residences] }
);

export const getPublishedGallery = unstable_cache(
  async () =>
    prisma.galleryItem.findMany({
      where: { isPublished: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    }),
  ["almasi-gallery"],
  { tags: [CACHE_TAGS.gallery] }
);

export const getTourSlides = unstable_cache(
  async () => prisma.tourSlide.findMany({ orderBy: { orderIndex: "asc" } }),
  ["almasi-tour"],
  { tags: [CACHE_TAGS.tour] }
);

export const getPois = unstable_cache(
  async () => prisma.poi.findMany({ orderBy: [{ sortOrder: "asc" }, { distanceMeters: "asc" }] }),
  ["almasi-pois"],
  { tags: [CACHE_TAGS.location] }
);

export const getMilestones = unstable_cache(
  async () => prisma.paymentMilestone.findMany({ orderBy: { orderIndex: "asc" } }),
  ["almasi-milestones"],
  { tags: [CACHE_TAGS.buying] }
);

export const getPublishedFaqs = unstable_cache(
  async () =>
    prisma.faqItem.findMany({ where: { isPublished: true }, orderBy: { orderIndex: "asc" } }),
  ["almasi-faqs"],
  { tags: [CACHE_TAGS.buying] }
);

export const getAmenities = unstable_cache(
  async () => prisma.amenityItem.findMany({ orderBy: { slotKey: "asc" } }),
  ["almasi-amenities"],
  { tags: [CACHE_TAGS.amenities] }
);
