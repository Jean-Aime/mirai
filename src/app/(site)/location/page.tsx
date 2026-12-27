import type { Metadata } from "next";
import { getPois, getResidences, getSettings } from "@/lib/data";
import { formatDistance } from "@/lib/geo";
import { availableUnitOptions } from "@/lib/units";
import { ConcentricRadarMap, POI_COLORS } from "@/components/public/ConcentricRadarMap";
import { EnquiryForm } from "@/components/public/EnquiryForm";
import { POI_CATEGORY_LABELS } from "@/lib/types";
import { isFrontendOnly } from "@/lib/demo-mode";

export const metadata: Metadata = { title: "Location" };
export const dynamic = "force-dynamic";

export default async function LocationPage() {
  const [pois, units, settingsRaw] = await Promise.all([
    getPois(),
    getResidences(),
    getSettings(),
  ]);
  const settings = settingsRaw!;
  const frontendOnly = isFrontendOnly();
  const ordered = [...pois].sort((a, b) => a.distanceMeters - b.distanceMeters);

  return (
    <main>
      <section className="border-b border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
          <div className="eyebrow">Location</div>
          <h1 className="display mt-3 max-w-3xl text-4xl leading-tight text-white sm:text-6xl">
            In the heart of Kimihurura.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#B9C8D8]">
            {settings.address}. Cafés, embassies, schools and the Kigali Convention Centre are all
            within a short drive. Distances below are straight-line from the site.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {settings.mapsUrl && (
              <a
                href={settings.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-gold btn-sm"
              >
                Open in Google Maps ↗
              </a>
            )}
            <a href={`tel:${settings.phone.replace(/\s/g, "")}`} className="btn btn-ghost btn-sm">
              Call {settings.phone}
            </a>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.05fr] lg:items-start">
          <div className="order-2 lg:sticky lg:top-24">
            <ConcentricRadarMap siteLat={settings.siteLat} siteLng={settings.siteLng} pois={ordered} />
            <p className="mt-3 text-[11px] leading-relaxed text-[#5C7288]">
              Pin numbers match the list. Rings show distance from MIRAI Golf View Apartment on a square-root
              scale so nearby places stay readable.
            </p>
          </div>

          <div className="order-1">
            <div className="eyebrow">Nearby</div>
            <h2 className="display mt-3 text-3xl text-white sm:text-4xl">
              {ordered.length} places that make life easier
            </h2>
            <div className="card mt-6 divide-y divide-white/[0.06] px-5">
              {ordered.map((poi, index) => (
                <div key={poi.id} className="flex items-center gap-4 py-4">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-[#0A1622]"
                    style={{ backgroundColor: POI_COLORS[poi.category] }}
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-white">{poi.name}</div>
                    <div className="mt-0.5 text-[11px] text-[#8CA3BA]">
                      {POI_CATEGORY_LABELS[poi.category]} · {poi.driveMinutes} min drive
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="display text-lg text-[#E7D3A8]">{formatDistance(poi.distanceMeters)}</div>
                    <div className="text-[10px] uppercase tracking-[0.12em] text-[#5C7288]">away</div>
                  </div>
                </div>
              ))}
              {ordered.length === 0 && (
                <div className="py-10 text-center text-sm text-[#8CA3BA]">
                  Points of interest will be listed here soon.
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-3xl px-5 py-8 sm:py-12">
          <div className="mb-8 text-center">
            <div className="eyebrow">Visit us</div>
            <h2 className="display mt-3 text-3xl text-white sm:text-4xl">Book a viewing in Kimihurura</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#8CA3BA]">
              {frontendOnly
                ? "Viewing requests will be connected when the backend is ready."
                : "Choose a day and time that suit you. We will confirm your slot by WhatsApp, email or phone."}
            </p>
          </div>
          <EnquiryForm
            sourcePath="/location"
            units={availableUnitOptions(units)}
            defaultIntent="VIEWING"
            whatsapp={settings.whatsapp}
            frontendOnly={frontendOnly}
          />
        </div>
      </section>
    </main>
  );
}
