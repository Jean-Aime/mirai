// End-to-end smoke test against a running server.
// Usage: npm run start  (or npm run dev) in one terminal, then `node scripts/smoke.mjs`.
import "dotenv/config";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";

const BASE = process.env.SMOKE_BASE ?? "http://127.0.0.1:3000";
const PASSWORD = process.env.SEED_PASSWORD;
const ADMIN_PASSWORD = process.env.ADMIN_SEED_PASSWORD || PASSWORD;
if (!PASSWORD) throw new Error("Set SEED_PASSWORD in .env before running the smoke test.");
if (!ADMIN_PASSWORD) throw new Error("Set ADMIN_SEED_PASSWORD or SEED_PASSWORD in .env before running the smoke test.");
const prisma = new PrismaClient();

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures += 1;
}

class Session {
  constructor() {
    this.cookies = new Map();
  }
  cookieHeader() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  store(res) {
    const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const raw of list) {
      const pair = raw.split(";")[0];
      const idx = pair.indexOf("=");
      const name = pair.slice(0, idx);
      const value = pair.slice(idx + 1);
      if (!value) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
  async fetch(path, opts = {}) {
    const headers = new Headers(opts.headers ?? {});
    if (this.cookies.size) headers.set("cookie", this.cookieHeader());
    const res = await fetch(BASE + path, { ...opts, headers, redirect: opts.redirect ?? "manual" });
    this.store(res);
    return res;
  }
}

function clean(html) {
  return html.replace(/<!-- -->/g, "").replace(/\s+/g, " ");
}

async function login(email, password = PASSWORD) {
  const session = new Session();
  const csrfRes = await session.fetch("/api/auth/csrf");
  const { csrfToken } = await csrfRes.json();
  const body = new URLSearchParams({
    csrfToken,
    email,
    password,
    redirect: "false",
    callbackUrl: `${BASE}/admin`,
  });
  const res = await session.fetch("/api/auth/callback/credentials", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Auth-Return-Redirect": "1",
    },
    body,
  });
  const data = await res.json().catch(() => ({}));
  const hasSession = [...session.cookies.keys()].some((k) => k.includes("session-token"));
  return { session, data, hasSession, status: res.status };
}

