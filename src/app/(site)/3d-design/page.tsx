import type { Metadata } from "next";
import Link from "next/link";
import {
  getResidences,
  getSettings,
  getTourSlides,
} from "@/lib/data";
import { PublicMatrix } from "@/components/public/PublicMatrix";
import { EnquiryForm } from "@/components/public/EnquiryForm";
import { BuildingTour } from "@/components/public/tour/BuildingTour";
import { formatUsd } from "@/lib/format";
import { availableUnitOptions, publicResidenceUnits } from "@/lib/units";
import { LIGHTING_PRESETS, type Hotspot, type LightingPreset } from "@/lib/types";
import type { TourUnit } from "@/lib/tour";
import { isFrontendOnly } from "@/lib/demo-mode";

export const metadata: Metadata = { title: "3D Design & Visual Tour" };
export const dynamic = "force-dynamic";

function filmEmbed(url: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) {
      return `https://www.youtube.com/embed/${u.pathname.slice(1)}`;
    }
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return `https://www.youtube.com/embed/${v}`;
      if (u.pathname.startsWith("/embed/")) return url;
    }
    if (u.hostname.includes("vimeo.com")) {
      const id = u.pathname.split("/").filter(Boolean)[0];
      if (id) return `https://player.vimeo.com/video/${id}`;
    }
    if (/\.(mp4|webm|mov)(\?.*)?$/i.test(u.pathname)) return url;
  } catch {
    return null;
  }
  return null;
}

