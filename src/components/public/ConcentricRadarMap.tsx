import { formatDistance } from "@/lib/geo";
import { POI_CATEGORY_LABELS, type PoiCategory, type PoiDTO } from "@/lib/types";

export const POI_COLORS: Record<PoiCategory, string> = {
  LEISURE: "#9FD0F2",
  EMBASSY: "#B8A1E3",
  SHOPPING: "#C9A45C",
  SCHOOL: "#7FC8A9",
  BUSINESS: "#E7D3A8",
  AIRPORT: "#E38B6B",
};

/**
 * Concentric radar map of Kimihurura POIs around the MIRAI site. Pin numbers
 * match the POI list rendered next to the map. Distances come from the stored
 * Haversine values, so list and map always agree.
 */
export function ConcentricRadarMap({
  siteLat,
  siteLng,
  pois,
}: {
  siteLat: number;
  siteLng: number;
  pois: PoiDTO[];
}) {
  const W = 420;
  const C = 210;
  const R = 172;
  const maxMeters = Math.max(1000, ...pois.map((p) => p.distanceMeters));
  const cosLat = Math.cos((siteLat * Math.PI) / 180);

  const points = pois.map((poi, index) => {
    const dx = (poi.lng - siteLng) * cosLat;
    const dy = poi.lat - siteLat;
    const norm = Math.hypot(dx, dy) || 1;
    const spread = R * Math.sqrt(Math.min(1, Math.max(0, poi.distanceMeters / maxMeters)));
    return {
      poi,
      index,
      x: C + (dx / norm) * spread,
      y: C - (dy / norm) * spread,
    };
  });

  const ringDistances = [0.25, 0.5, 0.75].map((f) => ({ fraction: f, meters: maxMeters * f }));
  const usedCategories = Array.from(new Set(pois.map((p) => p.category)));

  return (
    <div>
      <div className="card overflow-hidden p-3 sm:p-5">
        <svg viewBox={`0 0 ${W} ${W}`} className="h-auto w-full" role="img" aria-label="Map of points of interest around MIRAI Golf View Apartment">
          <defs>
            <radialGradient id="radar-bg" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#13273B" />
              <stop offset="100%" stopColor="#0A1622" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width={W} height={W} rx="20" fill="url(#radar-bg)" />

          {/* Distance rings (square-root scale, matching pin placement) */}
          {ringDistances.map((ring) => {
            const r = R * Math.sqrt(ring.fraction);
            return (
              <g key={ring.fraction}>
                <circle cx={C} cy={C} r={r} fill="none" stroke="rgba(255,255,255,0.10)" strokeDasharray="3 5" />
                <text x={C + r - 4} y={C - 4} textAnchor="end" fontSize="8.5" fill="#5C7288">
                  {formatDistance(ring.meters)}
                </text>
              </g>
            );
          })}
          <line x1={C - R} y1={C} x2={C + R} y2={C} stroke="rgba(255,255,255,0.05)" />
          <line x1={C} y1={C - R} x2={C} y2={C + R} stroke="rgba(255,255,255,0.05)" />

          {/* North marker */}
          <g transform={`translate(${C}, 22)`}>
            <path d="M0 -7 L4 4 L0 1.5 L-4 4 Z" fill="#C9A45C" />
            <text x="0" y="15" textAnchor="middle" fontSize="8.5" fill="#8CA3BA" letterSpacing="1.5">
              N
            </text>
          </g>

          {/* Pins */}
          {points.map(({ poi, index, x, y }) => (
            <g key={poi.id} transform={`translate(${x}, ${y})`}>
              <title>
                {index + 1}. {poi.name} — {formatDistance(poi.distanceMeters)} · {poi.driveMinutes} min drive
              </title>
              <circle r="10.5" fill={POI_COLORS[poi.category]} stroke="#0A1622" strokeWidth="2" />
              <text textAnchor="middle" y="3.3" fontSize="9" fontWeight="700" fill="#0A1622">
                {index + 1}
              </text>
            </g>
          ))}

          {/* Site marker */}
          <g transform={`translate(${C}, ${C})`}>
            <title>MIRAI Golf View Apartment — 36 KG 2 Ave, Kigali</title>
            <circle r="15" fill="rgba(201,164,92,0.16)" />
            <circle r="8" fill="#C9A45C" stroke="#0A1622" strokeWidth="2" />
            <circle r="2.6" fill="#0A1622" />
            <text y="27" textAnchor="middle" fontSize="8.5" fill="#E7D3A8" letterSpacing="1.2" fontWeight="600">
              MIRAI
            </text>
          </g>
        </svg>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
        {usedCategories.map((category) => (
          <span key={category} className="inline-flex items-center gap-1.5 text-[11px] text-[#9FB3C8]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: POI_COLORS[category] }} />
            {POI_CATEGORY_LABELS[category]}
          </span>
        ))}
      </div>
    </div>
  );
}
