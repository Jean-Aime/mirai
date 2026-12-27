"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog, Modal } from "@/components/admin/Modal";
import { Notice, PageHeader } from "@/components/admin/ui";
import { apiRequest, errorMessage } from "@/lib/client";
import { cx } from "@/lib/format";
import {
  GALLERY_CATEGORIES,
  GALLERY_CATEGORY_LABELS,
  LIGHTING_PRESETS,
  type GalleryCategory,
  type GalleryItemDTO,
  type Hotspot,
  type LightingPreset,
  type TourSlideDTO,
} from "@/lib/types";

const MIN_WIDTH = 1600;

type Tab = "gallery" | "tour" | "config";

export function MediaClient({
  canEdit,
  items,
  slides: slideProps,
  filmUrl: filmUrlProp,
  default3DLighting,
  hotspots: hotspotsProp,
  storageLabel,
}: {
  canEdit: boolean;
  items: GalleryItemDTO[];
  slides: TourSlideDTO[];
  filmUrl: string;
  default3DLighting: LightingPreset;
  hotspots: Hotspot[];
  storageLabel: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("gallery");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function flash(message: string) {
    setError(null);
    setNotice(message);
  }
  function fail(e: unknown) {
    setNotice(null);
    setError(errorMessage(e));
  }
  function switchTab(next: Tab) {
    setTab(next);
    setError(null);
    setNotice(null);
  }

  // -------------------------------------------------------------------------
  // Gallery upload + management
  // -------------------------------------------------------------------------
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadCategory, setUploadCategory] = useState<GalleryCategory>("INTERIORS");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [editing, setEditing] = useState<{ id: string; title: string; category: GalleryCategory } | null>(null);
  const [deleting, setDeleting] = useState<GalleryItemDTO | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function pickFile(f: File) {
    setUploadError(null);
    if (!/^image\/(jpeg|png|webp|avif)$/i.test(f.type)) {
      setUploadError("Use a JPG, PNG, WebP or AVIF image.");
      return;
    }
    if (f.size > 20 * 1024 * 1024) {
      setUploadError("Image must be 20 MB or smaller.");
      return;
    }
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth < MIN_WIDTH) {
        URL.revokeObjectURL(url);
        setFile(null);
        setPreviewUrl(null);
        setUploadError(
          `“${f.name}” is ${img.naturalWidth}px wide. Upload at least ${MIN_WIDTH}px wide so the gallery stays sharp.`
        );
        return;
      }
      setFile(f);
      setPreviewUrl(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setUploadError("That file could not be read as an image.");
    };
    img.src = url;
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    if (!canEdit) return;
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) pickFile(dropped);
  }

  async function upload() {
    setUploadError(null);
    if (!file) {
      setUploadError("Choose an image first.");
      return;
    }
    if (uploadTitle.trim().length < 3) {
      setUploadError("Add a descriptive title (at least 3 characters).");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", uploadTitle.trim());
      fd.append("category", uploadCategory);
      const res = await fetch("/api/admin/media/gallery", { method: "POST", body: fd });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "Upload failed.");
      setFile(null);
      setPreviewUrl(null);
      setUploadTitle("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      flash("Image processed (WebP + AVIF + blur) and added to the gallery.");
      router.refresh();
    } catch (e) {
      setUploadError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  }

  async function patchItem(id: string, body: Record<string, unknown>, message: string) {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/media/gallery/${id}`, { method: "PATCH", body });
      flash(message);
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function moveItem(item: GalleryItemDTO, dir: -1 | 1) {
    const index = items.findIndex((i) => i.id === item.id);
    const swap = items[index + dir];
    if (!swap) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/media/gallery/${item.id}`, {
        method: "PATCH",
        body: { sortOrder: swap.sortOrder },
      });
      await apiRequest(`/api/admin/media/gallery/${swap.id}`, {
        method: "PATCH",
        body: { sortOrder: item.sortOrder },
      });
      flash("Gallery order updated.");
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/media/gallery/${editing.id}`, {
        method: "PATCH",
        body: { title: editing.title, category: editing.category },
      });
      setEditing(null);
      flash("Gallery item updated.");
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/media/gallery/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      flash("Gallery item deleted and removed from the public site.");
      router.refresh();
    } catch (e) {
      setDeleting(null);
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  // -------------------------------------------------------------------------
  // Penthouse tour
  // -------------------------------------------------------------------------
  const [slides, setSlides] = useState<TourSlideDTO[]>(slideProps);
  const slidesKey = slideProps
    .map((s) => `${s.id}:${s.orderIndex}:${s.eyebrow}:${s.title}:${s.subtitle}:${s.imageUrl}`)
    .join("|");
  useEffect(() => {
    setSlides(slideProps);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slidesKey]);

  function updateSlide(id: string, key: "eyebrow" | "title" | "subtitle" | "imageUrl", value: string) {
    setSlides((prev) => prev.map((s) => (s.id === id ? { ...s, [key]: value } : s)));
  }

  function moveSlide(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    [next[index], next[target]] = [next[target], next[index]];
    setSlides(next.map((s, i) => ({ ...s, orderIndex: i + 1 })));
  }

  async function saveTour() {
    setBusy(true);
    try {
      await apiRequest("/api/admin/media/tour", {
        method: "PUT",
        body: { slides: slides.map((s, i) => ({ ...s, orderIndex: i + 1 })) },
      });
      flash("Tour frames saved. The public tour now shows the new order and copy.");
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  // -------------------------------------------------------------------------
  // 3D & film configuration
  // -------------------------------------------------------------------------
  const [filmUrl, setFilmUrl] = useState(filmUrlProp);
  const [lighting, setLighting] = useState<LightingPreset>(default3DLighting);
  const [hotspots, setHotspots] = useState<Hotspot[]>(hotspotsProp);

  function updateHotspot(index: number, key: keyof Hotspot, value: string) {
    setHotspots((prev) => prev.map((h, i) => (i === index ? { ...h, [key]: value } : h)));
  }
  function addHotspot() {
    setHotspots((prev) => [
      ...prev,
      {
        id: `hotspot-${prev.length + 1}`,
        label: "New hotspot",
        camera: "0, 5, 12",
        target: "0, 2, 0",
      },
    ]);
  }
  function removeHotspot(index: number) {
    setHotspots((prev) => prev.filter((_, i) => i !== index));
  }

  async function saveConfig() {
    setBusy(true);
    try {
      await apiRequest("/api/admin/media/config", {
        method: "PATCH",
        body: { filmUrl: filmUrl.trim(), default3DLighting: lighting, hotspots },
      });
      flash("Film, lighting preset and hotspots saved.");
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  const publishedCount = useMemo(() => items.filter((i) => i.isPublished).length, [items]);

  return (
    <div>
      <PageHeader
        eyebrow="Visual assets"
        title="Gallery, tour & 3D media"
        description="Uploads are converted to WebP + AVIF with a blur placeholder. Images under 1600px wide and raw filenames are rejected."
        actions={
          <div className="flex flex-wrap gap-1.5 rounded-full border border-white/12 bg-[#0F1E2E] p-1">
            {(
              [
                ["gallery", `Gallery Grid (${items.length})`],
                ["tour", `Penthouse Tour (${slides.length})`],
                ["config", "3D Hotspots & Film"],
              ] as [Tab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => switchTab(key)}
                className={cx(
                  "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  tab === key ? "bg-[#9FD0F2] text-[#0A1622]" : "text-[#8CA3BA] hover:text-white"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      {!canEdit && (
        <div className="mb-5">
          <Notice kind="info">
            Read-only: the Content Editor or Super Admin role is needed to change media.
          </Notice>
        </div>
      )}
      {(error || notice) && (
        <div className="mb-5 space-y-2">
          {error && <Notice>{error}</Notice>}
          {notice && <Notice kind="success">{notice}</Notice>}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Gallery                                                             */}
      {/* ------------------------------------------------------------------ */}
      {tab === "gallery" && (
        <div className="space-y-6">
          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="display text-xl text-white">Upload a gallery image</h2>
                <p className="mt-0.5 text-xs text-[#8CA3BA]">
                  Minimum {MIN_WIDTH}px wide · max 20 MB · JPG, PNG, WebP or AVIF · storage: {storageLabel}
                </p>
              </div>
              <span className="chip">
                {publishedCount} of {items.length} published
              </span>
            </div>

            <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                onClick={() => canEdit && fileInputRef.current?.click()}
                className={cx(
                  "flex min-h-[200px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-8 text-center transition-colors",
                  dragOver ? "border-[#9FD0F2] bg-[#9FD0F2]/[0.06]" : "border-white/15 hover:border-white/30",
                  !canEdit && "cursor-not-allowed opacity-50"
                )}
              >
                {previewUrl ? (
                  <div className="w-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt="Selected upload preview"
                      className="mx-auto max-h-52 w-auto rounded-xl border border-white/10 object-contain"
                    />
                    <div className="mt-3 text-xs text-[#C9D6E4]">
                      {file?.name} · {(file ? file.size / 1024 / 1024 : 0).toFixed(1)} MB
                    </div>
                    <div className="mt-1 text-[11px] text-[#8CA3BA]">Click to choose a different file</div>
                  </div>
                ) : (
                  <>
                    <div className="text-sm font-medium text-[#E8EEF5]">
                      Drag &amp; drop an image here, or click to browse
                    </div>
                    <div className="mt-1.5 text-xs text-[#8CA3BA]">
                      Landscape images look best (4:3 or 16:9). Images under {MIN_WIDTH}px wide are rejected.
                    </div>
                  </>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) pickFile(f);
                  }}
                  disabled={!canEdit}
                />
              </div>

              <div className="space-y-4">
                <div>
                  <label className="label" htmlFor="gallery-title">
                    Public title
                  </label>
                  <input
                    id="gallery-title"
                    className="input"
                    placeholder="e.g. Living room at sunset"
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    disabled={!canEdit || uploading}
                  />
                  <div className="mt-1.5 text-[11px] leading-relaxed text-[#5C7288]">
                    Descriptive titles only. Raw filenames such as “IMG_2041”, “building2” or “home
                    realistic” are rejected.
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="gallery-category">
                    Category
                  </label>
                  <select
                    id="gallery-category"
                    className="input"
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value as GalleryCategory)}
                    disabled={!canEdit || uploading}
                  >
                    {GALLERY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {GALLERY_CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
                {uploadError && <Notice>{uploadError}</Notice>}
                <button
                  type="button"
                  className="btn btn-primary w-full"
                  onClick={() => void upload()}
                  disabled={!canEdit || uploading || !file}
                >
                  {uploading ? "Processing & uploading…" : "Upload & publish"}
                </button>
              </div>
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="display text-xl text-white">Gallery library</h2>
              <span className="text-xs text-[#8CA3BA]">Draft items stay hidden from the public gallery.</span>
            </div>
            {items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/12 px-6 py-12 text-center text-sm text-[#8CA3BA]">
                No gallery items yet. Upload your first image above.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((item, index) => (
                  <div key={item.id} className="card overflow-hidden">
                    <div className="relative h-44 w-full overflow-hidden bg-[#0A1622]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className={cx("h-full w-full object-cover", !item.isPublished && "opacity-45")}
                      />
                      <span className="absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-white backdrop-blur">
                        {GALLERY_CATEGORY_LABELS[item.category]}
                      </span>
                      <span
                        className={cx(
                          "absolute right-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-semibold",
                          item.isPublished
                            ? "bg-[#136F48] text-white"
                            : "bg-white/15 text-white"
                        )}
                      >
                        {item.isPublished ? "Published" : "Draft"}
                      </span>
                    </div>
                    <div className="p-4">
                      <div className="truncate text-sm font-medium text-white" title={item.title}>
                        {item.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#8CA3BA]">
                        {item.width} × {item.height}px · order {item.sortOrder}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={!canEdit || busy}
                          onClick={() => setEditing({ id: item.id, title: item.title, category: item.category })}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={!canEdit || busy}
                          onClick={() =>
                            void patchItem(
                              item.id,
                              { isPublished: !item.isPublished },
                              item.isPublished ? "Moved to draft (hidden from the public gallery)." : "Published to the public gallery."
                            )
                          }
                        >
                          {item.isPublished ? "Unpublish" : "Publish"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={!canEdit || busy || index === 0}
                          onClick={() => void moveItem(item, -1)}
                          aria-label="Move earlier"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={!canEdit || busy || index === items.length - 1}
                          onClick={() => void moveItem(item, 1)}
                          aria-label="Move later"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm text-[#FFB4B4]"
                          disabled={!canEdit || busy}
                          onClick={() => setDeleting(item)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Penthouse tour                                                      */}
      {/* ------------------------------------------------------------------ */}
      {tab === "tour" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#8CA3BA]">
              Six frames shown on the home page and the 3D page. Reorder with the arrows; positions
              update to 01 / 06 … 06 / 06 on save.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void saveTour()}
              disabled={!canEdit || busy}
            >
              {busy ? "Saving…" : "Save tour"}
            </button>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            {slides.map((slide, index) => (
              <div key={slide.id} className="card overflow-hidden">
                <div className="relative h-40 w-full bg-[#0A1622]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={slide.imageUrl} alt={slide.title} className="h-full w-full object-cover" />
                  <span className="absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-1 font-mono text-[11px] text-white backdrop-blur">
                    {String(index + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}
                  </span>
                  <div className="absolute right-3 top-3 flex gap-1.5">
                    <button
                      type="button"
                      className="rounded-full bg-black/65 px-2.5 py-1 text-xs text-white backdrop-blur disabled:opacity-35"
                      onClick={() => moveSlide(index, -1)}
                      disabled={!canEdit || index === 0}
                      aria-label="Move frame earlier"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="rounded-full bg-black/65 px-2.5 py-1 text-xs text-white backdrop-blur disabled:opacity-35"
                      onClick={() => moveSlide(index, 1)}
                      disabled={!canEdit || index === slides.length - 1}
                      aria-label="Move frame later"
                    >
                      ↓
                    </button>
                  </div>
                </div>
                <div className="grid gap-3 p-4 sm:grid-cols-2">
                  <div>
                    <div className="label">Eyebrow</div>
                    <input
                      className="input"
                      value={slide.eyebrow}
                      onChange={(e) => updateSlide(slide.id, "eyebrow", e.target.value)}
                      disabled={!canEdit}
                    />
                  </div>
                  <div>
                    <div className="label">Title</div>
                    <input
                      className="input"
                      value={slide.title}
                      onChange={(e) => updateSlide(slide.id, "title", e.target.value)}
                      disabled={!canEdit}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <div className="label">Subtitle</div>
                    <textarea
                      className="input min-h-[64px]"
                      value={slide.subtitle}
                      onChange={(e) => updateSlide(slide.id, "subtitle", e.target.value)}
                      disabled={!canEdit}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <div className="label">High-resolution image URL (1600px+ recommended)</div>
                    <input
                      className="input"
                      value={slide.imageUrl}
                      onChange={(e) => updateSlide(slide.id, "imageUrl", e.target.value)}
                      disabled={!canEdit}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* 3D & film config                                                    */}
      {/* ------------------------------------------------------------------ */}
      {tab === "config" && (
        <div className="space-y-5">
          <section className="card p-5 sm:p-6">
            <h2 className="display text-xl text-white">Promotional film</h2>
            <p className="mt-0.5 text-xs text-[#8CA3BA]">
              Shown on the 3D page as “Watch the film”. Leave empty to hide the film CTA.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-[1.6fr_1fr]">
              <div>
                <div className="label">Film URL (YouTube, Vimeo or MP4)</div>
                <input
                  className="input"
                  placeholder="https://www.youtube.com/embed/…"
                  value={filmUrl}
                  onChange={(e) => setFilmUrl(e.target.value)}
                  disabled={!canEdit || busy}
                />
              </div>
              <div>
                <div className="label">Default 3D lighting preset</div>
                <select
                  className="input"
                  value={lighting}
                  onChange={(e) => setLighting(e.target.value as LightingPreset)}
                  disabled={!canEdit || busy}
                >
                  {LIGHTING_PRESETS.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset === "day" ? "Day" : preset === "sunset" ? "Sunset" : "Night"}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="display text-xl text-white">3D hotspots</h2>
                <p className="mt-0.5 text-xs text-[#8CA3BA]">
                  Labels and camera coordinates for the 3D scene: Building, Arrival, Reception, Pool,
                  Gardens. Format: x, y, z.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={addHotspot}
                disabled={!canEdit || busy || hotspots.length >= 12}
              >
                + Add hotspot
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {hotspots.map((hotspot, index) => (
                <div
                  key={`${hotspot.id}-${index}`}
                  className="grid gap-3 rounded-2xl border border-white/[0.07] bg-[#0A1622]/50 p-4 sm:grid-cols-[1fr_1.2fr_1.2fr_1.2fr_auto]"
                >
                  <div>
                    <div className="label">Key</div>
                    <input
                      className="input"
                      value={hotspot.id}
                      onChange={(e) => updateHotspot(index, "id", e.target.value)}
                      disabled={!canEdit || busy}
                    />
                  </div>
                  <div>
                    <div className="label">Label</div>
                    <input
                      className="input"
                      value={hotspot.label}
                      onChange={(e) => updateHotspot(index, "label", e.target.value)}
                      disabled={!canEdit || busy}
                    />
                  </div>
                  <div>
                    <div className="label">Camera (x, y, z)</div>
                    <input
                      className="input font-mono text-xs"
                      value={hotspot.camera}
                      onChange={(e) => updateHotspot(index, "camera", e.target.value)}
                      disabled={!canEdit || busy}
                    />
                  </div>
                  <div>
                    <div className="label">Target (x, y, z)</div>
                    <input
                      className="input font-mono text-xs"
                      value={hotspot.target}
                      onChange={(e) => updateHotspot(index, "target", e.target.value)}
                      disabled={!canEdit || busy}
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm text-[#FFB4B4]"
                      onClick={() => removeHotspot(index)}
                      disabled={!canEdit || busy || hotspots.length <= 1}
                      aria-label={`Remove hotspot ${hotspot.label}`}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void saveConfig()}
              disabled={!canEdit || busy}
            >
              {busy ? "Saving…" : "Save 3D & film config"}
            </button>
          </div>
        </div>
      )}

      {/* Edit gallery item modal */}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title="Edit gallery item"
      >
        {editing && (
          <div className="space-y-4">
            <div>
              <div className="label">Public title</div>
              <input
                className="input"
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                disabled={busy}
              />
              <div className="mt-1.5 text-[11px] text-[#5C7288]">
                Raw filenames (“IMG_…”, “building2”, “home realistic”) are rejected.
              </div>
            </div>
            <div>
              <div className="label">Category</div>
              <select
                className="input"
                value={editing.category}
                onChange={(e) =>
                  setEditing({ ...editing, category: e.target.value as GalleryCategory })
                }
                disabled={busy}
              >
                {GALLERY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {GALLERY_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void saveEdit()} disabled={busy}>
                {busy ? "Saving…" : "Save item"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title={deleting ? `Delete “${deleting.title}”?` : "Delete gallery item?"}
        message="This removes the image from the public gallery and deletes its stored files. This cannot be undone."
        confirmLabel="Delete image"
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