export default async function ThreeDDesignPage() {
  const [settingsRaw, inventory, slides] = await Promise.all([
    getSettings(),
    getResidences(),
    getTourSlides(),
  ]);
  const units = publicResidenceUnits(inventory);
  const settings = settingsRaw!;
  const frontendOnly = isFrontendOnly();
  const hotspots = (settings.hotspots as unknown as Hotspot[]) ?? [];
  const embed = filmEmbed(settings.filmUrl);
  const isVideoFile = /\.(mp4|webm|mov)(\?.*)?$/i.test(settings.filmUrl);

  const defaultLighting: LightingPreset = (LIGHTING_PRESETS as readonly string[]).includes(
    settings.default3DLighting
  )
    ? (settings.default3DLighting as LightingPreset)
    : "day";

  // Plain data for the 3D scene: one entry per residence, including the mesh
  // node name and live status that colour the matching block in the model.
  const tourUnits: TourUnit[] = units.map((unit) => ({
    id: unit.id,
    status: unit.status,
    type: unit.type,
    bedrooms: unit.bedrooms,
    bathrooms: unit.bathrooms,
    areaSqm: unit.areaSqm,
    floor: unit.floor,
    floorLabel: unit.floorLabel,
    columnSlot: unit.columnSlot,
    aspect: unit.aspect,
    viewLabel: unit.viewLabel,
    priceUsd: unit.priceUsd,
    meshNodeName: unit.meshNodeName,
    thumbnailUrl: unit.thumbnailUrl,
  }));

  return (
    <main>
      <section className="border-b border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
          <div className="eyebrow">3D design &amp; visual tour</div>
          <h1 className="display mt-3 max-w-3xl text-4xl leading-tight text-white sm:text-6xl">
            See the building come alive.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#B9C8D8]">
            {frontendOnly
              ? "Explore the building in this interactive preview. Each residence is a real mesh in the 3D model, named by its mesh node and coloured by its sample status."
              : "Explore the building in real time. Each residence is a real mesh in the 3D model, named by its mesh node and coloured by its live status in the admin panel."}{" "}
            Orbit the tower, change the lighting preset, and jump between saved camera hotspots.
            Default lighting: <span className="chip capitalize">{settings.default3DLighting}</span>
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {settings.filmUrl && (
              <a href={settings.filmUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                Watch the film ↗
              </a>
            )}
            <Link href="#tour-3d" className="btn btn-gold btn-sm">
              Explore the 3D tour
            </Link>
            <Link href="#tour" className="btn btn-ghost btn-sm">
              Penthouse visual tour
            </Link>
            <Link href="#enquire-3d" className="btn btn-ghost btn-sm">
              Request a private walkthrough
            </Link>
          </div>
        </div>
      </section>

      {/* Interactive 3D tour (React Three Fiber) */}
      <section id="tour-3d" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-8 sm:py-12">
        <div className="mb-7">
          <div className="eyebrow">Interactive 3D tour</div>
          <h2 className="display mt-3 text-3xl text-white sm:text-4xl">
            Explore MIRAI Golf View Apartment in three dimensions
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#8CA3BA]">
            {frontendOnly
              ? "The scene uses sample inventory for this visual preview. Each residence mesh is named with its meshNodeName and coloured by its sample status."
              : "The scene is built from the live inventory in the database. Every residence mesh is named with its meshNodeName and coloured with its status colour, so a change in the admin panel shows here within seconds."}{" "}
            Lighting presets and camera hotspots come from Media → 3D &amp; film.
          </p>
        </div>
        <BuildingTour
          units={tourUnits}
          hotspots={hotspots}
          defaultLighting={defaultLighting}
          frontendOnly={frontendOnly}
        />
      </section>

      {/* Penthouse tour filmstrip */}
      <section id="tour" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-8 sm:py-12">
        <div className="mb-8">
          <div className="eyebrow">Penthouse visual tour</div>
          <h2 className="display mt-3 text-3xl text-white sm:text-4xl">Six frames, one level</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#8CA3BA]">
            A walk through the penthouse sequence, from arrival lounge to terrace.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {slides.map((slide, index) => (
            <figure
              key={slide.id}
              className="group relative h-[300px] overflow-hidden rounded-2xl border border-white/10 bg-[#0F1E2E]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={slide.imageUrl}
                alt={slide.title}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1400ms] group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#071019] via-[#071019]/30 to-transparent" />
              <span className="absolute left-4 top-4 rounded-full bg-black/60 px-2.5 py-1 font-mono text-[11px] text-white backdrop-blur">
                {String(index + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}
              </span>
              <figcaption className="absolute inset-x-0 bottom-0 p-5">
                <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C9A45C]">
                  {slide.eyebrow}
                </div>
                <div className="display mt-1 text-2xl text-white">{slide.title}</div>
                <p className="mt-1 text-xs leading-relaxed text-[#D9E4F0]">{slide.subtitle}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* Building elevation: the same inventory as a floor-by-floor plan */}
      <section id="elevation" className="border-t border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl scroll-mt-24 px-5 py-8 sm:py-12">
          <div className="mb-7">
            <div className="eyebrow">Building elevation</div>
            <h2 className="display mt-3 text-3xl text-white sm:text-4xl">
              The residence, floor by floor
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#8CA3BA]">
              A 2D view of the 20 residences and the same status colours. Use it for a quick
              comparison, or when 3D is unavailable.
            </p>
          </div>
          <div className="card p-4 sm:p-8">
            <PublicMatrix units={units} />
          </div>
        </div>
      </section>

      {/* Film */}
      <section id="film" className="border-b border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
          <div className="eyebrow">The film</div>
          <h2 className="display mt-3 text-3xl text-white sm:text-4xl">Watch the film</h2>
          {embed ? (
            <div className="mt-7 overflow-hidden rounded-3xl border border-white/10 bg-black">
              {isVideoFile ? (
                <video src={embed} controls className="aspect-video w-full" preload="metadata" />
              ) : (
                <iframe
                  src={embed}
                  title="MIRAI Golf View Apartment film"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="aspect-video w-full"
                />
              )}
            </div>
          ) : (
            <div className="relative mt-7 overflow-hidden rounded-3xl border border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/hero-section.jpeg" alt="MIRAI Golf View Apartment exterior" className="h-[340px] w-full object-cover sm:h-[440px]" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#071019] via-[#071019]/50 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-9">
                <div className="text-sm font-medium text-white">The film is being finished.</div>
                <p className="mt-1 max-w-lg text-xs leading-relaxed text-[#C9D6E4]">
                  Ask your advisor for a private screening, or book a live video walkthrough from
                  wherever you are.
                </p>
                <Link href="#enquire-3d" className="btn btn-gold btn-sm mt-4">
                  Request a walkthrough
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Enquiry */}
      <section id="enquire-3d" className="mx-auto max-w-3xl scroll-mt-24 px-5 py-8 sm:py-12">
        <div className="mb-8 text-center">
          <div className="eyebrow">Private walkthrough</div>
          <h2 className="display mt-3 text-3xl text-white sm:text-4xl">
            Request a live 3D walkthrough
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#8CA3BA]">
            We will walk you through your floor, the views and the amenities on a video call — from
            anywhere in the world. Available prices start at{" "}
            {(() => {
              const prices = units
                .filter((u) => u.status === "AVAILABLE" && u.priceUsd !== null)
                .map((u) => u.priceUsd!);
              return prices.length ? formatUsd(Math.min(...prices)) : "—";
            })()}
            .
          </p>
        </div>
        <EnquiryForm
          sourcePath="/3d-design"
          units={availableUnitOptions(units)}
          defaultIntent="VIEWING"
          whatsapp={settings.whatsapp}
          frontendOnly={frontendOnly}
        />
      </section>
    </main>
  );
}
