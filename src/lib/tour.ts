// Client-safe geometry and lighting data for the interactive 3D tour.
// The scene renders one mesh per residence, named with the unit's meshNodeName
// and coloured with the same status token used by the admin panel and matrix.

import {
  STATUS_META,
  type Hotspot,
  type LightingPreset,
  type ResidenceDTO,
  type UnitStatus,
} from "./types";

export type Vec3 = [number, number, number];

export type TourUnit = Pick<
  ResidenceDTO,
  | "id"
  | "status"
  | "type"
  | "bedrooms"
  | "bathrooms"
  | "areaSqm"
  | "floor"
  | "floorLabel"
  | "columnSlot"
  | "aspect"
  | "viewLabel"
  | "priceUsd"
  | "meshNodeName"
  | "thumbnailUrl"
>;

// ---------------------------------------------------------------------------
// Building layout (shared by the 3D scene and the tests)
// ---------------------------------------------------------------------------

export const COLUMN_X: Record<string, number> = { A: -6, B: -2, C: 2, D: 6 };
export const BASE_Y = 2.4; // top of the podium
export const FLOOR_COUNT = 8;
export const FLOOR_HEIGHT = 3.2;
export const UNIT_WIDTH = 3.75;
export const UNIT_HEIGHT = 2.78;
export const UNIT_DEPTH = 9.6;

export const TOUR_DEFAULT_VIEW: { camera: Vec3; target: Vec3 } = {
  camera: [-38, 22, 38],
  target: [0, 10, 0],
};

export interface UnitLayout {
  position: Vec3;
  size: Vec3;
  meshNodeName: string;
  color: string;
  status: UnitStatus;
}

/** Map one residence row to its 3D block: position, size, mesh name and status colour. */
export function unitLayout(
  unit: Pick<TourUnit, "floor" | "columnSlot" | "meshNodeName" | "status">
): UnitLayout {
  const x = COLUMN_X[unit.columnSlot] ?? 0;
  const floor = Math.max(1, unit.floor);
  const y = BASE_Y + (floor - 0.5) * FLOOR_HEIGHT;
  return {
    position: [x, y, 0],
    size: [UNIT_WIDTH, UNIT_HEIGHT, UNIT_DEPTH],
    meshNodeName: unit.meshNodeName,
    color: STATUS_META[unit.status].color,
    status: unit.status,
  };
}

export function sceneUnits(units: TourUnit[]): { unit: TourUnit; layout: UnitLayout }[] {
  return units.map((unit) => ({ unit, layout: unitLayout(unit) }));
}

/** Camera and target that frame one residence block, moved in along the overview angle. */
export const UNIT_FOCUS_OFFSET: Vec3 = [-12, 3.9, 12.5];

export function unitFocusView(layout: Pick<UnitLayout, "position">): { camera: Vec3; target: Vec3 } {
  const [x, y, z] = layout.position;
  return {
    camera: [x + UNIT_FOCUS_OFFSET[0], y + UNIT_FOCUS_OFFSET[1], z + UNIT_FOCUS_OFFSET[2]],
    target: [x, y, z],
  };
}

// ---------------------------------------------------------------------------
// Hotspots (saved in SiteSettings as "x, y, z" strings by the Media panel)
// ---------------------------------------------------------------------------

export interface SceneHotspot {
  id: string;
  label: string;
  camera: Vec3;
  target: Vec3;
}

export function parseVec3(value: string | null | undefined): Vec3 | null {
  if (!value) return null;
  const parts = value.split(",").map((part) => Number(part.trim()));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return [parts[0], parts[1], parts[2]];
}

