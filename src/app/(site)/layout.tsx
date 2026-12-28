import { getResidences, getSettings } from "@/lib/data";
import { SiteHeader } from "@/components/public/SiteHeader";
import { SiteFooter } from "@/components/public/SiteFooter";
import { EnquiryDrawerShell } from "@/components/public/EnquiryDrawerShell";
import { isFrontendOnly } from "@/lib/demo-mode";
import { allUnitOptions } from "@/lib/units";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const frontendOnly = isFrontendOnly();
  const [settings, residences] = await Promise.all([getSettings(), getResidences()]);

  if (!settings) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <div className="card max-w-lg p-8 text-center">
          <div className="display text-2xl tracking-[0.24em] text-[#C9A45C]">MIRAI</div>
          <div className="mt-1 text-[9px] uppercase tracking-[0.2em] text-[#8CA3BA]">
            Golf View Apartment · Kigali
          </div>
          <h1 className="display mt-4 text-2xl text-white">Site not initialised yet</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#8CA3BA]">
            Start the database with <code className="font-mono text-[#9FD0F2]">npm run db:pg:start</code>{" "}
            and seed it with <code className="font-mono text-[#9FD0F2]">npm run setup</code>. Then
            reload this page.
          </p>
        </div>
      </main>
    );
  }

  return (
    <EnquiryDrawerShell
      units={allUnitOptions(residences)}
      settings={{
        address: settings.address,
        mapsUrl: settings.mapsUrl,
        phone: settings.phone,
        email: settings.email,
        whatsapp: settings.whatsapp,
      }}
      frontendOnly={frontendOnly}
    >
      <div className="flex min-h-screen flex-col">
        {frontendOnly && (
          <div
            role="status"
            className="bg-[#C9A45C] px-4 py-2 text-center text-xs font-semibold text-[#0A1622]"
          >
            Client preview · Enquiries and admin tools are not connected yet.
          </div>
        )}
        <SiteHeader />
        <div className="flex-1">{children}</div>
        <SiteFooter
          frontendOnly={frontendOnly}
          settings={{
            address: settings.address,
            phone: settings.phone,
            email: settings.email,
            whatsapp: settings.whatsapp,
            facebookUrl: settings.facebookUrl,
            instagramUrl: settings.instagramUrl,
            developerName: settings.developerName,
            contractorName: settings.contractorName,
          }}
        />
      </div>
    </EnquiryDrawerShell>
  );
}
