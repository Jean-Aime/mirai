import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireActor } from "@/lib/authz";
import { jsonError } from "@/lib/http";
import { can } from "@/lib/rbac";
import { formatUsd } from "@/lib/format";
import {
  CRM_LABELS,
  POI_CATEGORY_LABELS,
  UNIT_TYPE_SHORT,
  type SearchResult,
} from "@/lib/types";

export const dynamic = "force-dynamic";

// Cmd+K quick jump: search unit codes (C1), lead names, POIs and admin pages.
export async function GET(req: Request) {
  try {
    const actor = await requireActor();
    const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
    if (!q) return NextResponse.json({ results: [] });

    const results: SearchResult[] = [];

    const pages = [
      { label: "Dashboard", href: "/admin", keywords: "dashboard overview kpi" },
      { label: "Residences", href: "/admin/residences", keywords: "units inventory matrix" },
      { label: "Enquiries", href: "/admin/enquiries", keywords: "leads crm viewings reservations" },
      { label: "Media", href: "/admin/media", keywords: "gallery tour 3d hotspots film" },
      { label: "Content", href: "/admin/content", keywords: "payment plan faqs pois amenities legal" },
      { label: "Settings", href: "/admin/settings", keywords: "users roles audit config" },
    ];
    for (const page of pages) {
      if (page.label.toLowerCase().includes(q.toLowerCase()) || page.keywords.includes(q.toLowerCase())) {
        results.push({ group: "Pages", label: page.label, sublabel: "Admin page", href: page.href });
      }
    }

    const [units, pois] = await Promise.all([
      prisma.residence.findMany({
        where: {
          OR: [
            { id: { contains: q, mode: "insensitive" } },
            { viewLabel: { contains: q, mode: "insensitive" } },
            { floorLabel: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 5,
        orderBy: { sortOrder: "asc" },
      }),
      prisma.poi.findMany({
        where: { name: { contains: q, mode: "insensitive" } },
        take: 4,
        orderBy: { sortOrder: "asc" },
      }),
    ]);

    for (const unit of units) {
      results.push({
        group: "Residences",
        label: `${unit.id} · ${UNIT_TYPE_SHORT[unit.type]}`,
        sublabel: `${unit.status} · ${formatUsd(unit.priceUsd)}`,
        href: `/admin/residences?unit=${encodeURIComponent(unit.id)}`,
      });
    }

    if (can(actor, "viewEnquiries")) {
      const leads = await prisma.enquiry.findMany({
        where: {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { phone: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 5,
        orderBy: { createdAt: "desc" },
      });
      for (const lead of leads) {
        results.push({
          group: "Enquiries",
          label: lead.fullName,
          sublabel: CRM_LABELS[lead.crmStatus],
          href: `/admin/enquiries?lead=${lead.id}`,
        });
      }
    }

    for (const poi of pois) {
      results.push({
        group: "POIs",
        label: poi.name,
        sublabel: POI_CATEGORY_LABELS[poi.category],
        href: "/admin/content?tab=location",
      });
    }

    if (can(actor, "manageUsers")) {
      const users = await prisma.user.findMany({
        where: { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] },
        take: 3,
        select: { id: true, name: true, email: true },
      });
      for (const user of users) {
        results.push({ group: "Pages", label: user.name, sublabel: user.email, href: "/admin/settings?tab=team" });
      }
    }

    return NextResponse.json({ results: results.slice(0, 12) });
  } catch (error) {
    return jsonError(error);
  }
}
