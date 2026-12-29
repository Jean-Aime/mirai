import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getSessionActor } from "@/lib/authz";
import { can } from "@/lib/rbac";
import { storageMode } from "@/lib/storage";
import { MediaClient } from "@/components/admin/MediaClient";
import { Restricted } from "@/components/admin/Restricted";
import type { GalleryItemDTO, Hotspot, LightingPreset, TourSlideDTO } from "@/lib/types";

export const metadata: Metadata = { title: "Media" };
export const dynamic = "force-dynamic";

export default async function MediaPage() {
  const actor = await getSessionActor();
  if (!can(actor, "viewMedia")) {
    return (
      <Restricted
        title="Media"
        message="The media library is available to signed-in team members."
      />
    );
  }

  const [gallery, slides, settings] = await Promise.all([
    prisma.galleryItem.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }] }),
    prisma.tourSlide.findMany({ orderBy: { orderIndex: "asc" } }),
    prisma.siteSettings.findUnique({ where: { id: "default" } }),
  ]);

  const items = JSON.parse(JSON.stringify(gallery)) as GalleryItemDTO[];
  const slidePayload = JSON.parse(JSON.stringify(slides)) as TourSlideDTO[];

  return (
    <MediaClient
      canEdit={can(actor, "editMedia")}
      items={items}
      slides={slidePayload}
      filmUrl={settings?.filmUrl ?? ""}
      default3DLighting={(settings?.default3DLighting as LightingPreset) ?? "day"}
      hotspots={((settings?.hotspots as unknown as Hotspot[]) ?? [])}
      storageLabel={
        storageMode() === "vercel-blob"
          ? "Vercel Blob"
          : storageMode() === "s3"
            ? "S3-compatible object storage"
            : "Local disk (public/uploads)"
      }
    />
  );
}
