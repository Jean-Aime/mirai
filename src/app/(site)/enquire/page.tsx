import type { Metadata } from "next";
import Link from "next/link";
import { getResidences, getSettings } from "@/lib/data";
import { allUnitOptions } from "@/lib/units";
import { EnquiryForm } from "@/components/public/EnquiryForm";
import { isFrontendOnly } from "@/lib/demo-mode";

export const metadata: Metadata = { title: "Enquire" };
export const dynamic = "force-dynamic";

export default async function EnquirePage({
  searchParams,
}: {
  searchParams: Promise<{ unit?: string }>;
}) {
  const { unit } = await searchParams;
  const [units, settingsRaw] = await Promise.all([getResidences(), getSettings()]);
  const settings = settingsRaw!;
  const frontendOnly = isFrontendOnly();
  const unitOptions = allUnitOptions(units);
  const hasUnit = unit && units.some((u) => u.id === unit);

  return (
    <main>
      <section className="border-b border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
          <div className="eyebrow">Enquire</div>
          <h1 className="display mt-3 max-w-3xl text-4xl leading-tight text-white sm:text-6xl">
            Let&apos;s find your residence.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#B9C8D8]">
            {frontendOnly ? (
              "This is a visual preview. Enquiry submission will be available when the backend is connected."
            ) : hasUnit ? (
              <>
                You are enquiring about <span className="font-semibold text-white">unit {unit}</span>.
                Add your details and we will confirm availability, pricing and a viewing time.
              </>
            ) : (
              <>
                Tell us what you are looking for. A sales advisor replies within one working day with
                availability, prices and a viewing time.
              </>
            )}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-14 sm:py-20">
        <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
          <aside className="card p-6 sm:p-7">
            <div className="eyebrow">Sales team</div>
            <h2 className="display mt-2 text-2xl text-white">Talk to a person</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#8CA3BA]">
              {frontendOnly
                ? "Contact information will be added when the backend is connected."
                : "Prefer a direct conversation? Reach the sales team through any of these."}
            </p>

            <div className="mt-6 space-y-4 text-sm">
              <div>
                <div className="label">Visit</div>
                <div className="text-[#E8EEF5]">{settings.address}</div>
                {settings.mapsUrl && (
                  <a
                    href={settings.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-block text-xs font-medium text-[#9FD0F2] hover:underline"
                  >
                    Open in Google Maps ↗
                  </a>
                )}
              </div>
              {settings.phone && (
                <div>
                  <div className="label">Call</div>
                  <a
                    href={`tel:${settings.phone.replace(/\s/g, "")}`}
                    className="text-[#E8EEF5] hover:text-white hover:underline"
                  >
                    {settings.phone}
                  </a>
                </div>
              )}
              {settings.email && (
                <div>
                  <div className="label">Email</div>
                  <a
                    href={`mailto:${settings.email}`}
                    className="text-[#E8EEF5] hover:text-white hover:underline"
                  >
                    {settings.email}
                  </a>
                </div>
              )}
              {settings.whatsapp && (
                <div>
                  <div className="label">WhatsApp</div>
                  <a
                    href={`https://wa.me/${settings.whatsapp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-gold btn-sm"
                  >
                    Message the sales team
                  </a>
                </div>
              )}
            </div>

            <div className="mt-7 border-t border-white/10 pt-5 text-xs leading-relaxed text-[#8CA3BA]">
              Looking for the payment plan first?{" "}
              <Link href="/buying" className="font-medium text-[#9FD0F2] hover:underline">
                See how buying works
              </Link>
              .
            </div>
          </aside>

          <EnquiryForm
            sourcePath="/enquire"
            units={unitOptions}
            defaultUnitId={hasUnit ? unit : null}
            defaultIntent={hasUnit ? "VIEWING" : "DETAILS"}
            whatsapp={settings.whatsapp}
            frontendOnly={frontendOnly}
          />
        </div>
      </section>
    </main>
  );
}
