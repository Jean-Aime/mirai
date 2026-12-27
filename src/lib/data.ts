import { unstable_cache } from "next/cache";
import { prisma } from "./prisma";
import { CACHE_TAGS } from "./types";
import { isFrontendOnly } from "./demo-mode";
import {
  DEMO_AMENITIES,
  DEMO_FAQS,
  DEMO_GALLERY,
  DEMO_MILESTONES,
  DEMO_POIS,
  DEMO_RESIDENCES,
  DEMO_SETTINGS,
  DEMO_TOUR_SLIDES,
} from "./demo-data";

// Cached public data getters. Every admin mutation revalidates the matching
// tag (see src/lib/cache.ts), so the public site and 3D page pick up changes
// on the next request.

const getCachedSettings = unstable_cache(
  async () => prisma.siteSettings.findUnique({ where: { id: "default" } }),
  ["almasi-settings"],
  { tags: [CACHE_TAGS.settings] }
);

export async function getSettings() {
  return isFrontendOnly() ? DEMO_SETTINGS : getCachedSettings();
}

const getCachedResidences = unstable_cache(
  async () => prisma.residence.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
  ["almasi-residences"],
  { tags: [CACHE_TAGS.residences] }
);

export async function getResidences() {
  return isFrontendOnly() ? DEMO_RESIDENCES : getCachedResidences();
}

const getCachedPublishedGallery = unstable_cache(
  async () =>
    prisma.galleryItem.findMany({
      where: { isPublished: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    }),
  ["almasi-gallery"],
  { tags: [CACHE_TAGS.gallery] }
);

export async function getPublishedGallery() {
  return isFrontendOnly() ? DEMO_GALLERY : getCachedPublishedGallery();
}

const getCachedTourSlides = unstable_cache(
  async () => prisma.tourSlide.findMany({ orderBy: { orderIndex: "asc" } }),
  ["almasi-tour"],
  { tags: [CACHE_TAGS.tour] }
);

export async function getTourSlides() {
  return isFrontendOnly() ? DEMO_TOUR_SLIDES : getCachedTourSlides();
}

const getCachedPois = unstable_cache(
  async () => prisma.poi.findMany({ orderBy: [{ sortOrder: "asc" }, { distanceMeters: "asc" }] }),
  ["almasi-pois"],
  { tags: [CACHE_TAGS.location] }
);

export async function getPois() {
  return isFrontendOnly() ? DEMO_POIS : getCachedPois();
}

const getCachedMilestones = unstable_cache(
  async () => prisma.paymentMilestone.findMany({ orderBy: { orderIndex: "asc" } }),
  ["almasi-milestones"],
  { tags: [CACHE_TAGS.buying] }
);

export async function getMilestones() {
  return isFrontendOnly() ? DEMO_MILESTONES : getCachedMilestones();
}

const getCachedPublishedFaqs = unstable_cache(
  async () =>
    prisma.faqItem.findMany({ where: { isPublished: true }, orderBy: { orderIndex: "asc" } }),
  ["almasi-faqs"],
  { tags: [CACHE_TAGS.buying] }
);

export async function getPublishedFaqs() {
  return isFrontendOnly() ? DEMO_FAQS : getCachedPublishedFaqs();
}

const getCachedAmenities = unstable_cache(
  async () => prisma.amenityItem.findMany({ orderBy: { slotKey: "asc" } }),
  ["almasi-amenities"],
  { tags: [CACHE_TAGS.amenities] }
);

export async function getAmenities() {
  return isFrontendOnly() ? DEMO_AMENITIES : getCachedAmenities();
}
