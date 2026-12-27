import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { LIGHTING_PRESETS, STATUS_META, UNIT_STATUSES } from "@/lib/types";
import {
  BASE_Y,
  COLUMN_X,
  FLOOR_HEIGHT,
  LIGHTING_CONFIG,
  UNIT_FOCUS_OFFSET,
  parseHotspots,
  parseVec3,
  sceneUnits,
  unitFocusView,
  unitLayout,
  type TourUnit,
} from "@/lib/tour";

// Geometry tests for the interactive 3D tour at /3d-design.
// The last block reads the seeded database so the scene is checked against the
// same rows the admin panel writes.

function sampleUnit(overrides: Partial<TourUnit> = {}): TourUnit {
  return {
    id: "C1",
    status: "AVAILABLE",
    type: "TWO_BR",
    bedrooms: 2,
    bathrooms: 2,
    areaSqm: 112,
    floor: 1,
    floorLabel: "Floor 1",
    columnSlot: "C",
    aspect: "South-East",
    viewLabel: "Kigali hills & gardens",
    priceUsd: 185000,
    meshNodeName: "Unit_C1",
    thumbnailUrl: null,
    ...overrides,
  };
}

describe("3D tour hotspots", () => {
  it("parses saved 'x, y, z' camera and target strings", () => {
    expect(parseVec3("-38, 22, 38")).toEqual([-38, 22, 38]);
    expect(parseVec3(" 0.5, -1, 10.25 ")).toEqual([0.5, -1, 10.25]);
    expect(parseVec3("1, 2")).toBeNull();
    expect(parseVec3("a, b, c")).toBeNull();
    expect(parseVec3("")).toBeNull();
    expect(parseVec3(null)).toBeNull();
  });

  it("keeps valid hotspots and skips broken ones", () => {
    const spots = parseHotspots([
      { id: "building", label: "The Residence", camera: "-38, 22, 38", target: "0, 10, 0" },
      { id: "pool", label: "Pool & Sun Deck", camera: "-14, 5, 14", target: "-10, 1, 6" },
      { id: "broken", label: "Broken", camera: "not a point", target: "0, 0, 0" },
      { id: "missing", label: "Missing target", camera: "1, 2, 3" },
      null,
    ]);
    expect(spots.map((s) => s.id)).toEqual(["building", "pool"]);
    expect(spots[1].camera).toEqual([-14, 5, 14]);
    expect(spots[1].target).toEqual([-10, 1, 6]);
    expect(parseHotspots(null)).toEqual([]);
    expect(parseHotspots("nope")).toEqual([]);
  });
});

describe("3D unit blocks", () => {
  it("names each mesh from meshNodeName and colours it from the live status", () => {
    for (const status of UNIT_STATUSES) {
      const layout = unitLayout(sampleUnit({ status, meshNodeName: `Node_${status}` }));
      expect(layout.meshNodeName).toBe(`Node_${status}`);
      expect(layout.color).toBe(STATUS_META[status].color);
      expect(layout.status).toBe(status);
    }
  });

  it("places units by column slot and floor", () => {
    const a3 = unitLayout(sampleUnit({ columnSlot: "A", floor: 3 }));
    expect(a3.position[0]).toBe(COLUMN_X.A);
    expect(a3.position[1]).toBeCloseTo(BASE_Y + (3 - 0.5) * FLOOR_HEIGHT, 6);
    expect(a3.position[2]).toBe(0);

    const x = Object.fromEntries(
      ["A", "B", "C", "D"].map((slot) => [slot, unitLayout(sampleUnit({ columnSlot: slot, floor: 1 })).position[0]])
    );
    expect(x).toEqual({ A: -6, B: -2, C: 2, D: 6 });

    // Floor 8 sits above floor 7 by exactly one storey.
    const f7 = unitLayout(sampleUnit({ floor: 7 }));
    const f8 = unitLayout(sampleUnit({ floor: 8 }));
    expect(f8.position[1] - f7.position[1]).toBeCloseTo(FLOOR_HEIGHT, 6);
  });

  it("builds one block per residence, with unique mesh names", () => {
    const units = [
      sampleUnit({ id: "A1", meshNodeName: "Unit_A1", columnSlot: "A", floor: 1 }),
      sampleUnit({ id: "B2", meshNodeName: "Unit_B2", columnSlot: "B", floor: 2 }),
      sampleUnit({ id: "PH A", meshNodeName: "Unit_PHA", columnSlot: "A", floor: 8 }),
    ];
    const blocks = sceneUnits(units);
    expect(blocks).toHaveLength(3);
    expect(new Set(blocks.map((b) => b.layout.meshNodeName)).size).toBe(3);
    expect(blocks.map((b) => b.layout.meshNodeName)).toEqual(["Unit_A1", "Unit_B2", "Unit_PHA"]);
  });

  it("frames a clicked residence in front of the tower", () => {
    const layout = unitLayout(sampleUnit({ columnSlot: "C", floor: 4 }));
    const view = unitFocusView(layout);
    expect(view.target).toEqual(layout.position);
    expect(view.camera[0]).toBeCloseTo(layout.position[0] + UNIT_FOCUS_OFFSET[0], 6);
    expect(view.camera[1]).toBeGreaterThan(layout.position[1]);
    expect(view.camera[2]).toBeGreaterThan(layout.position[2]);
    const [dx, dy, dz] = view.camera.map((n, i) => n - layout.position[i]);
    const distance = Math.hypot(dx, dy, dz);
    // Close enough to read the block, far enough to stay inside the orbit limits (9–130).
    expect(distance).toBeGreaterThan(10);
    expect(distance).toBeLessThan(24);
    // Every wing keeps the camera in front of the facade (front face at z = +4.8).
    for (const slot of ["A", "B", "C", "D"]) {
      const wing = unitFocusView(unitLayout(sampleUnit({ columnSlot: slot, floor: 1 })));
      expect(wing.camera[2]).toBeGreaterThan(4.8 + 4);
    }
  });
});