async function main() {
  // Wait for the server.
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${BASE}/`);
      if (res.ok) break;
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }

  // Clean leftovers from earlier runs.
  await prisma.enquiry.deleteMany({ where: { email: "smoke.test@example.com" } });
  const c1 = await prisma.residence.findUnique({ where: { id: "C1" } });
  if (!c1) throw new Error("C1 missing — run npm run db:seed first.");

  // ---------------------------------------------------------------- anonymous
  const anon = new Session();
  const home = await anon.fetch("/");
  const homeHtml = clean(await home.text());
  check("GET / → 200", home.status === 200);
  check("Home shows hero + live KPI", homeHtml.includes("Elevated living") && homeHtml.includes("12 / 28"));

  for (const path of ["/residences", "/buying", "/location", "/amenities", "/gallery", "/3d-design", "/enquire", "/privacy", "/terms"]) {
    const res = await anon.fetch(path);
    check(`GET ${path} → 200`, res.status === 200);
  }

  // 3D tour page: the server shell must carry the live inventory for the scene.
  const tourHtml = clean(await (await anon.fetch("/3d-design")).text());
  check("3D tour root renders on /3d-design", tourHtml.includes("data-tour-root"));
  check(
    "3D legend shows the live available count (12)",
    /data-tour-count="AVAILABLE"[^>]*>(?:(?!data-tour-count).)*?<span[^>]*>12<\/span>/.test(tourHtml)
  );
  check("3D scene receives meshNodeName values (Unit_C1)", tourHtml.includes("Unit_C1"));
  check("3D hotspot labels render from settings", tourHtml.includes("Pool &amp; Sun Deck"));

  const adminRedirect = await anon.fetch("/admin");
  check(
    "GET /admin without session redirects to login",
    [302, 303, 307, 308].includes(adminRedirect.status) && (adminRedirect.headers.get("location") ?? "").includes("/admin/login")
  );
  const anonPatch = await anon.fetch("/api/admin/residences/C1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "SOLD" }),
  });
  check("PATCH /api/admin/** without session → 401", anonPatch.status === 401);

  // ---------------------------------------------------------------- admin login
  const admin = await login("admin@mirai.com", ADMIN_PASSWORD);
  check("SUPER_ADMIN sign-in sets session cookie", admin.hasSession, `status ${admin.status} ${JSON.stringify(admin.data).slice(0, 120)}`);
  const adminHome = await admin.session.fetch("/admin");
  check(
    "GET /admin with SUPER_ADMIN → 200",
    adminHome.status === 200 && clean(await adminHome.text()).includes("inventory at a glance")
  );

  for (const path of ["/admin/residences", "/admin/enquiries", "/admin/media", "/admin/content", "/admin/settings"]) {
    const res = await admin.session.fetch(path);
    check(`GET ${path} as SUPER_ADMIN → 200`, res.status === 200);
  }

  const searchRes = await admin.session.fetch("/api/admin/search?q=C1");
  const search = await searchRes.json();
  check(
    "Cmd+K search finds unit C1",
    searchRes.status === 200 && search.results?.some((r) => r.group === "Residences" && r.label.startsWith("C1"))
  );

  // Invariant: Available needs price ≥ 50,000
  const badPrice = await admin.session.fetch("/api/admin/residences/C1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "AVAILABLE", priceUsd: null }),
  });
  const badPriceBody = await badPrice.json();
  check(
    "Available with null price is rejected (422)",
    badPrice.status === 422 && /50,000/.test(badPriceBody.error ?? ""),
    badPriceBody.error
  );

  // Status change → audit + public revalidation
  const book = await admin.session.fetch("/api/admin/residences/C1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "BOOKED" }),
  });
  const bookBody = await book.json();
  check(
    "PATCH C1 → BOOKED returns unit + fresh KPIs",
    book.status === 200 && bookBody.unit?.status === "BOOKED" && bookBody.kpis?.available === 11,
    `available=${bookBody.kpis?.available}`
  );
  const homeAfterBook = clean(await (await anon.fetch("/")).text());
  check("Public home reflects new count immediately (11 / 28)", homeAfterBook.includes("11 / 28"));

  const audit = await prisma.auditLog.findFirst({
    where: { entityType: "Residence", entityId: "C1", action: "UPDATE" },
    orderBy: { createdAt: "desc" },
  });
  check(
    "AuditLog row written for unit status mutation",
    !!audit && audit.actorRole === "SUPER_ADMIN" && audit.beforeJson?.status === "AVAILABLE" && audit.afterJson?.status === "BOOKED"
  );

  const revert = await admin.session.fetch("/api/admin/residences/C1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "AVAILABLE" }),
  });
  const homeAfterRevert = clean(await (await anon.fetch("/")).text());
  check("Reverting C1 → AVAILABLE restores public count (12 / 28)", revert.status === 200 && homeAfterRevert.includes("12 / 28"));

  // ---------------------------------------------------------------- viewer
  const viewer = await login("viewer@almasiresidence.com");
  check("VIEWER sign-in succeeds", viewer.hasSession);
  const viewerPatch = await viewer.session.fetch("/api/admin/residences/C1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ priceUsd: 199000 }),
  });
  check("VIEWER cannot edit residences (403)", viewerPatch.status === 403);
  const viewerSettings = await viewer.session.fetch("/admin/settings");
  check(
    "VIEWER opening /admin/settings sees access-restricted panel",
    viewerSettings.status === 200 && clean(await viewerSettings.text()).includes("Access restricted")
  );

  // ---------------------------------------------------------------- content editor
  const editor = await login("content@almasiresidence.com");
  check("CONTENT_EDITOR sign-in succeeds", editor.hasSession);
  const editorPatch = await editor.session.fetch("/api/admin/residences/C1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ priceUsd: 199000 }),
  });
  check("CONTENT_EDITOR cannot edit residences (403)", editorPatch.status === 403);

  const badPlan = await editor.session.fetch("/api/admin/content/milestones", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      milestones: [
        { percentage: 30, title: "A", subtitle: "" },
        { percentage: 30, title: "B", subtitle: "" },
        { percentage: 30, title: "C", subtitle: "" },
        { percentage: 5, title: "D", subtitle: "" },
      ],
    }),
  });
  const badPlanBody = await badPlan.json();
  check(
    "Payment plan not totalling 100% is rejected (422)",
    badPlan.status === 422 && /100%/.test(badPlanBody.error ?? ""),
    badPlanBody.error
  );
  const planStill = await prisma.paymentMilestone.findMany();
  check("Payment plan in DB unchanged after rejected save", planStill.reduce((a, m) => a + m.percentage, 0) === 100);

  // Upload quality gate over real HTTP
  const small = await sharp({ create: { width: 900, height: 600, channels: 3, background: { r: 15, g: 30, b: 46 } } }).jpeg().toBuffer();
  const fd1 = new FormData();
  fd1.append("file", new Blob([small], { type: "image/jpeg" }), "living.jpg");
  fd1.append("title", "Living room at dusk");
  fd1.append("category", "INTERIORS");
  const smallRes = await editor.session.fetch("/api/admin/media/gallery", { method: "POST", body: fd1 });
  const smallBody = await smallRes.json();
  check("Gallery upload under 1600px is rejected (422)", smallRes.status === 422 && /1600/.test(smallBody.error ?? ""), smallBody.error);

  const large = await sharp({ create: { width: 1600, height: 900, channels: 3, background: { r: 20, g: 40, b: 60 } } }).jpeg().toBuffer();
  const fd2 = new FormData();
  fd2.append("file", new Blob([large], { type: "image/jpeg" }), "IMG_2041.jpg");
  fd2.append("title", "IMG_2041");
  fd2.append("category", "AMENITIES");
  const rawNameRes = await editor.session.fetch("/api/admin/media/gallery", { method: "POST", body: fd2 });
  const rawNameBody = await rawNameRes.json();
  check("Gallery upload with raw filename title is rejected (422)", rawNameRes.status === 422 && /descriptive title/i.test(rawNameBody.error ?? ""), rawNameBody.error);

  // ---------------------------------------------------------------- public enquiry
  const preferred = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const enqRes = await anon.fetch("/api/enquire", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      intent: "VIEWING",
      fullName: "Smoke Test Buyer",
      email: "smoke.test@example.com",
      phone: "+250 788 000 111",
      unitId: "C1",
      preferredDate: preferred,
      timeOfDay: "MORNING",
      reachBy: "WHATSAPP",
      notes: "Automated smoke test enquiry.",
      sourcePath: "/enquire",
    }),
  });
  const enqBody = await enqRes.json();
  check("POST /api/enquire → 201", enqRes.status === 201 && !!enqBody.id);
  const leadsHtml = clean(await (await admin.session.fetch("/admin/enquiries")).text());
  check("New enquiry appears in admin CRM", leadsHtml.includes("Smoke Test Buyer"));
  const row = await prisma.enquiry.findFirst({ where: { email: "smoke.test@example.com" } });
  check("Enquiry stored with linked unit and source path", row?.unitId === "C1" && row?.sourcePath === "/enquire" && row?.crmStatus === "NEW");

  // Login as the sales manager and confirm viewing via the API
  const sales = await login("sales@almasiresidence.com");
  if (sales.hasSession && row) {
    const confirmRes = await sales.session.fetch(`/api/admin/enquiries/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmViewing: true }),
    });
    const confirmBody = await confirmRes.json();
    check(
      "SALES_MANAGER confirms viewing (stage + timestamp)",
      confirmRes.status === 200 && confirmBody.enquiry?.crmStatus === "VIEWING_SCHEDULED" && !!confirmBody.enquiry?.viewingConfirmedAt
    );
    const csv = await sales.session.fetch("/api/admin/enquiries/export?q=Smoke");
    const csvText = await csv.text();
    check("CSV export returns filtered lead", csv.status === 200 && csvText.includes("Smoke Test Buyer"));

    const salesSettings = await sales.session.fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address: "Hacked" }),
    });
    check("SALES_MANAGER cannot change site settings (403)", salesSettings.status === 403);
  } else {
    check("SALES_MANAGER sign-in succeeds", false);
  }
}

main()
  .catch((error) => {
    console.error("SMOKE RUN ERROR:", error);
    failures += 1;
  })
  .finally(async () => {
    // Restore seed state and remove smoke-test data.
    try {
      await prisma.residence.update({ where: { id: "C1" }, data: { status: "AVAILABLE", reservationExpiresAt: null, linkedEnquiryId: null } });
      await prisma.enquiry.deleteMany({ where: { email: "smoke.test@example.com" } });
    } catch (error) {
      console.error("Cleanup warning:", error);
    }
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nALL SMOKE CHECKS PASSED" : `\n${failures} SMOKE CHECK(S) FAILED`);
    process.exit(failures === 0 ? 0 : 1);
  });
