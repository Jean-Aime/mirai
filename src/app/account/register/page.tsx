import { redirect } from "next/navigation";

export const metadata = { title: "Buyer portal access" };

export default function BuyerRegisterPage() {
  redirect("/enquire");
}
