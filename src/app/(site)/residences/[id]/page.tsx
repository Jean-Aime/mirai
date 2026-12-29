import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getResidences } from "@/lib/data";
import { formatUsd } from "@/lib/format";
import { STATUS_META, UNIT_TYPE_LABELS } from "@/lib/types";

export const dynamic = "force-dynamic";

const PUBLIC_RESIDENCE_ID = /^(?:[ABC][1-6]|PH [AB])$/;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return { title: PUBLIC_RESIDENCE_ID.test(id) ? `Residence ${id}` : "Residence not found" };
}

export default async function ResidenceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!PUBLIC_RESIDENCE_ID.test(id)) notFound();

  const residences = await getResidences();
  const residence = residences.find((unit) => unit.id === id);
  if (!residence) notFound();

  const status = STATUS_META[residence.status];
  const isPenthouse = residence.type === "PENTHOUSE";

  return (
    <main>
      <section className="border-b border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-5">
          <Link href="/residences" className="text-xs text-[#9FB3C8] transition-colors hover:text-white">
            ← All residences
          </Link>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-7 px-5 py-8 sm:py-12 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#0A1622]">
          <div className="relative min-h-[300px] bg-[#0A1622] sm:min-h-[480px]">
            {residence.thumbnailUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={residence.thumbnailUrl}
                alt={`${UNIT_TYPE_LABELS[residence.type]} residence ${residence.id}`}
                className="absolute inset-0 h-full w-full object-cover"
                fetchPriority="high"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/hero-section.jpeg"
                alt="MIRAI Golf View Apartment exterior"
                className="absolute inset-0 h-full w-full object-cover"
                fetchPriority="high"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#07111A]/90 via-transparent to-black/10" />
            <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
              <p className="eyebrow">{isPenthouse ? "PENTHOUSE COLLECTION" : `FLOOR ${residence.floor}`}</p>
              <h1 className="display mt-2 text-4xl text-white sm:text-5xl">
                Residence {residence.id}
              </h1>
              <p className="mt-2 text-sm text-[#D4DFEA]">
                {residence.bedrooms} bedrooms · {UNIT_TYPE_LABELS[residence.type]}
              </p>
            </div>
          </div>
        </div>

        <aside className="flex flex-col rounded-3xl border border-white/10 bg-[#0F1E2E] p-5 sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <span className="eyebrow">MIRAI RESIDENCE</span>
            <span className="rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em]"
              style={{ borderColor: `${status.color}80`, backgroundColor: `${status.color}30`, color: status.text }}>
              {status.label}
            </span>
          </div>

          <h2 className="display mt-4 text-3xl text-white">
            {UNIT_TYPE_LABELS[residence.type]}
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">
            {residence.viewLabel}. This page shows the current published details for this residence.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/[0.07] bg-[#0A1622]/60 p-4">
              <p className="text-[10px] uppercase tracking-[0.12em] text-[#71869A]">Bedrooms</p>
              <p className="mt-1 text-lg text-white">{residence.bedrooms}</p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0A1622]/60 p-4">
              <p className="text-[10px] uppercase tracking-[0.12em] text-[#71869A]">Floor</p>
              <p className="mt-1 text-lg text-white">{isPenthouse ? "7 · Penthouse" : residence.floor}</p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0A1622]/60 p-4">
              <p className="text-[10px] uppercase tracking-[0.12em] text-[#71869A]">View</p>
              <p className="mt-1 text-sm text-white">{residence.viewLabel}</p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0A1622]/60 p-4">
              <p className="text-[10px] uppercase tracking-[0.12em] text-[#71869A]">Aspect</p>
              <p className="mt-1 text-sm text-white">{residence.aspect}</p>
            </div>
          </div>

          <div className="mt-6 border-t border-white/10 pt-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#71869A]">
              Proposed price
            </p>
            <p className="display mt-1 text-3xl text-[#E7D3A8]">
              {residence.priceUsd !== null ? formatUsd(residence.priceUsd) : "Contact for price"}
            </p>
          </div>

          <div className="mt-5 rounded-xl border border-white/[0.07] bg-[#0A1622]/50 p-4">
            <p className="text-sm font-medium text-white">Floor plans and measurements</p>
            <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
              Ask the MIRAI sales team for verified floor plans and measured area for this residence.
            </p>
          </div>

          <div className="mt-auto flex flex-wrap gap-3 pt-6">
            <Link
              href={`/enquire?unit=${encodeURIComponent(residence.id)}`}
              className="btn btn-gold flex-1"
            >
              Ask about {residence.id}
            </Link>
            <Link href="/3d-design" className="btn btn-ghost">
              Explore 3D
            </Link>
          </div>
          <p className="mt-4 text-[10px] leading-5 text-[#71869A]">
            Availability and pricing are subject to confirmation with the MIRAI sales team.
          </p>
        </aside>
      </section>
    </main>
  );
}
