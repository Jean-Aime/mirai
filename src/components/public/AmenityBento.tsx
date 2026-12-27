import type { AmenityDTO } from "@/lib/types";

/** 5-slot bento: one large hero tile on the left + 4 tiles on the right. */
export function AmenityBento({ amenities }: { amenities: AmenityDTO[] }) {
  const hero = amenities.find((a) => a.slotKey === "hero");
  const tiles = ["slot1", "slot2", "slot3", "slot4"]
    .map((key) => amenities.find((a) => a.slotKey === key))
    .filter((a): a is AmenityDTO => Boolean(a));

  if (!hero && tiles.length === 0) return null;

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {hero && (
        <article className="group relative min-h-[320px] overflow-hidden rounded-3xl border border-white/10 lg:min-h-[520px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={hero.imageUrl}
            alt={hero.title}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1200ms] group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#071019] via-[#071019]/35 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
            <div className="eyebrow mb-2">Amenities</div>
            <h3 className="display text-3xl text-white sm:text-4xl">{hero.title}</h3>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#D9E4F0]">{hero.subtitle}</p>
          </div>
        </article>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {tiles.map((tile) => (
          <article
            key={tile.id}
            className="group relative min-h-[236px] overflow-hidden rounded-3xl border border-white/10"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={tile.imageUrl}
              alt={tile.title}
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1200ms] group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#071019] via-[#071019]/40 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-5">
              <h3 className="display text-xl text-white">{tile.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#D9E4F0]">{tile.subtitle}</p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
