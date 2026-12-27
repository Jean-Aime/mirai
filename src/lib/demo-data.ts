import type {
  AmenityItem,
  FaqItem,
  GalleryItem,
  PaymentMilestone,
  Poi,
  Residence,
  SiteSettings,
  TourSlide,
} from "@prisma/client";
import { haversineMeters } from "./geo";

const UPDATED_AT = new Date("2026-01-01T00:00:00.000Z");
const SITE_LAT = -1.9448;
const SITE_LNG = 30.0886;

const hotspots = [
  { id: "building", label: "The Residence", camera: "-38, 22, 38", target: "0, 10, 0" },
  { id: "arrival", label: "Arrival", camera: "10, 4, 18", target: "0, 2, 2" },
  { id: "pool", label: "Pool & Sun Deck", camera: "-14, 5, 14", target: "-10, 1, 6" },
];

export const DEMO_SETTINGS: SiteSettings = {
  id: "default",
  address: "36 KG 2 Ave, Kigali, Rwanda",
  phone: "",
  email: "",
  whatsapp: "",
  facebookUrl: "",
  instagramUrl: "",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=36+KG+2+Ave,+Kigali,+Rwanda",
  siteLat: SITE_LAT,
  siteLng: SITE_LNG,
  handoverLabel: "Q3 2028",
  developerName: "",
  contractorName: "",
  filmUrl: "",
  default3DLighting: "day",
  hotspots,
  buyingSteps: [
    {
      title: "Enquiry & consultation",
      description: "Tell us what you are looking for and meet the sales team.",
    },
    {
      title: "Choose your apartment",
      description: "Compare available layouts, floors and views.",
    },
    {
      title: "Reserve your apartment",
      description: "Review the reservation agreement and payment schedule.",
    },
    {
      title: "Follow construction",
      description: "Receive updates as the project progresses.",
    },
    {
      title: "Handover & keys",
      description: "Inspect your apartment and prepare for move-in.",
    },
  ],
  reservingCopy:
    "### Reserving an apartment\n\nReservation details and payment information will be added when the sales backend is connected.",
  buyingAbroadCopy:
    "### Buying from abroad\n\nRemote viewing and purchase details will be added when the sales backend is connected.",
  privacyMd: `# Privacy Policy

This draft website does not send or store enquiry form submissions. Privacy information will be completed before launch.`,
  termsMd: `# Terms of Use

This website is a visual preview. Apartment details, pricing and availability are illustrative and will be confirmed before launch.`,
  updatedAt: UPDATED_AT,
};

const residences: Residence[] = [];

function addResidence(input: {
  id: string;
  type: Residence["type"];
  bedrooms: number;
  bathrooms: number;
  areaSqm: number;
  floor: number;
  columnSlot: string;
  aspect: string;
  viewLabel: string;
  status: Residence["status"];
  priceUsd: number | null;
  thumbnailUrl: string;
}) {
  residences.push({
    ...input,
    floorLabel: input.floor === 8 ? "Penthouse Level" : `Floor ${input.floor}`,
    meshNodeName: `Unit_${input.id.replace(/[^A-Za-z0-9]/g, "")}`,
    floorPlanUrl: null,
    internalNotes: null,
    reservationExpiresAt: null,
    linkedEnquiryId: null,
    sortOrder: residences.length,
    createdAt: UPDATED_AT,
    updatedAt: UPDATED_AT,
  });
}

for (let floor = 1; floor <= 6; floor += 1) {
  addResidence({
    id: `A${floor}`,
    type: "ONE_BR",
    bedrooms: 1,
    bathrooms: 1,
    areaSqm: 68,
    floor,
    columnSlot: "A",
    aspect: "North-East",
    viewLabel: "Kigali hills",
    status: "AVAILABLE",
    priceUsd: 105000 + (floor - 1) * 2500,
    thumbnailUrl: "/images/seed/living.webp",
  });
}

const bStatuses: { status: Residence["status"]; priceUsd: number | null }[] = [
  { status: "BOOKED", priceUsd: 109000 },
  { status: "BOOKED", priceUsd: 111500 },
  { status: "SOLD", priceUsd: 114000 },
  { status: "UNAVAILABLE", priceUsd: null },
  { status: "UNAVAILABLE", priceUsd: null },
  { status: "UNAVAILABLE", priceUsd: null },
];

for (let floor = 1; floor <= 6; floor += 1) {
  addResidence({
    id: `B${floor}`,
    type: "ONE_BR",
    bedrooms: 1,
    bathrooms: 1,
    areaSqm: 72,
    floor,
    columnSlot: "B",
    aspect: "North-West",
    viewLabel: "City skyline",
    ...bStatuses[floor - 1],
    thumbnailUrl: "/images/seed/living.webp",
  });
}

for (let floor = 1; floor <= 7; floor += 1) {
  const available = floor <= 6;
  addResidence({
    id: `C${floor}`,
    type: "TWO_BR",
    bedrooms: 2,
    bathrooms: 2,
    areaSqm: 112,
    floor,
    columnSlot: "C",
    aspect: "South-East",
    viewLabel: "Kigali hills & gardens",
    status: available ? "AVAILABLE" : "UNAVAILABLE",
    priceUsd: available ? 185000 + (floor - 1) * 3000 : null,
    thumbnailUrl: "/images/seed/kitchen.webp",
  });
}

