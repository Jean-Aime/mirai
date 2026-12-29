// Shared, client-safe types and display metadata for the whole app.

export type Role = "SUPER_ADMIN" | "SALES_MANAGER" | "CONTENT_EDITOR" | "VIEWER";
export const ROLES: Role[] = ["SUPER_ADMIN", "SALES_MANAGER", "CONTENT_EDITOR", "VIEWER"];
export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  SALES_MANAGER: "Sales Manager",
  CONTENT_EDITOR: "Content Editor",
  VIEWER: "Viewer",
};
export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  SUPER_ADMIN: "Full access: users, settings, audit logs and irreversible deletes.",
  SALES_MANAGER: "Unit status and prices, reservation holds, enquiry CRM and viewings.",
  CONTENT_EDITOR: "Gallery, tour, amenities, POIs, FAQs and payment plan copy. Read-only on pricing and sales.",
  VIEWER: "Read-only dashboard and inventory inspection.",
};

export type UnitStatus = "AVAILABLE" | "RESERVED" | "BOOKED" | "SOLD" | "UNAVAILABLE";
export const UNIT_STATUSES: UnitStatus[] = ["AVAILABLE", "RESERVED", "BOOKED", "SOLD", "UNAVAILABLE"];
export const STATUS_META: Record<UnitStatus, { label: string; color: string; text: string }> = {
  AVAILABLE: { label: "Available", color: "#136F48", text: "#FFFFFF" },
  RESERVED: { label: "Reserved", color: "#92600E", text: "#FFFFFF" },
  BOOKED: { label: "Booked", color: "#B47412", text: "#FFFFFF" },
  SOLD: { label: "Sold", color: "#C82829", text: "#FFFFFF" },
  UNAVAILABLE: { label: "Unavailable", color: "#4E1922", text: "#FFFFFF" },
};

export type UnitType = "ONE_BR" | "TWO_BR" | "THREE_BR" | "PENTHOUSE";
export const UNIT_TYPE_LABELS: Record<UnitType, string> = {
  ONE_BR: "1 Bedroom",
  TWO_BR: "2 Bedrooms",
  THREE_BR: "3 Bedrooms",
  PENTHOUSE: "Penthouse",
};
export const UNIT_TYPE_SHORT: Record<UnitType, string> = {
  ONE_BR: "1BR",
  TWO_BR: "2BR",
  THREE_BR: "3BR",
  PENTHOUSE: "PH",
};

export type EnquiryIntent = "VIEWING" | "DETAILS" | "RESERVATION" | "BUYER_REP";
export const ENQUIRY_INTENTS: EnquiryIntent[] = ["VIEWING", "DETAILS", "RESERVATION", "BUYER_REP"];
export const INTENT_LABELS: Record<EnquiryIntent, string> = {
  VIEWING: "Arrange a viewing",
  DETAILS: "Send me details",
  RESERVATION: "Discuss a reservation",
  BUYER_REP: "I represent a buyer",
};
export const INTENT_COLORS: Record<EnquiryIntent, string> = {
  VIEWING: "#9FD0F2",
  DETAILS: "#C9A45C",
  RESERVATION: "#E7D3A8",
  BUYER_REP: "#B8A1E3",
};

export type CrmStatus = "NEW" | "CONTACTED" | "VIEWING_SCHEDULED" | "RESERVATION_DISCUSSED" | "CLOSED";
export const CRM_STATUSES: CrmStatus[] = ["NEW", "CONTACTED", "VIEWING_SCHEDULED", "RESERVATION_DISCUSSED", "CLOSED"];
export const CRM_LABELS: Record<CrmStatus, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  VIEWING_SCHEDULED: "Viewing scheduled",
  RESERVATION_DISCUSSED: "Reservation discussed",
  CLOSED: "Closed / Archived",
};

export type TimeOfDay = "MORNING" | "AFTERNOON" | "LATE_AFTERNOON";
export const TIMES_OF_DAY: TimeOfDay[] = ["MORNING", "AFTERNOON", "LATE_AFTERNOON"];
export const TIME_LABELS: Record<TimeOfDay, string> = {
  MORNING: "Morning",
  AFTERNOON: "Afternoon",
  LATE_AFTERNOON: "Late afternoon",
};

export type ReachBy = "WHATSAPP" | "EMAIL" | "PHONE";
export const REACH_OPTIONS: ReachBy[] = ["WHATSAPP", "EMAIL", "PHONE"];
export const REACH_LABELS: Record<ReachBy, string> = {
  WHATSAPP: "WhatsApp",
  EMAIL: "Email",
  PHONE: "Phone call",
};

export type PoiCategory = "LEISURE" | "EMBASSY" | "SHOPPING" | "SCHOOL" | "BUSINESS" | "AIRPORT";
export const POI_CATEGORIES: PoiCategory[] = ["LEISURE", "EMBASSY", "SHOPPING", "SCHOOL", "BUSINESS", "AIRPORT"];
export const POI_CATEGORY_LABELS: Record<PoiCategory, string> = {
  LEISURE: "Leisure",
  EMBASSY: "Embassy",
  SHOPPING: "Shopping",
  SCHOOL: "School",
  BUSINESS: "Business",
  AIRPORT: "Airport",
};

