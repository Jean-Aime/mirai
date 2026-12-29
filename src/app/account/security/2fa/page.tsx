import { redirect } from "next/navigation";

export const metadata = { title: "Account security" };

export default function BuyerTwoFactorPage() {
  redirect("/account");
}
