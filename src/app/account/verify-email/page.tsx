import { getBuyerPortalConfig } from "@/lib/buyer-config";
import { BuyerVerifyEmail } from "@/components/buyer/BuyerVerifyEmail";

export const metadata = { title: "Verify your email" };

export default async function BuyerVerifyEmailPage({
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
      <h1 className="display mt-2 text-3xl text-white">Verify your email</h1>
      <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">
        Email verification confirms you control this address. It does not verify your identity or approve a purchase.
      </p>
      <BuyerVerifyEmail token={token} enabled={config.ready} />
    </>
  );
}