export function parseHotspots(raw: unknown): SceneHotspot[] {
  if (!Array.isArray(raw)) return [];
  const out: SceneHotspot[] = [];
  for (const item of raw as Partial<Hotspot>[]) {
    if (!item || typeof item.id !== "string" || typeof item.label !== "string") continue;
    const camera = parseVec3(typeof item.camera === "string" ? item.camera : null);
    const target = parseVec3(typeof item.target === "string" ? item.target : null);
    if (!camera || !target) continue;
    out.push({ id: item.id, label: item.label.trim() || item.id, camera, target });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Lighting presets (default preset comes from SiteSettings.default3DLighting)
// ---------------------------------------------------------------------------

export const LIGHTING_LABELS: Record<LightingPreset, string> = {
  day: "Day",
  sunset: "Sunset",
  night: "Night",
};

export interface LightingConfig {
  label: string;
  background: string;
  useSky: boolean;
  sky: {
    sunPosition: Vec3;
    turbidity: number;
    rayleigh: number;
    mieCoefficient: number;
    mieDirectionalG: number;
  } | null;
  stars: boolean;
  fog: { color: string; near: number; far: number };
  key: { position: Vec3; color: string; intensity: number };
  fill: { position: Vec3; color: string; intensity: number };
  hemi: { sky: string; ground: string; intensity: number };
  ambient: { color: string; intensity: number };
  accentLights: number;
  ground: string;
  paving: string;
  deck: string;
  structure: string;
  podium: string;
  context: string;
  hills: string;
  lawn: string;
  water: string;
  waterEmissive: string;
  waterEmissiveIntensity: number;
  glass: { color: string; emissive: string; emissiveIntensity: number };
}

export const LIGHTING_CONFIG: Record<LightingPreset, LightingConfig> = {
  day: {
    label: LIGHTING_LABELS.day,
    background: "#b7d3e6",
    useSky: true,
    sky: {
      sunPosition: [60, 80, 45],
      turbidity: 2.4,
      rayleigh: 0.9,
      mieCoefficient: 0.003,
      mieDirectionalG: 0.82,
    },
    stars: false,
    fog: { color: "#c3d9e8", near: 70, far: 260 },
    key: { position: [34, 46, 26], color: "#fff2dc", intensity: 2.5 },
    fill: { position: [-28, 18, -18], color: "#bcd8f4", intensity: 0.5 },
    hemi: { sky: "#dcecfa", ground: "#4a5a4b", intensity: 0.9 },
    ambient: { color: "#ffffff", intensity: 0.18 },
    accentLights: 0,
    ground: "#3b5c46",
    paving: "#6a7480",
    deck: "#8b6b4f",
    structure: "#d9e0e6",
    podium: "#b9c2ca",
    context: "#8199ac",
    hills: "#6f8f7e",
    lawn: "#3a7a4c",
    water: "#2f9cc4",
    waterEmissive: "#1b6f90",
    waterEmissiveIntensity: 0.15,
    glass: { color: "#163852", emissive: "#000000", emissiveIntensity: 0 },
  },
  sunset: {
    label: LIGHTING_LABELS.sunset,
    background: "#e3a67c",
    useSky: true,
    sky: {
      sunPosition: [-85, 14, 38],
      turbidity: 7.5,
      rayleigh: 2.6,
      mieCoefficient: 0.012,
      mieDirectionalG: 0.93,
    },
    stars: false,
    fog: { color: "#e2aa84", near: 65, far: 240 },
    key: { position: [-40, 15, 28], color: "#ffb173", intensity: 2.5 },
    fill: { position: [30, 18, -22], color: "#7f92d8", intensity: 0.45 },
    hemi: { sky: "#f7c8a2", ground: "#40342b", intensity: 0.62 },
    ambient: { color: "#ffe4cc", intensity: 0.14 },
    accentLights: 0.6,
    ground: "#4c4034",
    paving: "#735f52",
    deck: "#8a6247",
    structure: "#cbb7a9",
    podium: "#a98f7f",
    context: "#8d7584",
    hills: "#8f6c62",
    lawn: "#4a6a3f",
    water: "#3f93ad",
    waterEmissive: "#ff9d5c",
    waterEmissiveIntensity: 0.3,
    glass: { color: "#2a211c", emissive: "#ff9d5c", emissiveIntensity: 0.55 },
  },
  night: {
    label: LIGHTING_LABELS.night,
    background: "#060d1a",
    useSky: false,
    sky: null,
    stars: true,
    fog: { color: "#060d1a", near: 45, far: 210 },
    key: { position: [-30, 46, -22], color: "#a9c2e8", intensity: 0.85 },
    fill: { position: [26, 16, 30], color: "#3c5f9e", intensity: 0.3 },
    hemi: { sky: "#22375c", ground: "#0a1118", intensity: 0.4 },
    ambient: { color: "#bfd4f2", intensity: 0.14 },
    accentLights: 1,
    ground: "#0d1b25",
    paving: "#1c2a37",
    deck: "#1f2b36",
    structure: "#1b2f44",
    podium: "#14243a",
    context: "#132234",
    hills: "#0c1b29",
    lawn: "#123326",
    water: "#1f6f96",
    waterEmissive: "#43c1ee",
    waterEmissiveIntensity: 0.9,
    glass: { color: "#ffd9a0", emissive: "#ffb65c", emissiveIntensity: 1.9 },
  },
};
