import Link from "next/link";
import {
  getAmenities,
  getMilestones,
  getPois,
  getResidences,
  getSettings,
  getTourSlides,
} from "@/lib/data";
import { computeKpis } from "@/lib/kpis";
import { formatUsd, formatUsdCompact } from "@/lib/format";
import { formatDistance } from "@/lib/geo";
import { StatusBadge } from "@/components/StatusBadge";
import { AmenityBento } from "@/components/public/AmenityBento";
import { PublicMatrix } from "@/components/public/PublicMatrix";
import { UNIT_TYPE_LABELS, UNIT_TYPE_SHORT, type UnitType } from "@/lib/types";
import { isFrontendOnly } from "@/lib/demo-mode";
import { publicResidenceUnits } from "@/lib/units";

export const dynamic = "force-dynamic";

function Stat({ value, label, hint }: { value: string; label: string; hint?: string }) {
  return (
    <div>
      <div className="display text-3xl text-white sm:text-[34px]">{value}</div>
      <div className="mt-1 text-xs font-medium uppercase tracking-[0.14em] text-[#C9A45C]">{label}</div>
      {hint && <div className="mt-1 text-[11px] text-[#8CA3BA]">{hint}</div>}
    </div>
  );
}

export default async function HomePage() {
  const frontendOnly = isFrontendOnly();
  const [settingsRaw, inventory, amenities, milestones, pois, slides] = await Promise.all([
    getSettings(),
    getResidences(),
    getAmenities(),
    getMilestones(),
    getPois(),
    getTourSlides(),
  ]);
  const settings = settingsRaw!;
  const units = publicResidenceUnits(inventory);
  const kpis = computeKpis(units, []);

  const available = units.filter((u) => u.status === "AVAILABLE");
  const prices = available.map((u) => u.priceUsd).filter((p): p is number => p !== null);
  const fromPrice = prices.length ? Math.min(...prices) : null;

  const picks: typeof available = [];
  for (const type of ["TWO_BR", "THREE_BR", "PENTHOUSE"] as UnitType[]) {
    const match = available.find((u) => u.type === type);
    if (match) picks.push(match);
  }
  for (const unit of available) {
    if (picks.length >= 3) break;
    if (!picks.includes(unit)) picks.push(unit);
  }
  const featured = picks.slice(0, 3);

  const nearest = [...pois].sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, 4);
  const twoBrPrice = (() => {
    const list = units
      .filter((u) => u.type === "TWO_BR" && u.status === "AVAILABLE" && u.priceUsd !== null)
      .map((u) => u.priceUsd!);
    return list.length ? Math.min(...list) : 290000;
  })();
  const threeBrPrice = (() => {
    const list = units
      .filter((u) => u.type === "THREE_BR" && u.status === "AVAILABLE" && u.priceUsd !== null)
      .map((u) => u.priceUsd!);
    return list.length ? Math.min(...list) : 320000;
  })();
  const firstMilestone = milestones[0];
  const tourPreview = slides.slice(0, 3);

  return (
    <main>
      {/* Hero */}
      <section className="relative flex min-h-screen items-start overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/hero-section.jpeg"
          alt="MIRAI Golf View Apartment at dusk"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A1622] via-[#0A1622]/55 to-[#0A1622]/20" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0A1622]/85 via-[#0A1622]/20 to-transparent" />

        <div className="relative mx-auto w-full max-w-6xl px-5 pb-10 pt-32 sm:pb-12 sm:pt-36">
          <div className="fade-up eyebrow">Kimihurura · Kigali · Rwanda</div>
          <h1 className="fade-up-2 display mt-4 max-w-3xl text-[46px] leading-[1.02] text-white sm:text-[76px]">
            Elevated living,
            <br />
            <span className="text-[#E7D3A8]">above Kigali.</span>
          </h1>
          <p className="fade-up-3 mt-6 max-w-xl text-base leading-relaxed text-[#C9D6E4] sm:text-lg">
            Eighteen two- and three-bedroom residences and two penthouses in the heart of
            Kimihurura. Panoramic views, hotel-style amenities and a clear 50/20/20/10 payment plan.
          </p>
          <div className="fade-up-3 mt-8 flex flex-wrap gap-3">
            <Link href="/residences" className="btn btn-gold">
              Explore the residences
            </Link>
            <Link href="/enquire" className="btn btn-ghost">
              Arrange a private viewing
            </Link>
          </div>
          <div className="card mt-10 grid gap-7 bg-[#0A1622]/85 p-6 shadow-2xl backdrop-blur-md sm:grid-cols-2 sm:p-8 lg:grid-cols-4">
            <Stat
              value={`${kpis.available} / ${kpis.total}`}
              label="Available now"
              hint={`${kpis.availableByType.TWO_BR} × 2BR · ${kpis.availableByType.THREE_BR} × 3BR · ${kpis.availableByType.PENTHOUSE} × PH`}
            />
            <Stat
              value={fromPrice !== null ? formatUsdCompact(fromPrice) : "—"}
              label="Starting price"
              hint={fromPrice !== null ? formatUsd(fromPrice) : undefined}
            />
            <Stat value={settings.handoverLabel} label="Planned handover" hint="Own your address in Kimihurura" />
            <Stat
              value={nearest[0] ? formatDistance(nearest[0].distanceMeters) : "—"}
              label="To the nearest café"
              hint={nearest[0]?.name}
            />
          </div>
        </div>
      </section>

      {/* Intro */}
      <section className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <div>
            <div className="eyebrow">The address</div>
            <h2 className="display mt-3 text-4xl leading-tight text-white sm:text-5xl">
              A calm home in the middle of everything.
            </h2>
          </div>
          <div className="space-y-4 text-base leading-relaxed text-[#B9C8D8]">
            <p>
              MIRAI Golf View Apartment sits on KG 2 Avenue in Kimihurura — minutes from the Kigali Convention
              Centre, embassies, schools and the city&apos;s best cafés. The building is designed around
              light, privacy and views over the hills of Kigali.
            </p>
            <p>
              Eighteen two- and three-bedroom homes and two penthouses share landscaped gardens, a
              pool, a fitness studio and a staffed arrival lounge. Prices start at{" "}
              {fromPrice !== null ? formatUsd(fromPrice) : "$290,000"}.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {(Object.keys(UNIT_TYPE_LABELS) as UnitType[])
                .filter((type) => units.some((unit) => unit.type === type))
                .map((type) => (
                <span key={type} className="chip">
                  {UNIT_TYPE_SHORT[type]} · {UNIT_TYPE_LABELS[type]}
                </span>
                ))}
            </div>
          </div>
        </div>
      </section>

      {/* Building */}
      <section id="building" className="border-y border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="eyebrow">The building</div>
              <h2 className="display mt-3 text-3xl text-white sm:text-4xl">
                Explore MIRAI
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#9FB3C8]">
                Turn through the building and see every residence level, availability and
                proposed price as it stands today.
              </p>
            </div>
            <Link href="/3d-design#tour-3d" className="btn btn-ghost btn-sm">
              Explore the 3D tour →
            </Link>
          </div>
          <div className="card p-4 sm:p-8">
            <PublicMatrix units={units} />
          </div>
        </div>
      </section>

      {/* Penthouse tour teaser */}
      {tourPreview.length > 0 && (
        <section className="border-y border-white/[0.07] bg-[#0B1928]">
          <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
            <div className="mb-9 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="eyebrow">Penthouse level</div>
                <h2 className="display mt-3 text-4xl text-white sm:text-5xl">
                  Walk through the residence
                </h2>
              </div>
              <Link href="/3d-design" className="btn btn-ghost btn-sm">
                3D view, film &amp; tour →
              </Link>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {tourPreview.map((slide) => (
                <Link
                  key={slide.id}
                  href="/3d-design"
                  className="group relative block h-72 overflow-hidden rounded-2xl border border-white/10"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={slide.imageUrl}
                    alt={slide.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-[1200ms] group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#071019] via-transparent to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-5">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C9A45C]">
                      {String(slide.orderIndex).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}
                    </div>
                    <div className="display mt-1 text-2xl text-white">{slide.title}</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Available residences */}
      <section className="border-y border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
          <div className="mb-9 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="eyebrow">Move-in ready to reserve</div>
              <h2 className="display mt-3 text-4xl text-white sm:text-5xl">Available residences</h2>
            </div>
            <Link href="/residences" className="btn btn-ghost btn-sm">
              View all 20 residences →
            </Link>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {featured.map((unit) => (
              <article key={unit.id} className="card group overflow-hidden">
                <div className="relative h-52 overflow-hidden bg-[#0A1622]">
                  {unit.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={unit.thumbnailUrl}
                      alt={`Residence ${unit.id}`}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-[1200ms] group-hover:scale-105"
                    />
                  ) : null}
                  <span className="absolute left-4 top-4 rounded-full bg-black/65 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur">
                    Unit {unit.id}
                  </span>
                  <span className="absolute right-4 top-4">
                    <StatusBadge status={unit.status} />
                  </span>
                </div>
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="display text-2xl text-white">
                        {UNIT_TYPE_LABELS[unit.type]}
                      </h3>
                      <div className="mt-1 text-xs text-[#8CA3BA]">
                        {unit.bedrooms} bedrooms · {unit.floorLabel} · {unit.viewLabel}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <div className="display text-2xl text-[#E7D3A8]">{formatUsd(unit.priceUsd)}</div>
                    <Link
                      href={`/enquire?unit=${encodeURIComponent(unit.id)}`}
                      className="btn btn-gold btn-sm"
                    >
                      Enquire
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Amenities */}
      <section className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
        <div className="mb-9 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="eyebrow">Life at MIRAI</div>
            <h2 className="display mt-3 text-4xl text-white sm:text-5xl">Amenities made for every day</h2>
          </div>
          <Link href="/amenities" className="btn btn-ghost btn-sm">
            Explore amenities →
          </Link>
        </div>
        <AmenityBento amenities={amenities} />
      </section>

      {/* Location teaser */}
      <section className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-start">
          <div>
            <div className="eyebrow">Location</div>
            <h2 className="display mt-3 text-4xl leading-tight text-white sm:text-5xl">
              In the heart of Kimihurura.
            </h2>
            <p className="mt-4 max-w-md text-base leading-relaxed text-[#B9C8D8]">
              {settings.address}. Walk to coffee, drive to the Convention Centre in minutes, and reach
              the airport in under half an hour.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/location" className="btn btn-gold btn-sm">
                See the neighbourhood map
              </Link>
              {settings.mapsUrl && (
                <a
                  href={settings.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-sm"
                >
                  Open in Google Maps ↗
                </a>
              )}
            </div>
          </div>
          <div className="card divide-y divide-white/[0.06] px-5">
            {nearest.map((poi) => (
              <div key={poi.id} className="flex items-center justify-between gap-4 py-4">
                <div>
                  <div className="text-sm font-medium text-white">{poi.name}</div>
                  <div className="mt-0.5 text-[11px] text-[#8CA3BA]">{poi.driveMinutes} min drive</div>
                </div>
                <div className="display text-xl text-[#E7D3A8]">{formatDistance(poi.distanceMeters)}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Payment plan teaser */}
      <section className="border-y border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
          <div className="mb-9 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="eyebrow">Simple and transparent</div>
              <h2 className="display mt-3 text-4xl text-white sm:text-5xl">
                A payment plan you can plan around
              </h2>
              <p className="mt-2 text-sm text-[#8CA3BA]">
                Planned handover: {settings.handoverLabel}
              </p>
            </div>
            <Link href="/buying" className="btn btn-ghost btn-sm">
              How buying works →
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {milestones.map((m) => (
              <div key={m.id} className="card p-5">
                <div className="display text-5xl text-[#E7D3A8]">{m.percentage}%</div>
                <div className="mt-3 text-sm font-semibold text-white">{m.title}</div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#8CA3BA]">{m.subtitle}</p>
              </div>
            ))}
          </div>
          {firstMilestone && (
            <p className="mt-5 text-sm text-[#9FB3C8]">
              Example: a 2-bedroom from {formatUsd(twoBrPrice)} reserves with{" "}
              <span className="font-semibold text-white">
                {formatUsd(Math.round((twoBrPrice * firstMilestone.percentage) / 100))}
              </span>
              . A 3-bedroom from {formatUsd(threeBrPrice)} reserves with{" "}
              <span className="font-semibold text-white">
                {formatUsd(Math.round((threeBrPrice * firstMilestone.percentage) / 100))}
              </span>
              .
            </p>
          )}
        </div>
      </section>

      {/* CTA band */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/mirai-living.webp" alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-[#071019]/78" />
        </div>
        <div className="relative mx-auto max-w-4xl px-5 py-12 text-center sm:py-20">
          <div className="eyebrow">Your address in Kigali</div>
          <h2 className="display mt-4 text-4xl leading-tight text-white sm:text-6xl">
            Reserve your residence at MIRAI Golf View Apartment.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-[#C9D6E4]">
            {frontendOnly
              ? "This is a visual preview. Enquiries and viewing requests will be connected when the backend is ready."
              : "Tell us what you are looking for. A sales advisor replies within one working day, and we can arrange a private viewing in person or by video."}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/enquire" className="btn btn-gold">
              Start your enquiry
            </Link>
            {settings.whatsapp && (
              <a
                href={`https://wa.me/${settings.whatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost"
              >
                WhatsApp the sales team
              </a>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
