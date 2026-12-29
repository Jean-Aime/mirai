import { redirect } from "next/navigation";
import { getSessionActor } from "@/lib/authz";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const actor = await getSessionActor();
  if (!actor) redirect("/account/login");
  return <AdminShell actor={actor}>{children}</AdminShell>;
}
