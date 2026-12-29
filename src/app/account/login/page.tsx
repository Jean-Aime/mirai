import { Suspense } from "react";
import { UnifiedLoginForm } from "@/components/auth/UnifiedLoginForm";

export const metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

export default function AccountLoginPage() {
  return (
    <Suspense fallback={<p className="text-sm text-[#9FB3C8]">Loading sign-in...</p>}>
      <UnifiedLoginForm />
    </Suspense>
  );
}
