import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { updateResidence, deleteResidence } from "@/lib/services/residences";
import { saveMilestones } from "@/lib/services/content";
import { addGalleryItemFromBuffer, deleteGalleryItem } from "@/lib/services/media";
import type { Actor } from "@/lib/types";

// Integration tests against the local PostgreSQL database.
// Run `npm run db:seed` first (the test resolves the four seeded role accounts).

const TEST_UNIT_ID = `ZT${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;
let admin: Actor;
let sales: Actor;
let editor: Actor;
let viewer: Actor;
let originalMilestones: { id: string; orderIndex: number; percentage: number; title: string; subtitle: string }[] = [];
const createdGalleryIds: string[] = [];
const createdAuditIds: string[] = [];

function assertLocalTestDatabase() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required for admin integration tests.");
  const hostname = new URL(databaseUrl).hostname.replace(/^\[|\]$/g, "");
  if (!["localhost", "127.0.0.1", "::1"].includes(hostname)) {
    throw new Error("Admin integration tests mutate data and may only run against a local PostgreSQL database.");
  }
}

async function actorFor(email: string): Promise<Actor> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { email },
    select: { id: true, email: true, name: true, role: true },
  });
  return user as Actor;
}

beforeAll(async () => {
  assertLocalTestDatabase();
  admin = await actorFor("admin@mirai.com");
  sales = await actorFor("sales@almasiresidence.com");
  editor = await actorFor("content@almasiresidence.com");
  viewer = await actorFor("viewer@almasiresidence.com");

  originalMilestones = await prisma.paymentMilestone.findMany({
    orderBy: { orderIndex: "asc" },
    select: { id: true, orderIndex: true, percentage: true, title: true, subtitle: true },
  });

  await prisma.residence.create({
    data: {
      id: TEST_UNIT_ID,
      type: "ONE_BR",
      bedrooms: 1,
      bathrooms: 1,
      areaSqm: 60,
      floor: 1,
      floorLabel: "Floor 1",
      columnSlot: "Z",
      aspect: "Test",
      viewLabel: "Test view",
      status: "UNAVAILABLE",
      priceUsd: null,
      meshNodeName: `Unit_${TEST_UNIT_ID}`,
      sortOrder: 999,
    },
  });
});

afterAll(async () => {
  // Remove only audit rows created for unique test entities, then restore the original plan.
  await prisma.auditLog.deleteMany({ where: { entityType: "Residence", entityId: TEST_UNIT_ID } });
  if (createdGalleryIds.length > 0) {
    await prisma.auditLog.deleteMany({
      where: { entityType: "GalleryItem", entityId: { in: createdGalleryIds } },
    });
  }
  if (createdAuditIds.length > 0) {
    await prisma.auditLog.deleteMany({ where: { id: { in: createdAuditIds } } });
  }
  await prisma.residence.deleteMany({ where: { id: TEST_UNIT_ID } });

  for (const id of createdGalleryIds) {
    await prisma.galleryItem.deleteMany({ where: { id } });
  }
  for (const m of originalMilestones) {
    await prisma.paymentMilestone.upsert({
      where: { id: m.id },
      create: m,
      update: { orderIndex: m.orderIndex, percentage: m.percentage, title: m.title, subtitle: m.subtitle },
    });
  }
  await prisma.$disconnect();
});

describe("RBAC enforcement", () => {
  it("blocks CONTENT_EDITOR and VIEWER from editing residences", async () => {
    await expect(updateResidence(editor, TEST_UNIT_ID, { priceUsd: 120000 })).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      updateResidence(viewer, TEST_UNIT_ID, { status: "UNAVAILABLE" })
    ).rejects.toMatchObject({ status: 403 });
  });

  it("blocks SALES_MANAGER from changing locked structural fields", async () => {
    await expect(
      updateResidence(sales, TEST_UNIT_ID, { meshNodeName: "Hacked_Node" })
    ).rejects.toMatchObject({ status: 403 });
    const unchanged = await prisma.residence.findUniqueOrThrow({ where: { id: TEST_UNIT_ID } });
    expect(unchanged.meshNodeName).toBe(`Unit_${TEST_UNIT_ID}`);
  });

  it("blocks SALES_MANAGER from saving the payment plan", async () => {
    await expect(
      saveMilestones(sales, {
        milestones: originalMilestones.map((m) => ({ ...m })),
      })
    ).rejects.toMatchObject({ status: 403 });
  });

  it("writes no audit entries for rejected role attempts", async () => {
    const rows = await prisma.auditLog.count({
      where: { entityType: "Residence", entityId: TEST_UNIT_ID, actorRole: { in: ["CONTENT_EDITOR", "VIEWER"] } },
    });
    expect(rows).toBe(0);
  });
});

describe("Available unit pricing invariant", () => {
  it("rejects marking a unit Available with no price or a null price", async () => {
    await expect(updateResidence(admin, TEST_UNIT_ID, { status: "AVAILABLE" })).rejects.toMatchObject({
      status: 422,
      message: expect.stringMatching(/at least \$50,000/),
    });
    await expect(
      updateResidence(admin, TEST_UNIT_ID, { status: "AVAILABLE", priceUsd: null })
    ).rejects.toMatchObject({ status: 422 });
    const still = await prisma.residence.findUniqueOrThrow({ where: { id: TEST_UNIT_ID } });
    expect(still.status).toBe("UNAVAILABLE");
  });

  it("rejects prices below $50,000", async () => {
    await expect(updateResidence(admin, TEST_UNIT_ID, { priceUsd: 40000 })).rejects.toThrow();
  });

  it("accepts Available with a valid price and records the status change in the audit log", async () => {
    const updated = await updateResidence(admin, TEST_UNIT_ID, {
      status: "AVAILABLE",
      priceUsd: 105000,
    });
    expect(updated.status).toBe("AVAILABLE");
    expect(updated.priceUsd).toBe(105000);

    const log = await prisma.auditLog.findFirst({
      where: { entityType: "Residence", entityId: TEST_UNIT_ID, action: "UPDATE" },
      orderBy: { createdAt: "desc" },
    });
    expect(log).not.toBeNull();
    expect(log?.actorId).toBe(admin.id);
    expect(log?.actorRole).toBe("SUPER_ADMIN");
    expect((log?.beforeJson as Record<string, unknown>)?.status).toBe("UNAVAILABLE");
    expect((log?.afterJson as Record<string, unknown>)?.status).toBe("AVAILABLE");
    expect((log?.afterJson as Record<string, unknown>)?.priceUsd).toBe(105000);
  });

  it("protects an approved buyer residence from reassignment or deletion", async () => {
    const buyer = await prisma.buyerAccount.create({
      data: {
        email: `buyer-test-${Date.now()}@example.test`,
        name: "Buyer Portal Test",
        passwordHash: "not-used-by-this-test",
      },
    });

    try {
      await updateResidence(admin, TEST_UNIT_ID, { status: "RESERVED" });
      await prisma.buyerReservation.create({
        data: {
          buyerId: buyer.id,
          residenceId: TEST_UNIT_ID,
          status: "APPROVED",
          priceUsd: 105000,
        },
      });

      await expect(updateResidence(admin, TEST_UNIT_ID, { status: "AVAILABLE" })).rejects.toMatchObject({
        status: 409,
      });
      await expect(deleteResidence(admin, TEST_UNIT_ID)).rejects.toMatchObject({ status: 409 });
    } finally {
      await prisma.buyerReservation.deleteMany({ where: { buyerId: buyer.id } });
      await prisma.buyerAccount.delete({ where: { id: buyer.id } });
    }
  });

  it("only lets SUPER_ADMIN delete a residence", async () => {
    await expect(deleteResidence(sales, TEST_UNIT_ID)).rejects.toMatchObject({ status: 403 });
  });
});

describe("Payment milestone total validation", () => {
  it("rejects a plan that does not total exactly 100%", async () => {
    const bad = [30, 30, 30, 5].map((percentage, i) => ({
      percentage,
      title: `Milestone ${i + 1}`,
      subtitle: "",
    }));
    await expect(saveMilestones(editor, { milestones: bad })).rejects.toThrow(/100%/);

    const unchanged = await prisma.paymentMilestone.findMany({ orderBy: { orderIndex: "asc" } });
    expect(unchanged.reduce((acc, m) => acc + m.percentage, 0)).toBe(100);
  });

  it("accepts a valid 100% plan from a CONTENT_EDITOR", async () => {
    const saved = await saveMilestones(editor, {
      milestones: originalMilestones.map((m) => ({
        id: m.id,
        percentage: m.percentage,
        title: m.title,
        subtitle: m.subtitle,
      })),
    });
    expect(saved.reduce((acc, m) => acc + m.percentage, 0)).toBe(100);
    const audit = await prisma.auditLog.findFirst({
      where: { entityType: "PaymentMilestone", entityId: "plan", actorId: editor.id },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    expect(audit).not.toBeNull();
    if (audit) createdAuditIds.push(audit.id);
  });
});

describe("Gallery upload quality gate", () => {
  it("rejects images narrower than 1600px", async () => {
    const small = await sharp({
      create: { width: 900, height: 600, channels: 3, background: { r: 15, g: 30, b: 46 } },
    })
      .jpeg()
      .toBuffer();

    await expect(
      addGalleryItemFromBuffer(editor, {
        buffer: small,
        filename: "living-room.jpg",
        title: "Living room at dusk",
        category: "INTERIORS",
      })
    ).rejects.toThrow(/1600/);
  });

  it("rejects raw filename titles such as IMG_2041", async () => {
    const large = await sharp({
      create: { width: 1600, height: 900, channels: 3, background: { r: 20, g: 40, b: 60 } },
    })
      .jpeg()
      .toBuffer();

    await expect(
      addGalleryItemFromBuffer(editor, {
        buffer: large,
        filename: "pool-dusk.jpg",
        title: "IMG_2041",
        category: "AMENITIES",
      })
    ).rejects.toThrow(/descriptive title/i);
  });

  it("accepts a 1600px+ image with a descriptive title, creates WebP/AVIF + blur, and logs the write", async () => {
    const large = await sharp({
      create: { width: 1600, height: 900, channels: 3, background: { r: 20, g: 40, b: 60 } },
    })
      .jpeg()
      .toBuffer();

    const created = await addGalleryItemFromBuffer(editor, {
      buffer: large,
      filename: "pool-dusk.jpg",
      title: "Pool at dusk test",
      category: "AMENITIES",
    });
    createdGalleryIds.push(created.id);

    expect(created.width).toBe(1600);
    expect(created.imageUrl).toMatch(/\.webp$/);
    expect(created.avifUrl).toMatch(/\.avif$/);
    expect(created.blurDataUrl).toMatch(/^data:image\/webp;base64,/);

    const log = await prisma.auditLog.findFirst({
      where: { entityType: "GalleryItem", entityId: created.id, action: "CREATE" },
    });
    expect(log?.actorId).toBe(editor.id);

    await deleteGalleryItem(editor, created.id);
  });
});
