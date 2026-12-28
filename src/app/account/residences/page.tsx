import { redirect } from "next/navigation";

export const metadata = { title: "Browse residences" };

export default async function BuyerResidencesPage() {
  redirect("/residences");
}
