import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedGallery } from "@/lib/data";
import { GalleryGrid } from "@/components/public/GalleryGrid";
import type { GalleryItemDTO } from "@/lib/types";

export const metadata: Metadata = { title: "Gallery" };
export const dynamic = "force-dynamic";

export default async function GalleryPage() {
  const rows = await getPublishedGallery();
  const items: GalleryItemDTO[] = rows.map((g) => ({
    id: g.id,
    title: g.title,
    category: g.category,
    imageUrl: g.imageUrl,
    avifUrl: g.avifUrl,
    width: g.width,
    height: g.height,
    blurDataUrl: g.blurDataUrl,
    sortOrder: g.sortOrder,
    isPublished: g.isPublished,
  }));

  return (
    <main>
      <section className="border-b border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
          <div className="eyebrow">Gallery</div>
          <h1 className="display mt-3 max-w-3xl text-4xl leading-tight text-white sm:text-6xl">
            A closer look at MIRAI Golf View Apartment.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#B9C8D8]">
            Architecture, interiors, amenities and life at the residence. Images are illustrative and
            may differ in detail from the final finishes.
          </p>
        </div>
      </section>

      <section className="border-b border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-5">
          <Link href="/3d-design#film" className="btn btn-gold btn-sm">
            Watch the film
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
        <GalleryGrid items={items} />

        <div className="card mt-14 flex flex-wrap items-center justify-between gap-4 p-6 sm:p-8">
          <div>
            <div className="eyebrow">Visit in person</div>
            <h2 className="display mt-2 text-2xl text-white sm:text-3xl">
              The best view is from the terrace.
            </h2>
            <p className="mt-1.5 text-sm text-[#8CA3BA]">
              Book a private viewing of the show residence and the site.
            </p>
          </div>
          <Link href="/enquire" className="btn btn-gold">
            Arrange a viewing
          </Link>
        </div>
      </section>
    </main>
  );
}
