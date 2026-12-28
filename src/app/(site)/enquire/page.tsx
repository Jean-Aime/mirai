import type { Metadata } from "next";
import { getResidences, getSettings } from "@/lib/data";
import { allUnitOptions } from "@/lib/units";
import { EnquiryForm } from "@/components/public/EnquiryForm";
import { SalesContactCard } from "@/components/public/SalesContactCard";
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
        <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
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

      <section className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
        <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
          <SalesContactCard
            settings={{
              address: settings.address,
              mapsUrl: settings.mapsUrl,
              phone: settings.phone,
              email: settings.email,
              whatsapp: settings.whatsapp,
            }}
            frontendOnly={frontendOnly}
          />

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