for (let floor = 1; floor <= 7; floor += 1) {
  const booked = floor === 1;
  addResidence({
    id: `D${floor}`,
    type: "TWO_BR",
    bedrooms: 2,
    bathrooms: 2,
    areaSqm: 118,
    floor,
    columnSlot: "D",
    aspect: "South-West",
    viewLabel: "City & hills",
    status: booked ? "BOOKED" : "UNAVAILABLE",
    priceUsd: booked ? 192000 : null,
    thumbnailUrl: "/images/seed/kitchen.webp",
  });
}

addResidence({
  id: "PH A",
  type: "PENTHOUSE",
  bedrooms: 3,
  bathrooms: 3,
  areaSqm: 210,
  floor: 8,
  columnSlot: "A",
  aspect: "Panoramic",
  viewLabel: "Panoramic city & hills",
  status: "BOOKED",
  priceUsd: 420000,
  thumbnailUrl: "/images/seed/terrace.webp",
});
addResidence({
  id: "PH B",
  type: "PENTHOUSE",
  bedrooms: 3,
  bathrooms: 3,
  areaSqm: 230,
  floor: 8,
  columnSlot: "B",
  aspect: "Panoramic",
  viewLabel: "Panoramic city & hills",
  status: "SOLD",
  priceUsd: 450000,
  thumbnailUrl: "/images/seed/terrace.webp",
});

export const DEMO_RESIDENCES = residences;

const galleryImages = [
  { id: "seed-exterior", title: "The Residence at Dusk", category: "EXTERIOR", image: "exterior" },
  { id: "seed-facade", title: "Travertine & Bronze Facade", category: "ARCHITECTURE", image: "facade" },
  { id: "seed-lobby", title: "Arrival Lounge", category: "AMENITIES", image: "lobby" },
  { id: "seed-living", title: "Living Above Kigali", category: "INTERIORS", image: "living" },
  { id: "seed-kitchen", title: "The Chef's Kitchen", category: "INTERIORS", image: "kitchen" },
  { id: "seed-bedroom", title: "Primary Suite in Morning Light", category: "INTERIORS", image: "bedroom" },
  { id: "seed-terrace", title: "Penthouse Terrace at Golden Hour", category: "RENDERS", image: "terrace" },
  { id: "seed-pool", title: "Garden Pool & Sun Deck", category: "AMENITIES", image: "pool" },
  { id: "seed-gym", title: "Residents' Fitness Studio", category: "LIFESTYLE", image: "gym" },
] satisfies { id: string; title: string; category: GalleryItem["category"]; image: string }[];

export const DEMO_GALLERY: GalleryItem[] = galleryImages.map((item, sortOrder) => ({
  id: item.id,
  title: item.title,
  category: item.category,
  imageUrl: `/images/seed/${item.image}.webp`,
  avifUrl: null,
  width: 1600,
  height: 1000,
  blurDataUrl: null,
  sortOrder,
  isPublished: true,
  createdAt: UPDATED_AT,
  updatedAt: UPDATED_AT,
}));

const tourSlides = [
  { id: "tour-1", title: "Arrival", subtitle: "A private lobby with concierge, travertine walls and warm brass light.", image: "lobby" },
  { id: "tour-2", title: "The Living Room", subtitle: "Full-height glazing frames the hills of Kigali from sunrise to dusk.", image: "living" },
  { id: "tour-3", title: "The Kitchen", subtitle: "Oak, stone and brass: a kitchen made for slow mornings and long dinners.", image: "kitchen" },
  { id: "tour-4", title: "The Primary Suite", subtitle: "A calm retreat in linen, oak and morning light above the city.", image: "bedroom" },
  { id: "tour-5", title: "The Terrace", subtitle: "An infinity pool and lounge terrace above Kimihurura.", image: "terrace" },
  { id: "tour-6", title: "The Residence", subtitle: "Twenty-eight residences. One address in Kimihurura.", image: "exterior" },
];

export const DEMO_TOUR_SLIDES: TourSlide[] = tourSlides.map((slide, index) => ({
  id: slide.id,
  orderIndex: index + 1,
  eyebrow: "PENTHOUSE LEVEL",
  title: slide.title,
  subtitle: slide.subtitle,
  imageUrl: `/images/seed/${slide.image}.webp`,
  updatedAt: UPDATED_AT,
}));

