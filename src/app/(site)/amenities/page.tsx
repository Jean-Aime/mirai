import type { Metadata } from "next";
import { getAmenities, getResidences, getSettings } from "@/lib/data";
import { availableUnitOptions } from "@/lib/units";
import { AmenityBento } from "@/components/public/AmenityBento";
import { EnquiryForm } from "@/components/public/EnquiryForm";
import { isFrontendOnly } from "@/lib/demo-mode";

export const metadata: Metadata = { title: "Amenities" };
export const dynamic = "force-dynamic";

export default async function AmenitiesPage() {
  const [amenities, units, settingsRaw] = await Promise.all([
    getAmenities(),
    getResidences(),
    getSettings(),
  ]);
  const settings = settingsRaw!;
  const frontendOnly = isFrontendOnly();

  return (
    <main>
      <section className="border-b border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
          <div className="eyebrow">Amenities</div>
          <h1 className="display mt-3 max-w-3xl text-4xl leading-tight text-white sm:text-6xl">
            Hotel-style living, every single day.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#B9C8D8]">
            From the infinity pool and sun deck to the fitness studio and staffed arrival lounge,
            every shared space at MIRAI Golf View Apartment is designed to make life lighter.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
        <AmenityBento amenities={amenities} />
      </section>

      <section className="border-t border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-3xl px-5 py-16 sm:py-20">
          <div className="mb-8 text-center">
            <div className="eyebrow">See it for yourself</div>
            <h2 className="display mt-3 text-3xl text-white sm:text-4xl">
              Ask about the amenities and the residences
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#8CA3BA]">
              Tell us which residence interests you and which spaces you would like to see during
              your visit.
            </p>
          </div>
          <EnquiryForm
            sourcePath="/amenities"
            units={availableUnitOptions(units)}
            defaultIntent="DETAILS"
            whatsapp={settings.whatsapp}
            frontendOnly={frontendOnly}
          />
        </div>
      </section>
    </main>
  );
}
