import Link from "next/link";
import { formatUsdCompact } from "@/lib/format";
import { STATUS_META, type ResidenceDTO, type UnitStatus } from "@/lib/types";

type MatrixUnit = Pick<
  ResidenceDTO,
  "id" | "status" | "type" | "bedrooms" | "floor" | "priceUsd"
>;

const APARTMENT_WINGS = ["A", "B", "C"] as const;
const FLOOR_COLUMNS = [
  { floor: "G1", label: "Ground 1" },
  { floor: "G2", label: "Ground 2" },
  { floor: "1", label: "Floor 1" },
  { floor: "2", label: "Floor 2" },
  { floor: "3", label: "Floor 3" },
  { floor: "4", label: "Floor 4" },
  { floor: "5", label: "Floor 5" },
  { floor: "6", label: "Floor 6" },
  { floor: "PH", label: "Floor 7 · Penthouse" },
  { floor: "ROOF", label: "Rooftop" },
] as const;

const UNIT_ID_PATTERN = /^(?:[ABC][1-6]|PH [AB])$/;

function ApartmentTile({ unit }: { unit: MatrixUnit }) {
  const status = STATUS_META[unit.status];

  return (
    <Link
      href={`/residences/${encodeURIComponent(unit.id)}`}
      className="group/unit relative flex min-h-[92px] min-w-0 flex-col justify-between overflow-hidden rounded-xl border bg-[#0B1928] p-2 text-left text-white outline-offset-2 transition hover:-translate-y-0.5 hover:bg-[#102236] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#E7D3A8]"
      style={{ borderColor: `${status.color}55` }}
      title={`${unit.id} · ${status.label} · ${unit.bedrooms} bedrooms${unit.priceUsd !== null ? ` · ${formatUsdCompact(unit.priceUsd)}` : ""}`}
    >
      <span
        className="absolute inset-x-0 top-0 h-0.5 transition-opacity group-hover/unit:opacity-70"
        style={{ backgroundColor: status.color }}
      />
      <span className="flex min-w-0 items-center justify-between gap-1">
        <span className="display truncate text-base leading-none">{unit.id}</span>
        <span
          className="truncate rounded-full px-1.5 py-0.5 text-[8px] font-semibold leading-none"
          style={{ backgroundColor: `${status.color}25`, color: status.text }}
        >
          {status.label}
        </span>
      </span>
      <span className="mt-2 text-[8px] font-medium uppercase tracking-[0.08em] text-[#8CA3BA]">
        {unit.bedrooms} bedrooms
      </span>
      <span className="mt-1 truncate text-[10px] font-semibold leading-tight text-[#E7D3A8]">
        {unit.priceUsd !== null ? formatUsdCompact(unit.priceUsd) : "Contact for price"}
      </span>
    </Link>
  );
}

function BuildingLevelTile({
  label,
  status = "BOOKED",
}: {
  label: string;
  status?: UnitStatus;
}) {
  return (
    <div
      className="relative flex min-h-[92px] flex-col justify-between overflow-hidden rounded-xl border border-white/[0.08] bg-[#0B1928] p-3 text-[#D9E4F0]"
    >
      <span className="absolute inset-x-0 top-0 h-0.5" style={{ backgroundColor: STATUS_META[status].color }} />
      <span className="text-xs font-medium">{label}</span>
      <span className="inline-flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#E7D3A8]">
        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: STATUS_META[status].color }} />
        {STATUS_META[status].label} · building level
      </span>
    </div>
  );
}

/**
 * Horizontally scrollable building schedule for the 20 residences.
 * Residential tiles link to their detail pages; service floors are informational.
 */
export function PublicMatrix({ units }: { units: MatrixUnit[] }) {
  const apartments = units.filter((unit) => UNIT_ID_PATTERN.test(unit.id));
  const counts = apartments.reduce(
    (total, unit) => {
      total[unit.status] += 1;
      return total;
    },
    { AVAILABLE: 0, RESERVED: 0, BOOKED: 0, SOLD: 0, UNAVAILABLE: 0 } satisfies Record<UnitStatus, number>
  );

  const unitById = new Map(apartments.map((unit) => [unit.id, unit]));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Available", count: counts.AVAILABLE, color: STATUS_META.AVAILABLE.color },
          { label: "Booked", count: counts.BOOKED, color: STATUS_META.BOOKED.color },
          { label: "Total homes", count: apartments.length, color: "#E7D3A8" },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-white/[0.08] bg-[#0A1622]/70 px-3 py-2.5">
            <div className="text-[9px] font-medium uppercase tracking-[0.12em] text-[#8CA3BA]">{item.label}</div>
            <div className="display mt-1 text-2xl leading-none" style={{ color: item.color }}>{item.count}</div>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-white/[0.09] bg-gradient-to-br from-[#11253A] via-[#0C1A29] to-[#0A1622] p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[#C9A45C]">
              Residence collection
            </div>
            <h3 className="mt-1 text-sm font-medium text-white">Choose your floor</h3>
          </div>
          <span className="text-[10px] text-[#8CA3BA]">
            Swipe to explore <span aria-hidden="true">→</span>
          </span>
        </div>

        <div
          aria-label="Residence availability by floor. Scroll horizontally to view all building levels."
          className="overflow-x-auto overscroll-x-contain pb-3"
          tabIndex={0}
        >
          <div className="flex w-max gap-3">
            {FLOOR_COLUMNS.map((column, index) => {
              const isBuildingLevel = column.floor === "ROOF" || column.floor === "G1" || column.floor === "G2";
              const residenceIds =
                column.floor === "PH"
                  ? ["PH A", "PH B"]
                  : APARTMENT_WINGS.map((wing) => `${wing}${column.floor}`);

              return (
                <section
                  key={column.floor}
                  aria-label={column.label}
                  className="w-[304px] shrink-0 rounded-xl border border-white/[0.08] bg-[#0A1622]/70 p-3"
                >
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="display flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C9A45C]/25 bg-[#C9A45C]/[0.08] text-[10px] text-[#E7D3A8]">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <h4 className="truncate text-[11px] font-semibold uppercase tracking-[0.1em] text-[#E4EBF2]">
                        {column.label}
                      </h4>
                      <p className="mt-0.5 text-[9px] text-[#71869A]">
                        {isBuildingLevel ? "Building level" : `${residenceIds.length} residences`}
                      </p>
                    </div>
                    <span className="ml-auto h-px flex-1 bg-gradient-to-r from-white/10 to-transparent" />
                  </div>
                  {isBuildingLevel ? (
                    <BuildingLevelTile
                      label={column.floor === "ROOF" ? "Rooftop facilities" : `${column.label} facilities`}
                    />
                  ) : (
                    <div className={`grid gap-1.5 ${residenceIds.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
                      {residenceIds.map((id) => {
                        const unit = unitById.get(id);
                        return unit ? (
                          <ApartmentTile key={id} unit={unit} />
                        ) : (
                          <div key={id} className="min-h-[92px] rounded-xl border border-dashed border-white/[0.08]" />
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/[0.07] pt-3">
          {(["AVAILABLE", "BOOKED", "RESERVED", "SOLD", "UNAVAILABLE"] as UnitStatus[]).map((status) => (
            <span key={status} className="inline-flex items-center gap-1.5 text-[9px] text-[#9FB3C8]">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: STATUS_META[status].color }} />
              {STATUS_META[status].label}
            </span>
          ))}
          <span className="ml-auto text-[9px] text-[#71869A]">
            Select an apartment to see its details
          </span>
        </div>
      </section>
    </div>
  );
}
