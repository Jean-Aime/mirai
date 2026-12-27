import "dotenv/config";
import path from "node:path";
import sharp from "sharp";
import bcrypt from "bcryptjs";
import {
  PrismaClient,
  type CrmStatus,
  type EnquiryIntent,
  type GalleryCategory,
  type PoiCategory,
  type Role,
  type UnitStatus,
  type UnitType,
} from "@prisma/client";
import { haversineMeters } from "../src/lib/geo";

const prisma = new PrismaClient();
const SEED_PASSWORD = process.env.SEED_PASSWORD || "Almasi#2026";
const SITE_LAT = -1.9448;
const SITE_LNG = 30.0886;
const SEED_DIR = path.join(process.cwd(), "public", "images", "seed");

// ---------------------------------------------------------------------------
// Seed imagery: convert the source art into 1600px WebP with blur placeholders.
// ---------------------------------------------------------------------------

interface SeedImage {
  url: string;
  width: number;
  height: number;
  blur: string;
}

async function prepareImage(name: string): Promise<SeedImage> {
  const source = path.join(SEED_DIR, `${name}.jpg`);
  const target = path.join(SEED_DIR, `${name}.webp`);
  const info = await sharp(source).resize({ width: 1600 }).webp({ quality: 82 }).toFile(target);
  const blur = await sharp(source).resize({ width: 16 }).webp({ quality: 30 }).toBuffer();
  return {
    url: `/images/seed/${name}.webp`,
    width: info.width,
    height: info.height,
    blur: `data:image/webp;base64,${blur.toString("base64")}`,
  };
}

