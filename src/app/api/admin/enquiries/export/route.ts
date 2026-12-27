import { NextResponse } from "next/server";
import type { CrmStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireActor } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { can } from "@/lib/rbac";
import { toCsv } from "@/lib/csv";
import { CRM_LABELS, CRM_STATUSES, INTENT_LABELS, REACH_LABELS, TIME_LABELS } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const actor = await requireActor();
    if (!can(actor, "viewEnquiries")) {
      throw new ApiError(403, "Forbidden: your role cannot export leads.");
    }

    const params = new URL(req.url).searchParams;
    const status = params.get("status");
    const q = params.get("q")?.trim();

    const where: Prisma.EnquiryWhereInput = {};
    if (status && CRM_STATUSES.includes(status as CrmStatus)) {
      where.crmStatus = status as CrmStatus;
    }
    if (q) {
      where.OR = [
        { fullName: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q, mode: "insensitive" } },
      ];
    }

    const rows = await prisma.enquiry.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        unit: { select: { id: true } },
        assignedTo: { select: { name: true } },
      },
    });

    const header = [
      "Created",
      "Full name",
      "Email",
      "Phone",
      "Intent",
      "Stage",
      "Unit",
      "Preferred date",
      "Time of day",
      "Reach by",
      "Assigned to",
      "Source",
      "Viewing confirmed",
      "Notes",
      "Internal notes",
    ];

    const csvRows: (string | null)[][] = [header];
    for (const row of rows) {
      const notes = Array.isArray(row.internalNotes)
        ? (row.internalNotes as { at?: string; by?: string; text?: string }[])
            .map((n) => `[${n.at ?? ""}] ${n.by ?? ""}: ${n.text ?? ""}`)
            .join(" | ")
        : "";
      csvRows.push([
        row.createdAt.toISOString(),
        row.fullName,
        row.email,
        row.phone,
        INTENT_LABELS[row.intent],
        CRM_LABELS[row.crmStatus],
        row.unit?.id ?? "",
        row.preferredDate ?? "",
        row.timeOfDay ? (TIME_LABELS[row.timeOfDay as keyof typeof TIME_LABELS] ?? row.timeOfDay) : "",
        row.reachBy ? (REACH_LABELS[row.reachBy as keyof typeof REACH_LABELS] ?? row.reachBy) : "",
        row.assignedTo?.name ?? "",
        row.sourcePath,
        row.viewingConfirmedAt ? row.viewingConfirmedAt.toISOString() : "",
        row.notes ?? "",
        notes,
      ]);
    }

    const csv = toCsv(csvRows);
    const filename = `mirai-golf-view-enquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
