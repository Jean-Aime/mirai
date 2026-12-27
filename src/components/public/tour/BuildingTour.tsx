"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatUsd } from "@/lib/format";
import {
  LIGHTING_PRESETS,
  STATUS_META,
  UNIT_STATUSES,
  UNIT_TYPE_LABELS,
  type Hotspot,
  type LightingPreset,
} from "@/lib/types";
import {
  LIGHTING_LABELS,
  TOUR_DEFAULT_VIEW,
  parseHotspots,
  unitFocusView,
  unitLayout,
  type TourUnit,
  type Vec3,
} from "@/lib/tour";
import type { CameraGoal } from "./TourCanvas";

const TourCanvas = dynamic(() => import("./TourCanvas"), {
  ssr: false,
  loading: () => <TourPlaceholder />,
});

export interface BuildingTourProps {
  units: TourUnit[];
  hotspots: Hotspot[];
  defaultLighting: LightingPreset;
  frontendOnly: boolean;
}

const REFRESH_MS = 12_000;

export function BuildingTour({ units, hotspots, defaultLighting, frontendOnly }: BuildingTourProps) {
  const router = useRouter();

  // Hotspots and the boot camera are taken once from the saved settings.
  const validHotspots = useMemo(() => parseHotspots(hotspots), [hotspots]);
  const [bootView] = useState<{ camera: Vec3; target: Vec3 }>(() => {
    const first = parseHotspots(hotspots)[0];
    return first ? { camera: first.camera, target: first.target } : TOUR_DEFAULT_VIEW;
  });

  const [lighting, setLighting] = useState<LightingPreset>(defaultLighting);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeHotspotId, setActiveHotspotId] = useState<string | null>(null);
  const [cameraGoal, setCameraGoal] = useState<CameraGoal | null>(null);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const nonceRef = useRef(0);

  // Follow the saved default preset when an admin changes it.
  useEffect(() => {
    setLighting(defaultLighting);
  }, [defaultLighting]);

  // Mark the last time fresh inventory arrived from the server.
  useEffect(() => {
    setLastSync(new Date());
  }, [units]);

  // Detect WebGL once on the client.
  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      setWebgl(Boolean(gl));
    } catch {
      setWebgl(false);
    }
  }, []);

  // Pull the latest statuses from the admin panel without a page reload.
  useEffect(() => {
    if (frontendOnly) return;
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = window.setInterval(refresh, REFRESH_MS);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [frontendOnly, router]);

  const handleHover = useCallback((id: string | null) => setHoveredId(id), []);
  const handleUserOrbit = useCallback(() => setActiveHotspotId(null), []);

  // Click a residence: pin it and glide the camera to frame that block.
  const handleSelect = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      if (!id) return;
      const unit = units.find((item) => item.id === id);
      if (!unit) return;
      const view = unitFocusView(unitLayout(unit));
      nonceRef.current += 1;
      setActiveHotspotId(null);
      setCameraGoal({ camera: view.camera, target: view.target, nonce: nonceRef.current });
    },
    [units]
  );

  // Escape clears the pinned residence.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const goToHotspot = useCallback(
    (id: string) => {
      const spot = validHotspots.find((item) => item.id === id);
      if (!spot) return;
      nonceRef.current += 1;
      setActiveHotspotId(id);
      setCameraGoal({ camera: spot.camera, target: spot.target, nonce: nonceRef.current });
    },
    [validHotspots]
  );

  const resetView = useCallback(() => {
    nonceRef.current += 1;
    setActiveHotspotId(null);
    setCameraGoal({ camera: bootView.camera, target: bootView.target, nonce: nonceRef.current });
  }, [bootView]);

  const counts = useMemo(() => {
    const map: Partial<Record<string, number>> = {};
    for (const unit of units) map[unit.status] = (map[unit.status] ?? 0) + 1;
    return map;
  }, [units]);

  const hoveredUnit = hoveredId ? units.find((unit) => unit.id === hoveredId) ?? null : null;
  const selectedUnit = selectedId ? units.find((unit) => unit.id === selectedId) ?? null : null;
  const preview = hoveredUnit ?? selectedUnit;

  return (
    <div
      data-tour-root
      className="overflow-hidden rounded-3xl border border-white/10 bg-[#071019] shadow-[0_30px_80px_rgba(0,0,0,0.35)]"
    >
      <div className="relative h-[460px] w-full sm:h-[560px] lg:h-[660px]">
        {webgl === false ? (
          <NoWebGL />
        ) : (
          <TourCanvas
            units={units}
            lighting={lighting}
            hotspots={validHotspots}
            bootView={bootView}
            cameraGoal={cameraGoal}
            hoveredUnitId={hoveredId}
            selectedUnitId={selectedId}
            activeHotspotId={activeHotspotId}
            onHoverUnit={handleHover}
            onSelectUnit={handleSelect}
            onGoHotspot={goToHotspot}
            onUserOrbit={handleUserOrbit}
          />
        )}

        {/* Legend and lighting controls */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3 sm:p-4">
          <div className="rounded-2xl border border-white/10 bg-[#071019]/75 px-3 py-2 backdrop-blur">
            <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C9A45C]">
              {frontendOnly ? "Preview inventory" : "Live inventory"}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
              {UNIT_STATUSES.map((status) => (
                <span
                  key={status}
                  data-tour-count={status}
                  className="inline-flex items-center gap-1.5 text-[11px] text-[#D9E4F0]"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-[3px]"
                    style={{ backgroundColor: STATUS_META[status].color }}
                  />
                  {STATUS_META[status].label}
                  <span className="text-[#8CA3BA]">{counts[status] ?? 0}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="pointer-events-auto flex flex-col items-end gap-1.5">
            <div className="inline-flex rounded-full border border-white/15 bg-[#071019]/80 p-1 backdrop-blur">
              {LIGHTING_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setLighting(preset)}
                  aria-pressed={lighting === preset}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    lighting === preset
                      ? "bg-[#C9A45C] text-[#0A1622]"
                      : "text-[#D9E4F0] hover:bg-white/10"
                  }`}
                >
                  {LIGHTING_LABELS[preset]}
                </button>
              ))}
            </div>
            <div className="hidden items-center gap-1.5 text-[10px] text-[#B9C8D8] sm:inline-flex">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#57D69A] opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#57D69A]" />
              </span>
              {frontendOnly ? "Sample data · not connected" : "Live from the admin panel"}
              {lastSync
                ? ` · ${lastSync.toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}`
                : ""}
            </div>
          </div>
        </div>

        {/* Hotspot controls */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-end justify-between gap-2 p-3 sm:p-4">
          <div className="pointer-events-auto flex flex-wrap gap-1.5">
            {validHotspots.map((spot) => (
              <button
                key={spot.id}
                type="button"
                onClick={() => goToHotspot(spot.id)}
                aria-pressed={activeHotspotId === spot.id}
                className={`rounded-full border px-3 py-1 text-[11px] font-semibold backdrop-blur transition ${
                  activeHotspotId === spot.id
                    ? "border-[#C9A45C] bg-[#C9A45C] text-[#0A1622]"
                    : "border-white/15 bg-[#071019]/80 text-white hover:border-[#C9A45C]"
                }`}
              >
                {spot.label}
              </button>
            ))}
            <button
              type="button"
              onClick={resetView}
              className="rounded-full border border-white/15 bg-[#071019]/80 px-3 py-1 text-[11px] font-semibold text-[#B9C8D8] backdrop-blur transition hover:border-white/40 hover:text-white"
            >
              Reset view
            </button>
          </div>
          <span className="hidden rounded-full bg-black/35 px-2.5 py-1 text-[10px] text-[#D9E4F0] md:inline">
            Drag to orbit · scroll to zoom · click a residence to focus
          </span>
        </div>
      </div>

      {/* Unit details under the canvas */}
      <div
        aria-live="polite"
        className="flex min-h-[104px] items-center border-t border-white/10 bg-[#0B1928]/70 px-4 py-4 sm:min-h-[88px] sm:px-6"
      >
        {preview ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="display text-2xl leading-none text-white">{preview.id}</span>
                <span
                  className="chip"
                  style={{
                    backgroundColor: STATUS_META[preview.status].color,
                    color: STATUS_META[preview.status].text,
                    borderColor: "transparent",
                  }}
                >
                  {STATUS_META[preview.status].label}
                </span>
                <span className="chip">{UNIT_TYPE_LABELS[preview.type]}</span>
                <span className="chip">{preview.floorLabel}</span>
                <span className="font-mono text-[10px] text-[#8CA3BA]">{preview.meshNodeName}</span>
              </div>
              <div className="mt-2 text-xs leading-relaxed text-[#B9C8D8]">
                {preview.priceUsd !== null ? formatUsd(preview.priceUsd) : "Price on request"} ·{" "}
                {preview.bedrooms} bed · {preview.bathrooms} bath · {preview.areaSqm} m² ·{" "}
                {preview.aspect} aspect · {preview.viewLabel}
              </div>
            </div>
            <Link
              href={`/enquire?unit=${encodeURIComponent(preview.id)}`}
              className="btn btn-primary btn-sm"
            >
              Enquire about {preview.id} →
            </Link>
          </div>
        ) : (
          <div className="w-full">
            <div className="text-sm font-semibold text-white">
              Hover or tap a residence in the model.
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#8CA3BA]">
              {frontendOnly
                ? "Every block in this model uses sample inventory. Its mesh name comes from "
                : "Every block is generated from the live inventory. Its mesh name comes from "}
              <span className="font-mono text-[#C9D6E4]">meshNodeName</span> and its colour from
              the unit status. Click a block to focus the camera and pin its details, or pick a
              saved hotspot to move the camera.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function TourPlaceholder() {
  return (
    <div
      data-tour-loading
      className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#071019]"
    >
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#C9A45C]" />
      <div className="text-xs text-[#8CA3BA]">Loading the 3D model…</div>
    </div>
  );
}

function NoWebGL() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
      <div className="text-sm font-semibold text-white">The 3D view needs WebGL.</div>
      <p className="max-w-md text-xs leading-relaxed text-[#8CA3BA]">
        Your browser cannot draw the interactive model. Use the building elevation below to see
        the same live inventory, floor by floor.
      </p>
      <a href="#elevation" className="btn btn-ghost btn-sm">
        Open the building elevation
      </a>
    </div>
  );
}
