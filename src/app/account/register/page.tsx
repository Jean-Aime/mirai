import { getBuyerPortalConfig } from "@/lib/buyer-config";
import { BuyerRegisterForm } from "@/components/buyer/BuyerRegisterForm";

export const metadata = { title: "Create account" };

export default function BuyerRegisterPage() {
  const config = getBuyerPortalConfig();
  return (
    <BuyerRegisterForm enabled={config.ready} configIssues={config.issues} />
  );
}
