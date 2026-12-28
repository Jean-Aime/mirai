import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getSessionActor } from "@/lib/authz";
import { can } from "@/lib/rbac";
import { EnquiriesClient } from "@/components/admin/EnquiriesClient";
import { Restricted } from "@/components/admin/Restricted";
import type { AgentRow, LeadRow } from "@/lib/types";

export const metadata: Metadata = { title: "Enquiries" };
export const dynamic = "force-dynamic";

export default async function EnquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{ lead?: string }>;
}) {
  const actor = await getSessionActor();
  const { lead } = await searchParams;

  if (!can(actor, "viewEnquiries")) {
    return (
      <Restricted
        title="Enquiries"
        message="The lead, viewing and reservation CRM is available to Sales Managers and Super Admins."
      />
    );
  }

  const [rows, agents] = await Promise.all([
    prisma.enquiry.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        unit: { select: { id: true, status: true, priceUsd: true } },
        assignedTo: { select: { id: true, name: true } },
        buyerInvitation: { select: { expiresAt: true, acceptedAt: true, revokedAt: true } },
      },
    }),
    prisma.user.findMany({
      where: { isActive: true, role: { in: ["SUPER_ADMIN", "SALES_MANAGER"] } },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const leads = JSON.parse(JSON.stringify(rows)) as LeadRow[];
  const agentRows = JSON.parse(JSON.stringify(agents)) as AgentRow[];

  return (
    <EnquiriesClient
      actor={actor!}
      leads={leads}
      agents={agentRows}
      initialLeadId={lead ?? null}
      buyerInvitationsEnabled={process.env.NODE_ENV === "development"}
    />
  );
}
