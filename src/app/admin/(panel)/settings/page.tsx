import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getSessionActor } from "@/lib/authz";
import { can } from "@/lib/rbac";
import { SettingsClient } from "@/components/admin/SettingsClient";
import { Restricted } from "@/components/admin/Restricted";
import type { AuditLogDTO, Role } from "@/lib/types";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const actor = await getSessionActor();
  if (!can(actor, "manageUsers")) {
    return (
      <Restricted
        title="Settings"
        message="Site configuration, team roles and audit logs are available to Super Admins only."
      />
    );
  }

  const { tab } = await searchParams;

  const [settings, users, logs] = await Promise.all([
    prisma.siteSettings.findUnique({ where: { id: "default" } }),
    prisma.user.findMany({
      orderBy: [{ role: "asc" }, { name: "asc" }],
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: { assignedEnquiries: { where: { crmStatus: { not: "CLOSED" } } } },
        },
      },
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { actor: { select: { name: true, email: true } } },
    }),
  ]);

  const userPayload = users.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role as Role,
    isActive: u.isActive,
    createdAt: u.createdAt.toISOString(),
    openEnquiries: u._count.assignedEnquiries,
  }));

  const logPayload: AuditLogDTO[] = logs.map((log) => ({
    id: log.id,
    actorId: log.actorId,
    actorName: log.actor?.name ?? null,
    actorEmail: log.actor?.email ?? null,
    actorRole: log.actorRole as Role,
    entityType: log.entityType,
    entityId: log.entityId,
    action: log.action,
    beforeJson: log.beforeJson ?? null,
    afterJson: log.afterJson ?? null,
    ipAddress: log.ipAddress,
    createdAt: log.createdAt.toISOString(),
  }));

  return (
    <SettingsClient
      actorId={actor!.id}
      initialTab={tab === "team" || tab === "audit" ? tab : "site"}
      site={{
        address: settings?.address ?? "",
        phone: settings?.phone ?? "",
        email: settings?.email ?? "",
        whatsapp: settings?.whatsapp ?? "",
        facebookUrl: settings?.facebookUrl ?? "",
        instagramUrl: settings?.instagramUrl ?? "",
        mapsUrl: settings?.mapsUrl ?? "",
        siteLat: settings?.siteLat ?? -1.9448,
        siteLng: settings?.siteLng ?? 30.0886,
      }}
      users={userPayload}
      logs={logPayload}
    />
  );
}
