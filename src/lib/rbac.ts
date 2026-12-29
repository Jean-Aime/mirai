import { ApiError } from "./errors";
import type { Actor, Role } from "./types";

const PERMISSION_MAP = {
  viewDashboard: ["SUPER_ADMIN", "SALES_MANAGER", "CONTENT_EDITOR", "VIEWER"],
  viewEnquiries: ["SUPER_ADMIN", "SALES_MANAGER"],
  manageEnquiries: ["SUPER_ADMIN", "SALES_MANAGER"],
  viewResidences: ["SUPER_ADMIN", "SALES_MANAGER", "CONTENT_EDITOR", "VIEWER"],
  editResidences: ["SUPER_ADMIN", "SALES_MANAGER"],
  editStructural: ["SUPER_ADMIN"],
  deleteResidence: ["SUPER_ADMIN"],
  viewMedia: ["SUPER_ADMIN", "SALES_MANAGER", "CONTENT_EDITOR", "VIEWER"],
  editMedia: ["SUPER_ADMIN", "CONTENT_EDITOR"],
  editContent: ["SUPER_ADMIN", "CONTENT_EDITOR"],
  editSettings: ["SUPER_ADMIN"],
  manageUsers: ["SUPER_ADMIN"],
  viewAudit: ["SUPER_ADMIN"],
  manageBuyerReservations: ["SUPER_ADMIN", "SALES_MANAGER"],
  manageDocumentRequirements: ["SUPER_ADMIN", "SALES_MANAGER"],
} satisfies Record<string, Role[]>;

export type Permission = keyof typeof PERMISSION_MAP;
export const PERMS: Record<Permission, Role[]> = PERMISSION_MAP;

export function can(actor: Pick<Actor, "role"> | null | undefined, permission: Permission): boolean {
  return !!actor && PERMS[permission].includes(actor.role);
}

export function assertPermission(actor: Actor, permission: Permission): void {
  if (!actor) throw new ApiError(401, "Unauthorized");
  if (!PERMS[permission].includes(actor.role)) {
    throw new ApiError(403, `Forbidden: the ${actor.role} role cannot perform this action.`);
  }
}
