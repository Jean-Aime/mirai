import { redirect } from "next/navigation";

export const metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; enabled?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  const next = typeof params.next === "string" ? params.next : "";
  if (next === "/admin" || (next.startsWith("/admin/") && !next.includes("\\"))) {
    query.set("next", next);
  }
  if (params.enabled === "1") query.set("enabled", "1");
  const suffix = query.toString();
  redirect(suffix ? `/account/login?${suffix}` : "/account/login");
}
