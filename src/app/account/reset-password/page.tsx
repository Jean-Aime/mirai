import { getBuyerPortalConfig } from "@/lib/buyer-config";
import { BuyerResetPasswordForm } from "@/components/buyer/BuyerResetPasswordForm";

export const metadata = { title: "Choose a new password" };

export default async function BuyerResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  const config = getBuyerPortalConfig();
  return (
    <>
      <p className="eyebrow">MIRAI BUYER PORTAL</p>
      <h1 className="display mt-2 text-3xl text-white">Choose a new password</h1>
      <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">
        Use 12 to 72 characters with at least one letter and one number.
      </p>
      <BuyerResetPasswordForm token={token} enabled={config.ready} />
    </>
  );
}