export type GalleryCategory = "EXTERIOR" | "INTERIORS" | "AMENITIES" | "RENDERS" | "LIFESTYLE" | "ARCHITECTURE";
export const GALLERY_CATEGORIES: GalleryCategory[] = [
  "EXTERIOR",
  "INTERIORS",
  "AMENITIES",
  "RENDERS",
  "LIFESTYLE",
  "ARCHITECTURE",
];
export const GALLERY_CATEGORY_LABELS: Record<GalleryCategory, string> = {
  EXTERIOR: "Project exterior",
  INTERIORS: "Luxury interiors",
  AMENITIES: "Amenities",
  RENDERS: "3D renders",
  LIFESTYLE: "Lifestyle",
  ARCHITECTURE: "Architecture",
};

export const LIGHTING_PRESETS = ["day", "sunset", "night"] as const;
export type LightingPreset = (typeof LIGHTING_PRESETS)[number];

export const AMENITY_SLOTS: { key: string; label: string }[] = [
  { key: "hero", label: "Hero tile (left)" },
  { key: "slot1", label: "Right tile 1" },
  { key: "slot2", label: "Right tile 2" },
  { key: "slot3", label: "Right tile 3" },
  { key: "slot4", label: "Right tile 4" },
];

export const CACHE_TAGS = {
  residences: "residences",
  gallery: "gallery",
  tour: "tour",
  location: "location",
  buying: "buying",
  amenities: "amenities",
  settings: "settings",
  enquiries: "enquiries",
} as const;

export const SITE = {
  brand: "MIRAI",
  name: "MIRAI Golf View APARTMENT",
  tagline: "Elevated living in Kimihurura, Kigali",
  adminBadge: "ADMIN",
} as const;

export interface Actor {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface Hotspot {
  id: string;
  label: string;
  camera: string;
  target: string;
}

export interface BuyingStep {
  title: string;
  description: string;
}

export interface CallNote {
  at: string;
  by: string;
  text: string;
}

export interface ResidenceDTO {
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
  floorPlanUrl: string | null;
  internalNotes: string | null;
  reservationExpiresAt: string | null;
  linkedEnquiryId: string | null;
  sortOrder: number;
  updatedAt: string;
}

export interface EnquiryDTO {
  id: string;
  intent: EnquiryIntent;
  crmStatus: CrmStatus;
  preferredDate: string | null;
  timeOfDay: string | null;
  fullName: string;
  email: string;
  phone: string;
  reachBy: string | null;
  notes: string | null;
  internalNotes: CallNote[] | null;
  unitId: string | null;
  assignedToId: string | null;
  sourcePath: string;
  viewingConfirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeadRow extends EnquiryDTO {
  unit?: { id: string; status: UnitStatus; priceUsd: number | null } | null;
  assignedTo?: { id: string; name: string } | null;
  buyerInvitation?: {
    expiresAt: string;
    acceptedAt: string | null;
    revokedAt: string | null;
  } | null;
}

export interface AgentRow {
  id: string;
  name: string;
  role: Role;
}

export interface GalleryItemDTO {
  id: string;
  title: string;
  category: GalleryCategory;
  imageUrl: string;
  avifUrl: string | null;
  width: number;
  height: number;
  blurDataUrl: string | null;
  sortOrder: number;
  isPublished: boolean;
  createdAt?: string;
}

export interface TourSlideDTO {
  id: string;
  orderIndex: number;
  eyebrow: string;
  title: string;
  subtitle: string;
  imageUrl: string;
}

export interface PoiDTO {
  id: string;
  name: string;
  category: PoiCategory;
  lat: number;
  lng: number;
  distanceMeters: number;
  driveMinutes: number;
  sortOrder: number;
}

export interface MilestoneDTO {
  id: string;
  orderIndex: number;
  percentage: number;
  title: string;
  subtitle: string;
}

export interface FaqDTO {
  id: string;
  orderIndex: number;
  question: string;
  answer: string;
  isPublished: boolean;
}

export interface AmenityDTO {
  id: string;
  slotKey: string;
  title: string;
  subtitle: string;
  imageUrl: string;
}

export interface SettingsDTO {
  id: string;
  address: string;
  phone: string;
  email: string;
  whatsapp: string;
  facebookUrl: string;
  instagramUrl: string;
  mapsUrl: string;
  siteLat: number;
  siteLng: number;
  handoverLabel: string;
  developerName: string;
  contractorName: string;
  filmUrl: string;
  default3DLighting: LightingPreset;
  hotspots: Hotspot[];
  buyingSteps: BuyingStep[];
  reservingCopy: string;
  buyingAbroadCopy: string;
  privacyMd: string;
  termsMd: string;
  updatedAt?: string;
}

export interface UserDTO {
  id: string;
  email: string;
  name: string;
  role: Role;
  isActive: boolean;
  createdAt?: string;
  openEnquiries?: number;
}

export interface AuditLogDTO {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  actorRole: Role;
  entityType: string;
  entityId: string;
  action: string;
  beforeJson: unknown;
  afterJson: unknown;
  ipAddress: string | null;
  createdAt: string;
}

export interface SearchResult {
  group: "Residences" | "Enquiries" | "POIs" | "Pages";
  label: string;
  sublabel: string;
  href: string;
}
