import { getBuyerPortalConfig } from "@/lib/buyer-config";
import { BuyerForgotPasswordForm } from "@/components/buyer/BuyerForgotPasswordForm";

export const metadata = { title: "Reset your password" };

export default function BuyerForgotPasswordPage() {
  const config = getBuyerPortalConfig();
  return (
    <>
      <p className="eyebrow">MIRAI BUYER PORTAL</p>
      <h1 className="display mt-2 text-3xl text-white">Forgot your password?</h1>
      <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">
        Enter your account email and we will send a one-time reset link that expires in 60 minutes.
      </p>
      <BuyerForgotPasswordForm enabled={config.ready} configIssues={config.issues} />
    </>
  );
}