describe("3D lighting presets", () => {
  it("defines day, sunset and night with clearly different light", () => {
    expect([...LIGHTING_PRESETS]).toEqual(["day", "sunset", "night"]);
    for (const preset of LIGHTING_PRESETS) {
      expect(LIGHTING_CONFIG[preset]).toBeTruthy();
      expect(LIGHTING_CONFIG[preset].key.intensity).toBeGreaterThan(0);
    }
    expect(LIGHTING_CONFIG.day.sky).not.toBeNull();
    expect(LIGHTING_CONFIG.sunset.sky).not.toBeNull();
    expect(LIGHTING_CONFIG.night.sky).toBeNull();
    expect(LIGHTING_CONFIG.night.stars).toBe(true);
    expect(LIGHTING_CONFIG.night.background).not.toBe(LIGHTING_CONFIG.day.background);
    expect(LIGHTING_CONFIG.night.glass.emissiveIntensity).toBeGreaterThan(
      LIGHTING_CONFIG.day.glass.emissiveIntensity
    );
    expect(LIGHTING_CONFIG.night.accentLights).toBeGreaterThan(LIGHTING_CONFIG.day.accentLights);
    expect(LIGHTING_CONFIG.sunset.accentLights).toBeGreaterThan(LIGHTING_CONFIG.day.accentLights);
  });
});

describe("3D tour sync with the database", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("maps every residence to a unique mesh node and its live status colour", async () => {
    const [units, settings] = await Promise.all([
      prisma.residence.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
      prisma.siteSettings.findUniqueOrThrow({ where: { id: "default" } }),
    ]);

    expect(units.length).toBeGreaterThanOrEqual(28);
    const meshNames = units.map((u) => u.meshNodeName);
    expect(new Set(meshNames).size).toBe(meshNames.length);

    for (const unit of units) {
      const layout = unitLayout(unit);
      expect(layout.meshNodeName).toBe(unit.meshNodeName);
      expect(layout.color).toBe(STATUS_META[unit.status].color);
      expect(COLUMN_X[unit.columnSlot]).toBeDefined();
    }

    // The canonical 28 units use the four wings A–D and floors 1–8.
    const canonical = units.filter((u) => Object.keys(COLUMN_X).includes(u.columnSlot));
    expect(canonical.length).toBeGreaterThanOrEqual(28);
    expect(canonical.filter((u) => u.status === "AVAILABLE").length).toBe(12);

    // Saved hotspots and the default lighting preset feed the scene.
    const hotspots = parseHotspots(settings.hotspots);
    expect(hotspots.length).toBe(5);
    expect(hotspots.map((h) => h.id)).toContain("building");
    expect(hotspots.map((h) => h.id)).toContain("pool");
    expect(LIGHTING_PRESETS).toContain(settings.default3DLighting as (typeof LIGHTING_PRESETS)[number]);
  });
});