const poiSeed: Pick<Poi, "name" | "category" | "lat" | "lng" | "driveMinutes">[] = [
  { name: "Kigali Convention Centre", category: "BUSINESS", lat: -1.9542, lng: 30.0922, driveMinutes: 6 },
  { name: "Radisson Blu Hotel Kigali", category: "BUSINESS", lat: -1.9528, lng: 30.0915, driveMinutes: 5 },
  { name: "Kigali Marriott Hotel", category: "BUSINESS", lat: -1.9487, lng: 30.0904, driveMinutes: 4 },
  { name: "Question Coffee Gishushu", category: "LEISURE", lat: -1.9538, lng: 30.0806, driveMinutes: 5 },
  { name: "Inzora Rooftop Café", category: "LEISURE", lat: -1.943, lng: 30.0902, driveMinutes: 3 },
  { name: "Kimihurura Wellness & Fitness", category: "LEISURE", lat: -1.9462, lng: 30.0874, driveMinutes: 2 },
  { name: "Simba Supermarket Kimihurura", category: "SHOPPING", lat: -1.9477, lng: 30.0896, driveMinutes: 3 },
  { name: "Kigali Heights Mall", category: "SHOPPING", lat: -1.9533, lng: 30.0885, driveMinutes: 5 },
  { name: "Embassy of the United States", category: "EMBASSY", lat: -1.9384, lng: 30.0812, driveMinutes: 6 },
  { name: "Embassy of Kenya", category: "EMBASSY", lat: -1.947, lng: 30.0838, driveMinutes: 3 },
  { name: "Embassy of Germany", category: "EMBASSY", lat: -1.9418, lng: 30.0852, driveMinutes: 3 },
  { name: "Lycée Français de Kigali", category: "SCHOOL", lat: -1.9512, lng: 30.0761, driveMinutes: 7 },
  { name: "International School of Kigali", category: "SCHOOL", lat: -1.956, lng: 30.0768, driveMinutes: 8 },
  { name: "Kigali International Airport", category: "AIRPORT", lat: -1.9686, lng: 30.1395, driveMinutes: 18 },
];

export const DEMO_POIS: Poi[] = poiSeed.map((poi, sortOrder) => ({
  id: `poi-${sortOrder + 1}`,
  ...poi,
  distanceMeters: haversineMeters(SITE_LAT, SITE_LNG, poi.lat, poi.lng),
  sortOrder,
  updatedAt: UPDATED_AT,
}));

const milestoneSeed = [
  { percentage: 30, title: "Reservation", subtitle: "Sign the reservation agreement and secure your residence." },
  { percentage: 30, title: "Structure", subtitle: "Paid when the building structure is complete." },
  { percentage: 30, title: "Finishing", subtitle: "Paid as interiors, fittings and facades are completed." },
  { percentage: 10, title: "Handover", subtitle: "Paid at handover, when the keys are yours." },
];

export const DEMO_MILESTONES: PaymentMilestone[] = milestoneSeed.map((milestone, index) => ({
  id: `ms-${index + 1}`,
  orderIndex: index + 1,
  ...milestone,
  updatedAt: UPDATED_AT,
}));

const faqSeed = [
  {
    question: "Who can buy an apartment at MIRAI Golf View Apartment?",
    answer: "The sales team will guide local, diaspora and international buyers through the purchase process.",
  },
  {
    question: "What is the payment plan?",
    answer: "The draft plan is 30% on reservation, 30% at structure, 30% at finishing and 10% at handover.",
  },
  {
    question: "When will the apartments be handed over?",
    answer: "The current draft handover target is Q3 2028.",
  },
  {
    question: "Can I buy from abroad?",
    answer: "Remote viewing and purchase details will be confirmed when the sales backend is connected.",
  },
  {
    question: "How do I secure a unit?",
    answer: "Reservation steps and availability will be confirmed by the sales team before launch.",
  },
  {
    question: "Are there additional costs?",
    answer: "All costs will be confirmed in the final apartment documents.",
  },
  {
    question: "Are the images and 3D tour final?",
    answer: "No. Images and the interactive model are illustrative draft materials.",
  },
];

export const DEMO_FAQS: FaqItem[] = faqSeed.map((faq, index) => ({
  id: `faq-${index + 1}`,
  orderIndex: index + 1,
  ...faq,
  isPublished: true,
  updatedAt: UPDATED_AT,
}));

const amenitySeed = [
  { slotKey: "hero", title: "Pool & Sun Deck", subtitle: "An infinity-edge pool wrapped in tropical gardens, with loungers for slow afternoons.", image: "pool" },
  { slotKey: "slot1", title: "Fitness Studio", subtitle: "A light-filled gym with hillside views and space for yoga and strength training.", image: "gym" },
  { slotKey: "slot2", title: "Concierge & Arrival Lounge", subtitle: "A staffed lobby, secure entry and package handling, every day of the week.", image: "lobby" },
  { slotKey: "slot3", title: "Residents' Lounge", subtitle: "A quiet shared living room for reading, meetings and celebrations.", image: "living" },
  { slotKey: "slot4", title: "Landscaped Gardens", subtitle: "Terraced tropical gardens and shaded paths through the whole site.", image: "facade" },
];

export const DEMO_AMENITIES: AmenityItem[] = amenitySeed.map((amenity) => ({
  id: amenity.slotKey,
  slotKey: amenity.slotKey,
  title: amenity.title,
  subtitle: amenity.subtitle,
  imageUrl: `/images/seed/${amenity.image}.webp`,
  updatedAt: UPDATED_AT,
}));
