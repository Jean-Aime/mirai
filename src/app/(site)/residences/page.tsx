import type { Metadata } from "next";
import Link from "next/link";
import { getResidences, getSettings } from "@/lib/data";
import { formatUsd, formatUsdCompact } from "@/lib/format";
import { publicResidenceUnits } from "@/lib/units";
import { StatusBadge } from "@/components/StatusBadge";
import { PublicMatrix } from "@/components/public/PublicMatrix";
import {
  STATUS_META,
  UNIT_STATUSES,
  UNIT_TYPE_LABELS,
  type UnitStatus,
} from "@/lib/types";

export const metadata: Metadata = { title: "The Residences" };
export const dynamic = "force-dynamic";

export default async function ResidencesPage() {
  const [inventory, settingsRaw] = await Promise.all([getResidences(), getSettings()]);
  const units = publicResidenceUnits(inventory);
  const settings = settingsRaw!;

  const available = units.filter((u) => u.status === "AVAILABLE");
  const prices = available.map((u) => u.priceUsd).filter((p): p is number => p !== null);
  const fromPrice = prices.length ? Math.min(...prices) : null;
  const startingPrice = (type: "TWO_BR" | "THREE_BR", fallback: number) => {
    const typePrices = available
      .filter((unit) => unit.type === type && unit.priceUsd !== null)
      .map((unit) => unit.priceUsd!);
    return typePrices.length ? Math.min(...typePrices) : fallback;
  };
  const twoBedroomPrice = startingPrice("TWO_BR", 290000);
  const threeBedroomPrice = startingPrice("THREE_BR", 320000);

  const counts = new Map<UnitStatus, number>();
  for (const unit of units) counts.set(unit.status, (counts.get(unit.status) ?? 0) + 1);

  return (
    <main>
      <section className="border-b border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
          <div className="eyebrow">The residences</div>
          <h1 className="display mt-3 max-w-3xl text-4xl leading-tight text-white sm:text-6xl">
            20 residences. One address.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#B9C8D8]">
            Eighteen two- and three-bedroom apartments and two penthouses across the residence.
            Check each apartment&apos;s availability and proposed price.{" "}
            {fromPrice !== null ? (
              <>
                Prices start at <span className="font-semibold text-white">{formatUsd(fromPrice)}</span>.
              </>
            ) : null}{" "}
            Handover {settings.handoverLabel}.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {UNIT_STATUSES.map((status) => (
              <span
                key={status}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-[#D9E4F0]"
              >
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: STATUS_META[status].color }} />
                {STATUS_META[status].label}
                <span className="text-[#8CA3BA]">{counts.get(status) ?? 0}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Residences and building availability */}
      <section className="border-t border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
            <div>
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="eyebrow">Available now</div>
                  <h2 className="display mt-3 text-3xl text-white sm:text-4xl">
                    {available.length} residences ready to reserve
                  </h2>
                </div>
                <Link href="/enquire" className="btn btn-gold btn-sm">
                  Ask for a private viewing
                </Link>
              </div>

              {available.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/12 px-6 py-14 text-center text-sm text-[#8CA3BA]">
                  All residences are currently reserved or sold. Contact the sales team to join the waiting
                  list for releases.
                </div>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2">
                  {available.map((unit) => (
                    <article key={unit.id} className="card group overflow-hidden">
                      <div className="relative h-48 overflow-hidden bg-[#0A1622]">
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
                        <h3 className="display text-2xl text-white">{UNIT_TYPE_LABELS[unit.type]}</h3>
                        <div className="mt-1 text-xs text-[#8CA3BA]">
                          {unit.bedrooms} bedrooms · {unit.floorLabel}
                        </div>
                        <p className="mt-2 text-sm text-[#B9C8D8]">
                          {unit.viewLabel} · {unit.aspect}
                        </p>
                        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                          <div>
                            <div className="display text-2xl text-[#E7D3A8]">{formatUsd(unit.priceUsd)}</div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Link
                              href={`/residences/${encodeURIComponent(unit.id)}`}
                              className="btn btn-ghost btn-sm"
                            >
                              View details
                            </Link>
                            <Link
                              href={`/enquire?unit=${encodeURIComponent(unit.id)}`}
                              className="btn btn-gold btn-sm"
                            >
                              Enquire
                            </Link>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              <p className="mt-8 text-xs leading-relaxed text-[#8CA3BA]">
                Reserved, booked, sold and unavailable residences are shown in the matrix alongside this list.
                Starting prices: 2-bedroom from {formatUsdCompact(twoBedroomPrice)}, 3-bedroom from{" "}
                {formatUsdCompact(threeBedroomPrice)}.
              </p>
            </div>

            <aside className="lg:sticky lg:top-24">
              <div className="mb-7">
                <div className="eyebrow">Building elevation</div>
                <h2 className="display mt-3 text-3xl text-white sm:text-4xl">The building at a glance</h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#8CA3BA]">
                  Each tile is a residence. Colours show current availability. Select a tile to see the
                  full details.
                </p>
              </div>
              <div className="card p-4 sm:p-6">
                <PublicMatrix units={units} />
              </div>
            </aside>
          </div>
        </div>
      </section>
    </main>
  );
}