async function main() {
  console.log("Seeding MIRAI Golf View APARTMENT ...");

  const imageNames = [
    "exterior",
    "facade",
    "living",
    "kitchen",
    "bedroom",
    "terrace",
    "lobby",
    "gym",
    "pool",
  ];
  const images: Record<string, SeedImage> = {};
  for (const name of imageNames) {
    images[name] = await prepareImage(name);
  }
  console.log("  ✓ optimised 9 seed images");

  // -------------------------------------------------------------------------
  // Team accounts (invite-only; passwords hashed with bcrypt)
  // -------------------------------------------------------------------------
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);
  const users: { email: string; name: string; role: Role }[] = [
    { email: "admin@almasiresidence.com", name: "Olivier Habimana", role: "SUPER_ADMIN" },
    { email: "sales@almasiresidence.com", name: "Claire Ingabire", role: "SALES_MANAGER" },
    { email: "content@almasiresidence.com", name: "Yves Nkurunziza", role: "CONTENT_EDITOR" },
    { email: "viewer@almasiresidence.com", name: "Board Viewer", role: "VIEWER" },
  ];
  const userIds: Record<string, string> = {};
  for (const user of users) {
    const row = await prisma.user.upsert({
      where: { email: user.email },
      create: { ...user, passwordHash, isActive: true },
      update: { name: user.name, role: user.role, isActive: true, passwordHash },
    });
    userIds[user.role] = row.id;
  }
  console.log("  ✓ 4 role accounts");

  // -------------------------------------------------------------------------
  // Site settings
  // -------------------------------------------------------------------------
  const HOTSPOTS = [
    { id: "building", label: "The Residence", camera: "-38, 22, 38", target: "0, 10, 0" },
    { id: "arrival", label: "Arrival", camera: "10, 4, 18", target: "0, 2, 2" },
    { id: "reception", label: "Reception", camera: "4, 3, 10", target: "0, 2, 0" },
    { id: "pool", label: "Pool & Sun Deck", camera: "-14, 5, 14", target: "-10, 1, 6" },
    { id: "gardens", label: "Gardens", camera: "16, 4, 10", target: "8, 1, 4" },
  ];

  const BUYING_STEPS = [
    {
      title: "Enquiry & consultation",
      description:
        "Tell us what you are looking for. A sales advisor replies within one working day.",
    },
    {
      title: "Choose your residence",
      description:
        "Compare the 28 one and two bedroom homes and penthouses, with views, floors and prices.",
    },
    {
      title: "Reserve with 30%",
      description:
        "Sign the reservation agreement and pay the first 30% milestone to secure your home.",
    },
    {
      title: "Follow construction",
      description:
        "Receive quarterly progress updates as the structure and finishing milestones are reached.",
    },
    {
      title: "Handover & keys",
      description:
        "Complete the final 10% at handover, inspect your residence and collect your keys.",
    },
  ];

  const RESERVING_COPY = `### Reserving a residence

1. Choose your home and confirm availability with your sales advisor.
2. Sign the reservation agreement, which fixes the unit, the price and the payment schedule.
3. Pay the **30% reservation milestone** by bank transfer to the project escrow account.
4. Receive your countersigned agreement and the construction payment calendar.

**What is included in the reservation**

- A fixed price for your residence, in US dollars.
- A named unit and floor in the building plan.
- A dedicated sales advisor for the life of the purchase.
- Written notice of every construction milestone before payment is due.

A residence stays marked **Available** until the reservation agreement is signed and the reservation payment is received.`;

  const ABROAD_COPY = `### Buying from abroad

You do not need to be in Kigali to reserve a residence at MIRAI Golf View Apartment.

- **Live video walkthroughs** of the show apartment, the site and the view from your floor.
- **Digital documents**: reservation agreements can be signed electronically or through a notarised power of attorney.
- **International transfers** in USD through your bank, with a compliance pack provided by our finance team.
- **Diaspora support**: our advisors work across time zones and can schedule calls in English, Kinyarwanda and French.
- **Construction updates** sent by email every quarter, with photos and milestone confirmations.

Ask your advisor for the buyer pack and a call slot that suits your time zone.`;

  const PRIVACY_MD = `# Privacy Policy

MIRAI Golf View Apartment respects your privacy. This policy explains what we collect when you use this website or contact our sales team, and how we use it.

## Information we collect

- **Enquiry details**: your name, email address, phone number, preferred viewing time, the residence you are interested in and any notes you send us.
- **Usage data**: the page you submitted an enquiry from, and basic technical information such as your IP address, used to protect the form from abuse.

## How we use your information

We use your details only to respond to your enquiry, arrange viewings, prepare reservations and send construction updates you asked for. We do not sell your data.

## Who can see your information

Only the MIRAI Golf View Apartment sales team and authorised administrators can see enquiry records. Access is role-based and every admin change is logged.

## How long we keep it

We keep enquiry records for up to 24 months after our last contact, unless a reservation or purchase agreement requires us to keep them longer.

## Your choices

You can ask us to correct, export or delete your personal data at any time by writing to sales@almasiresidence.com.

## Contact

MIRAI Golf View Apartment, 36 KG 2 Ave, Kigali, Rwanda. Telephone: +250 790 600 100.`;

  const TERMS_MD = `# Terms of Use

By using this website you agree to these terms. This website is operated by MIRAI Golf View Apartment, 36 KG 2 Ave, Kigali, Rwanda.

## Information on this website

Prices, availability, areas, payment plans and handover dates are shown in good faith and may change. Nothing on this website is a binding offer. A residence is reserved only when a written reservation agreement is signed and the reservation payment is received.

## Illustrative content

Images, renders and the interactive 3D view are illustrative. Finishes, furniture, planting and views may differ from the final residence.

## Acceptable use

You agree not to misuse the enquiry forms, attempt to access admin areas without permission, or scrape the website at scale.

## Limitation of liability

We work to keep the website accurate and available, but we do not guarantee it will be free of errors or interruptions.

## Governing law

These terms are governed by the laws of Rwanda. Any dispute is subject to the jurisdiction of the courts of Kigali.

## Contact

Questions about these terms: sales@almasiresidence.com.`;

  const settingsData = {
    address: "36 KG 2 Ave, Kigali, Rwanda",
    phone: "+250 790 600 100",
    email: "sales@almasiresidence.com",
    whatsapp: "250790600100",
    facebookUrl: "https://www.facebook.com/almasiresidence",
    instagramUrl: "https://www.instagram.com/almasiresidence",
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=36+KG+2+Ave,+Kigali,+Rwanda",
    siteLat: SITE_LAT,
    siteLng: SITE_LNG,
    handoverLabel: "Q3 2028",
    developerName: "Soluna Developers",
    contractorName: "Soluna Construction",
    filmUrl: "",
    default3DLighting: "day",
    hotspots: HOTSPOTS,
    buyingSteps: BUYING_STEPS,
    reservingCopy: RESERVING_COPY,
    buyingAbroadCopy: ABROAD_COPY,
    privacyMd: PRIVACY_MD,
    termsMd: TERMS_MD,
  };

  await prisma.siteSettings.upsert({
    where: { id: "default" },
    create: { id: "default", ...settingsData },
    update: settingsData,
  });
  console.log("  ✓ site settings");

  // -------------------------------------------------------------------------
  // 28-residence canonical inventory: 12 × 1BR, 14 × 2BR, 2 × Penthouse
  // Status mix: 12 Available, 4 Booked, 2 Sold, 0 Reserved, 10 Unavailable.
  // -------------------------------------------------------------------------
  interface UnitSeed {
    id: string;
    type: UnitType;
    bedrooms: number;
    bathrooms: number;
    areaSqm: number;
    floor: number;
    floorLabel: string;
    columnSlot: string;
    aspect: string;
    viewLabel: string;
    status: UnitStatus;
    priceUsd: number | null;
    meshNodeName: string;
    thumbnailUrl: string | null;
    internalNotes?: string;
  }

  const units: UnitSeed[] = [];
  const slotOf: Record<string, string> = { A: "West wing", B: "West wing", C: "East wing", D: "East wing" };
  const aspectOf: Record<string, string> = { A: "North-East", B: "North-West", C: "South-East", D: "South-West" };

  // Column A — 1 bedroom, floors 1-6, all available ($105,000+)
  for (let n = 1; n <= 6; n++) {
    units.push({
      id: `A${n}`,
      type: "ONE_BR",
      bedrooms: 1,
      bathrooms: 1,
      areaSqm: 68,
      floor: n,
      floorLabel: `Floor ${n}`,
      columnSlot: "A",
      aspect: aspectOf.A,
      viewLabel: "Kigali hills",
      status: "AVAILABLE",
      priceUsd: 105000 + (n - 1) * 2500,
      meshNodeName: `Unit_A${n}`,
      thumbnailUrl: images.living.url,
    });
  }

  // Column B — 1 bedroom, floors 1-6 (2 booked, 1 sold, 3 unavailable)
  const bStatuses: { status: UnitStatus; price: number | null; note?: string }[] = [
    { status: "BOOKED", price: 109000, note: "Buyer financing approved — awaiting structure milestone." },
    { status: "BOOKED", price: 111500 },
    { status: "SOLD", price: 114000, note: "Sold. Handover pack prepared." },
    { status: "UNAVAILABLE", price: null, note: "Retained as a show residence." },
    { status: "UNAVAILABLE", price: null },
    { status: "UNAVAILABLE", price: null },
  ];
  for (let n = 1; n <= 6; n++) {
    const meta = bStatuses[n - 1];
    units.push({
      id: `B${n}`,
      type: "ONE_BR",
      bedrooms: 1,
      bathrooms: 1,
      areaSqm: 72,
      floor: n,
      floorLabel: `Floor ${n}`,
      columnSlot: "B",
      aspect: aspectOf.B,
      viewLabel: "City skyline",
      status: meta.status,
      priceUsd: meta.price,
      meshNodeName: `Unit_B${n}`,
      thumbnailUrl: images.living.url,
      internalNotes: meta.note,
    });
  }

  // Column C — 2 bedrooms, floors 1-7 (6 available $185,000+, 1 unavailable)
  for (let n = 1; n <= 7; n++) {
    const available = n <= 6;
    units.push({
      id: `C${n}`,
      type: "TWO_BR",
      bedrooms: 2,
      bathrooms: 2,
      areaSqm: 112,
      floor: n,
      floorLabel: `Floor ${n}`,
      columnSlot: "C",
      aspect: aspectOf.C,
      viewLabel: "Kigali hills & gardens",
      status: available ? "AVAILABLE" : "UNAVAILABLE",
      priceUsd: available ? 185000 + (n - 1) * 3000 : null,
      meshNodeName: `Unit_C${n}`,
      thumbnailUrl: images.kitchen.url,
    });
  }

  // Column D — 2 bedrooms, floors 1-7 (1 booked, 6 unavailable)
  for (let n = 1; n <= 7; n++) {
    const booked = n === 1;
    units.push({
      id: `D${n}`,
      type: "TWO_BR",
      bedrooms: 2,
      bathrooms: 2,
      areaSqm: 118,
      floor: n,
      floorLabel: `Floor ${n}`,
      columnSlot: "D",
      aspect: aspectOf.D,
      viewLabel: "City & hills",
      status: booked ? "BOOKED" : "UNAVAILABLE",
      priceUsd: booked ? 192000 : null,
      meshNodeName: `Unit_D${n}`,
      thumbnailUrl: images.kitchen.url,
      internalNotes: booked ? "Reservation linked to the Ingabire family." : undefined,
    });
  }

  // Penthouses — floor 8
  units.push(
    {
      id: "PH A",
      type: "PENTHOUSE",
      bedrooms: 3,
      bathrooms: 3,
      areaSqm: 210,
      floor: 8,
      floorLabel: "Penthouse Level",
      columnSlot: "A",
      aspect: "Panoramic",
      viewLabel: "Panoramic city & hills",
      status: "BOOKED",
      priceUsd: 420000,
      meshNodeName: "Unit_PHA",
      thumbnailUrl: images.terrace.url,
      internalNotes: "Reservation deposit received — contract signature pending.",
    },
    {
      id: "PH B",
      type: "PENTHOUSE",
      bedrooms: 3,
      bathrooms: 3,
      areaSqm: 230,
      floor: 8,
      floorLabel: "Penthouse Level",
      columnSlot: "B",
      aspect: "Panoramic",
      viewLabel: "Panoramic city & hills",
      status: "SOLD",
      priceUsd: 450000,
      meshNodeName: "Unit_PHB",
      thumbnailUrl: images.terrace.url,
    }
  );

  if (units.length !== 28) throw new Error(`Expected 28 units, built ${units.length}`);

  for (let i = 0; i < units.length; i++) {
    const unit = units[i];
    const data = { ...unit, sortOrder: i, internalNotes: unit.internalNotes ?? null };
    await prisma.residence.upsert({
      where: { id: unit.id },
      create: data,
      update: data,
    });
  }
  console.log("  ✓ 28 residences (12 available, 4 booked, 2 sold, 10 unavailable)");

  // -------------------------------------------------------------------------
  // Gallery — 9 curated items across all 6 categories
  // -------------------------------------------------------------------------
  const gallerySeed: { id: string; title: string; category: GalleryCategory; image: SeedImage; sortOrder: number }[] = [
    { id: "seed-exterior", title: "The Residence at Dusk", category: "EXTERIOR", image: images.exterior, sortOrder: 0 },
    { id: "seed-facade", title: "Travertine & Bronze Facade", category: "ARCHITECTURE", image: images.facade, sortOrder: 1 },
    { id: "seed-lobby", title: "Arrival Lounge", category: "AMENITIES", image: images.lobby, sortOrder: 2 },
    { id: "seed-living", title: "Living Above Kigali", category: "INTERIORS", image: images.living, sortOrder: 3 },
    { id: "seed-kitchen", title: "The Chef's Kitchen", category: "INTERIORS", image: images.kitchen, sortOrder: 4 },
    { id: "seed-bedroom", title: "Primary Suite in Morning Light", category: "INTERIORS", image: images.bedroom, sortOrder: 5 },
    { id: "seed-terrace", title: "Penthouse Terrace at Golden Hour", category: "RENDERS", image: images.terrace, sortOrder: 6 },
    { id: "seed-pool", title: "Garden Pool & Sun Deck", category: "AMENITIES", image: images.pool, sortOrder: 7 },
    { id: "seed-gym", title: "Residents' Fitness Studio", category: "LIFESTYLE", image: images.gym, sortOrder: 8 },
  ];
  for (const item of gallerySeed) {
    const data = {
      title: item.title,
      category: item.category,
      imageUrl: item.image.url,
      avifUrl: null,
      width: item.image.width,
      height: item.image.height,
      blurDataUrl: item.image.blur,
      sortOrder: item.sortOrder,
      isPublished: true,
    };
    await prisma.galleryItem.upsert({ where: { id: item.id }, create: { id: item.id, ...data }, update: data });
  }
  console.log("  ✓ gallery (9 items)");

  // -------------------------------------------------------------------------
  // Penthouse visual tour — 6 frames
  // -------------------------------------------------------------------------
  const tourSeed = [
    { id: "tour-1", orderIndex: 1, eyebrow: "PENTHOUSE LEVEL", title: "Arrival", subtitle: "A private lobby with concierge, travertine walls and warm brass light.", imageUrl: images.lobby.url },
    { id: "tour-2", orderIndex: 2, eyebrow: "PENTHOUSE LEVEL", title: "The Living Room", subtitle: "Full-height glazing frames the hills of Kigali from sunrise to dusk.", imageUrl: images.living.url },
    { id: "tour-3", orderIndex: 3, eyebrow: "PENTHOUSE LEVEL", title: "The Kitchen", subtitle: "Oak, stone and brass: a kitchen made for slow mornings and long dinners.", imageUrl: images.kitchen.url },
    { id: "tour-4", orderIndex: 4, eyebrow: "PENTHOUSE LEVEL", title: "The Primary Suite", subtitle: "A calm retreat in linen, oak and morning light above the city.", imageUrl: images.bedroom.url },
    { id: "tour-5", orderIndex: 5, eyebrow: "PENTHOUSE LEVEL", title: "The Terrace", subtitle: "An infinity pool and lounge terrace above Kimihurura.", imageUrl: images.terrace.url },
    { id: "tour-6", orderIndex: 6, eyebrow: "PENTHOUSE LEVEL", title: "The Residence", subtitle: "Twenty-eight residences. One address in Kimihurura.", imageUrl: images.exterior.url },
  ];
  for (const slide of tourSeed) {
    const { id, ...data } = slide;
    await prisma.tourSlide.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
  console.log("  ✓ 6 tour frames");

  // -------------------------------------------------------------------------
  // 14 POIs around Kimihurura — distances computed with Haversine
  // -------------------------------------------------------------------------
  const poiSeed: { name: string; category: PoiCategory; lat: number; lng: number; driveMinutes: number }[] = [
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
  for (let i = 0; i < poiSeed.length; i++) {
    const poi = poiSeed[i];
    const data = {
      ...poi,
      distanceMeters: haversineMeters(SITE_LAT, SITE_LNG, poi.lat, poi.lng),
      sortOrder: i,
    };
    await prisma.poi.upsert({ where: { id: `poi-${i + 1}` }, create: { id: `poi-${i + 1}`, ...data }, update: data });
  }
  console.log("  ✓ 14 POIs");

  // -------------------------------------------------------------------------
  // Payment plan — 30 / 30 / 30 / 10
  // -------------------------------------------------------------------------
  const milestones = [
    { id: "ms-1", orderIndex: 1, percentage: 30, title: "Reservation", subtitle: "Sign the reservation agreement and secure your residence." },
    { id: "ms-2", orderIndex: 2, percentage: 30, title: "Structure", subtitle: "Paid when the building structure is complete." },
    { id: "ms-3", orderIndex: 3, percentage: 30, title: "Finishing", subtitle: "Paid as interiors, fittings and facades are completed." },
    { id: "ms-4", orderIndex: 4, percentage: 10, title: "Handover", subtitle: "Paid at handover, when the keys are yours." },
  ];
  for (const m of milestones) {
    const { id, ...data } = m;
    await prisma.paymentMilestone.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
  console.log("  ✓ payment plan (30/30/30/10)");

  // -------------------------------------------------------------------------
  // FAQs — 7 questions
  // -------------------------------------------------------------------------
  const faqs = [
    { id: "faq-1", question: "Who can buy a residence at MIRAI Golf View Apartment?", answer: "MIRAI Golf View Apartment is open to Rwandan citizens, diaspora buyers and international buyers. Our sales team guides you through the ownership and payment process from first enquiry to handover." },
    { id: "faq-2", question: "What is the payment plan?", answer: "The plan is 30% on reservation, 30% when the structure is complete, 30% at finishing and 10% at handover. Each milestone is confirmed in writing before payment is due." },
    { id: "faq-3", question: "When will the residences be handed over?", answer: "Handover is planned for Q3 2028. Your sales advisor will confirm the exact handover window for your unit in the reservation agreement." },
    { id: "faq-4", question: "Can I buy from abroad?", answer: "Yes. Enquiries, viewings and paperwork can be completed remotely. We arrange live video walkthroughs, accept notarised powers of attorney and work with international bank transfers in USD." },
    { id: "faq-5", question: "How do I secure a unit?", answer: "A signed reservation agreement and the 30% reservation payment secure your chosen residence. Until both are received, a unit stays marked Available." },
    { id: "faq-6", question: "Are there additional costs?", answer: "The quoted price covers the residence as specified. Notary fees, land registration and any optional customisation are confirmed in writing before you reserve." },
    { id: "faq-7", question: "Can I buy a penthouse or combine units?", answer: "PH A and PH B are the two penthouses on the top floor. If you need more space, ask your advisor about combining neighbouring residences where availability allows." },
  ];
  for (let i = 0; i < faqs.length; i++) {
    const f = faqs[i];
    const data = { question: f.question, answer: f.answer, orderIndex: i + 1, isPublished: true };
    await prisma.faqItem.upsert({ where: { id: f.id }, create: { id: f.id, ...data }, update: data });
  }
  console.log("  ✓ 7 FAQs");

  // -------------------------------------------------------------------------
  // Amenities bento — hero tile + 4 right tiles
  // -------------------------------------------------------------------------
  const amenities = [
    { slotKey: "hero", title: "Pool & Sun Deck", subtitle: "An infinity-edge pool wrapped in tropical gardens, with loungers for slow afternoons.", imageUrl: images.pool.url },
    { slotKey: "slot1", title: "Fitness Studio", subtitle: "A light-filled gym with hillside views and space for yoga and strength training.", imageUrl: images.gym.url },
    { slotKey: "slot2", title: "Concierge & Arrival Lounge", subtitle: "A staffed lobby, secure entry and package handling, every day of the week.", imageUrl: images.lobby.url },
    { slotKey: "slot3", title: "Residents' Lounge", subtitle: "A quiet shared living room for reading, meetings and celebrations.", imageUrl: images.living.url },
    { slotKey: "slot4", title: "Landscaped Gardens", subtitle: "Terraced tropical gardens and shaded paths through the whole site.", imageUrl: images.facade.url },
  ];
  for (const a of amenities) {
    await prisma.amenityItem.upsert({
      where: { slotKey: a.slotKey },
      create: a,
      update: { title: a.title, subtitle: a.subtitle, imageUrl: a.imageUrl },
    });
  }
  console.log("  ✓ 5 amenity tiles");

  // -------------------------------------------------------------------------
  // Demo leads so the CRM and dashboard are not empty on first run
  // -------------------------------------------------------------------------
  const day = (offset: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  const hoursAgo = (h: number) => new Date(Date.now() - h * 60 * 60 * 1000);

  interface LeadSeed {
    id: string;
    intent: EnquiryIntent;
    crmStatus: CrmStatus;
    fullName: string;
    email: string;
    phone: string;
    preferredDate?: string;
    timeOfDay?: string;
    reachBy?: string;
    notes: string;
    unitId?: string;
    assignedToId?: string;
    sourcePath: string;
    createdAt: Date;
    viewingConfirmedAt?: Date;
    internalNotes?: { at: string; by: string; text: string }[];
  }

  const leads: LeadSeed[] = [
    {
      id: "seed-lead-1",
      intent: "VIEWING",
      crmStatus: "NEW",
      fullName: "Aline Uwase",
      email: "aline.uwase@example.com",
      phone: "+250 788 123 456",
      preferredDate: day(2),
      timeOfDay: "MORNING",
      reachBy: "WHATSAPP",
      notes: "Interested in a two bedroom facing the hills. Would like to see the pool too.",
      unitId: "C3",
      sourcePath: "/enquire",
      createdAt: hoursAgo(30),
    },
    {
      id: "seed-lead-2",
      intent: "VIEWING",
      crmStatus: "VIEWING_SCHEDULED",
      fullName: "Eric Mugisha",
      email: "eric.mugisha@example.com",
      phone: "+250 788 234 567",
      preferredDate: day(1),
      timeOfDay: "AFTERNOON",
      reachBy: "EMAIL",
      notes: "Would like to see the one bedroom and the fitness studio.",
      unitId: "A2",
      sourcePath: "/location",
      createdAt: hoursAgo(6),
      internalNotes: [
        { at: hoursAgo(3).toISOString(), by: "Claire Ingabire (SALES_MANAGER)", text: "Called to confirm the slot for tomorrow afternoon." },
      ],
    },
    {
      id: "seed-lead-3",
      intent: "DETAILS",
      crmStatus: "CONTACTED",
      fullName: "Diane Kayitesi",
      email: "diane.kayitesi@example.com",
      phone: "+250 788 345 678",
      reachBy: "EMAIL",
      notes: "Please send the floor plans and payment schedule for the two bedrooms.",
      unitId: "C5",
      assignedToId: userIds.SALES_MANAGER,
      sourcePath: "/buying",
      createdAt: hoursAgo(52),
      internalNotes: [
        { at: hoursAgo(24).toISOString(), by: "Claire Ingabire (SALES_MANAGER)", text: "Sent buyer pack by email. Will follow up on Friday." },
      ],
    },
    {
      id: "seed-lead-4",
      intent: "RESERVATION",
      crmStatus: "RESERVATION_DISCUSSED",
      fullName: "Patrick Nshimiyimana",
      email: "patrick.n@example.com",
      phone: "+250 788 456 789",
      reachBy: "PHONE",
      notes: "Ready to reserve PH A. Asking about the timing of the 30% milestones.",
      unitId: "PH A",
      assignedToId: userIds.SUPER_ADMIN,
      sourcePath: "/3d-design",
      createdAt: hoursAgo(96),
      internalNotes: [
        { at: hoursAgo(70).toISOString(), by: "Olivier Habimana (SUPER_ADMIN)", text: "Shared the reservation agreement draft. Contract call booked." },
      ],
    },
    {
      id: "seed-lead-5",
      intent: "BUYER_REP",
      crmStatus: "CLOSED",
      fullName: "Grace Mutoni",
      email: "grace.mutoni@example.com",
      phone: "+250 788 567 890",
      reachBy: "EMAIL",
      notes: "Representing a buyer based in Brussels. Looking for two units on the same floor.",
      assignedToId: userIds.SALES_MANAGER,
      sourcePath: "/enquire",
      createdAt: hoursAgo(216),
      internalNotes: [
        { at: hoursAgo(190).toISOString(), by: "Claire Ingabire (SALES_MANAGER)", text: "Introduced to the buyer directly. Closed as representative." },
      ],
    },
  ];

  for (const lead of leads) {
    const { id, internalNotes, ...rest } = lead;
    await prisma.enquiry.upsert({
      where: { id },
      create: {
        id,
        ...rest,
        internalNotes: internalNotes ?? [],
      },
      update: {},
    });
  }
  console.log("  ✓ 5 demo leads");

  console.log("\nSeed complete.");
  console.log("Admin panel:  /admin/login");
  console.log("Accounts (password: " + SEED_PASSWORD + "):");
  for (const u of users) console.log(`  ${u.role.padEnd(15)} ${u.email}`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
