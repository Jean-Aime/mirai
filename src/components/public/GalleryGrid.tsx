"use client";

import { useMemo, useState } from "react";
import { cx } from "@/lib/format";
import {
  GALLERY_CATEGORIES,
  GALLERY_CATEGORY_LABELS,
  type GalleryCategory,
  type GalleryItemDTO,
} from "@/lib/types";

export function GalleryGrid({ items }: { items: GalleryItemDTO[] }) {
  const [filter, setFilter] = useState<"ALL" | GalleryCategory>("ALL");

  const categories = useMemo(() => {
    const present = new Set(items.map((i) => i.category));
    return GALLERY_CATEGORIES.filter((c) => present.has(c));
  }, [items]);

  const visible = useMemo(
    () => (filter === "ALL" ? items : items.filter((i) => i.category === filter)),
    [items, filter]
  );

  return (
    <div>
      <div className="mb-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilter("ALL")}
          className={cx(
            "rounded-full border px-4 py-2 text-xs font-semibold transition-colors",
            filter === "ALL"
              ? "border-[#C9A45C] bg-[#C9A45C] text-[#0A1622]"
              : "border-white/15 text-[#B9C8D8] hover:border-white/35 hover:text-white"
          )}
        >
          All ({items.length})
        </button>
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setFilter(category)}
            className={cx(
              "rounded-full border px-4 py-2 text-xs font-semibold transition-colors",
              filter === category
                ? "border-[#C9A45C] bg-[#C9A45C] text-[#0A1622]"
                : "border-white/15 text-[#B9C8D8] hover:border-white/35 hover:text-white"
            )}
          >
            {GALLERY_CATEGORY_LABELS[category]}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/12 px-6 py-16 text-center text-sm text-[#8CA3BA]">
          No images in this category yet.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {visible.map((item, index) => {
            const featured = index === 0 && filter === "ALL";
            return (
              <figure
                key={item.id}
                className={cx(
                  "group relative overflow-hidden rounded-2xl border border-white/10 bg-[#0F1E2E]",
                  featured && "col-span-2"
                )}
              >
                <div className={cx("relative w-full overflow-hidden", featured ? "aspect-[16/9]" : "aspect-[4/3]")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-[1200ms] group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#071019]/90 via-transparent to-transparent" />
                </div>
                <figcaption className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C9A45C]">
                    {GALLERY_CATEGORY_LABELS[item.category]}
                  </div>
                  <div className={cx("display mt-1 text-white", featured ? "text-2xl sm:text-3xl" : "text-lg")}>
                    {item.title}
                  </div>
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}
    </div>
  );
}
