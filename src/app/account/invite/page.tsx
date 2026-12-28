import Link from "next/link";
import { BuyerInvitationForm } from "@/components/buyer/BuyerInvitationForm";

export const metadata = { title: "Buyer invitation" };

export default function BuyerInvitationPage() {
  return (
    <>
      <p className="eyebrow">MIRAI BUYER PORTAL</p>
      <h1 className="display mt-2 text-3xl text-white">Accept your invitation</h1>
      <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">
        Set a password for the portal access shared by the MIRAI team. Your residence enquiry is still subject to staff review.
      </p>
      <BuyerInvitationForm enabled={process.env.NODE_ENV === "development"} />
      <p className="mt-6 border-t border-white/10 pt-5 text-center text-xs leading-5 text-[#8CA3BA]">
        Have a question?{" "}
        <Link href="/enquire" className="text-[#E7D3A8] hover:text-white">Contact the MIRAI team</Link>.
      </p>
    </>
  );
}
