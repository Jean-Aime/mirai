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

const PUBLIC_IMAGES = {
  exterior: "/hero-section.jpeg",
  fitnessStudio: "/images/mirai-gym.webp",
  penthouseLiving: "/images/mirai-living.webp",
} as const;

function isLegacySeedImage(url: string | null | undefined) {
  return Boolean(url?.startsWith("/images/seed/") && !url.startsWith("/images/seed/mirai-"));
}

// Cached public data getters. Every admin mutation revalidates the matching
// tag (see src/lib/cache.ts), so the public site and 3D page pick up changes
// on the next request.

const getCachedSettings = unstable_cache(
  async () => prisma.siteSettings.findUnique({ where: { id: "default" } }),
  ["almasi-settings-v4"],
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
  const residences = isFrontendOnly() ? DEMO_RESIDENCES : await getCachedResidences();
  return residences.map((residence) =>
    isLegacySeedImage(residence.thumbnailUrl)
      ? { ...residence, thumbnailUrl: PUBLIC_IMAGES.penthouseLiving }
      : residence
  );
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
  const gallery = isFrontendOnly() ? DEMO_GALLERY : await getCachedPublishedGallery();
  const legacySeedItems = gallery.some(
    (item) => item.id.startsWith("seed-") && isLegacySeedImage(item.imageUrl)
  );
  if (!legacySeedItems) return gallery;

  const replacements = [
    {
      id: "seed-exterior",
      title: "MIRAI Golf View Residence",
      category: "EXTERIOR" as const,
      imageUrl: PUBLIC_IMAGES.exterior,
      sortOrder: 0,
    },
    {
      id: "seed-gym",
      title: "Fitness Studio",
      category: "LIFESTYLE" as const,
      imageUrl: PUBLIC_IMAGES.fitnessStudio,
      sortOrder: 1,
    },
    {
      id: "seed-living",
      title: "Penthouse Living Room",
      category: "INTERIORS" as const,
      imageUrl: PUBLIC_IMAGES.penthouseLiving,
      sortOrder: 2,
    },
  ];
  const featured = replacements.flatMap((replacement) => {
    const item = gallery.find((candidate) => candidate.id === replacement.id);
    return item ? [{ ...item, ...replacement }] : [];
  });
  return [...gallery.filter((item) => !item.id.startsWith("seed-")), ...featured].sort(
    (a, b) => a.sortOrder - b.sortOrder
  );
}

const getCachedTourSlides = unstable_cache(
  async () => prisma.tourSlide.findMany({ orderBy: { orderIndex: "asc" } }),
  ["almasi-tour"],
  { tags: [CACHE_TAGS.tour] }
);

export async function getTourSlides() {
  const slides = isFrontendOnly() ? DEMO_TOUR_SLIDES : await getCachedTourSlides();
  const firstSlide = slides.find((slide) => slide.id === "tour-1");
  if (!firstSlide || !isLegacySeedImage(firstSlide.imageUrl)) {
    return slides.filter((slide) => !slide.id.startsWith("tour-") || !isLegacySeedImage(slide.imageUrl));
  }

  const replacements = [
    {
      id: "tour-1",
      orderIndex: 1,
      eyebrow: "MIRAI GOLF VIEW RESIDENCE",
      title: "The Residence",
      subtitle: "A contemporary residence set among Kigali's green hills.",
      imageUrl: PUBLIC_IMAGES.exterior,
    },
    {
      id: "tour-2",
      orderIndex: 2,
      eyebrow: "FITNESS & WELLNESS",
      title: "Fitness Studio",
      subtitle: "A light-filled gym with warm timber finishes and garden views.",
      imageUrl: PUBLIC_IMAGES.fitnessStudio,
    },
    {
      id: "tour-3",
      orderIndex: 3,
      eyebrow: "PENTHOUSE INTERIORS",
      title: "Penthouse Living Room",
      subtitle: "A warm, open living space framed by panoramic Kigali views.",
      imageUrl: PUBLIC_IMAGES.penthouseLiving,
    },
  ];
  const featured = replacements.flatMap((replacement) => {
    const slide = slides.find((candidate) => candidate.id === replacement.id);
    return slide ? [{ ...slide, ...replacement }] : [];
  });
  return [...slides.filter((slide) => !slide.id.startsWith("tour-")), ...featured].sort(
    (a, b) => a.orderIndex - b.orderIndex
  );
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
  ["almasi-milestones-v2"],
  { tags: [CACHE_TAGS.buying] }
);

export async function getMilestones() {
  return isFrontendOnly() ? DEMO_MILESTONES : getCachedMilestones();
}

const getCachedPublishedFaqs = unstable_cache(
  async () =>
    prisma.faqItem.findMany({ where: { isPublished: true }, orderBy: { orderIndex: "asc" } }),
  ["almasi-faqs-v2"],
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
  const amenities = isFrontendOnly() ? DEMO_AMENITIES : await getCachedAmenities();
  const legacyHero = amenities.find((amenity) => amenity.slotKey === "hero");
  if (!legacyHero || !isLegacySeedImage(legacyHero.imageUrl)) {
    return amenities.filter((amenity) => !isLegacySeedImage(amenity.imageUrl));
  }

  const replacements = [
    {
      sourceSlot: "slot1",
      slotKey: "hero",
      title: "Fitness Studio",
      subtitle: "A light-filled gym with warm timber finishes and garden views.",
      imageUrl: PUBLIC_IMAGES.fitnessStudio,
    },
    {
      sourceSlot: "slot3",
      slotKey: "slot1",
      title: "Penthouse Living Room",
      subtitle: "A warm, open living space framed by panoramic Kigali views.",
      imageUrl: PUBLIC_IMAGES.penthouseLiving,
    },
    {
      sourceSlot: "slot4",
      slotKey: "slot2",
      title: "MIRAI Golf View Residence",
      subtitle: "The residence and its landscaped Kigali setting.",
      imageUrl: PUBLIC_IMAGES.exterior,
    },
  ];
  const featured = replacements.flatMap((replacement) => {
    const amenity = amenities.find((candidate) => candidate.slotKey === replacement.sourceSlot);
    return amenity
      ? [{ ...amenity, ...replacement }]
      : [];
  });
  return [...amenities.filter((amenity) => !isLegacySeedImage(amenity.imageUrl)), ...featured].sort(
    (a, b) => a.slotKey.localeCompare(b.slotKey)
  );
}
