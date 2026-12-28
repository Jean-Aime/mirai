import Link from "next/link";
import { formatUsdCompact } from "@/lib/format";
import type { ResidenceDTO } from "@/lib/types";

type MatrixUnit = Pick<
  ResidenceDTO,
  "id" | "status" | "type" | "floor" | "columnSlot" | "priceUsd"
>;

type FloorRow = {
  level: string;
  label: string;
  priceUsd: number | null;
  bedrooms: number;
  status: "AVAILABLE" | "BOOKED";
  apartments?: number;
};

const FLOOR_ROWS: FloorRow[] = [
  { level: "8", label: "Rooftop", priceUsd: null, bedrooms: 0, status: "BOOKED", apartments: 1 },
  { level: "7", label: "Penthouse", priceUsd: null, bedrooms: 5, status: "BOOKED", apartments: 2 },
  { level: "6", label: "Floor 6", priceUsd: 350000, bedrooms: 3, status: "AVAILABLE", apartments: 3 },
  { level: "5", label: "Floor 5", priceUsd: 320000, bedrooms: 3, status: "AVAILABLE", apartments: 3 },
  { level: "4", label: "Floor 4", priceUsd: 290000, bedrooms: 2, status: "AVAILABLE", apartments: 3 },
  { level: "3", label: "Floor 3", priceUsd: 290000, bedrooms: 2, status: "AVAILABLE", apartments: 3 },
  { level: "2", label: "Floor 2", priceUsd: 280000, bedrooms: 2, status: "BOOKED", apartments: 3 },
  { level: "1", label: "Floor 1", priceUsd: 250000, bedrooms: 2, status: "BOOKED", apartments: 3 },
  { level: "G2", label: "Ground 2", priceUsd: null, bedrooms: 0, status: "BOOKED", apartments: 1 },
  { level: "G1", label: "Ground 1", priceUsd: null, bedrooms: 0, status: "BOOKED", apartments: 1 },
];

export function PublicMatrix({ units: _units }: { units: MatrixUnit[] }) {
  const availableApartments = FLOOR_ROWS.filter((row) => row.status === "AVAILABLE")
    .reduce((total, row) => total + (row.apartments ?? 0), 0);
  const bookedApartments = FLOOR_ROWS.reduce(
    (total, row) => total + (row.status === "BOOKED" ? (row.apartments ?? 0) : 0),
    0
  );

  return (
    <div>
      <div className="mb-6 grid gap-4 border-b border-white/[0.07] pb-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#136F48]/40 bg-[#136F48]/15 px-3 py-1.5 text-xs font-semibold text-[#9BE3C1]">
            <span className="h-2 w-2 rounded-full bg-[#22C98B] shadow-[0_0_12px_rgba(34,201,139,.7)]" />
            {availableApartments} available now
          </span>
          <span className="text-xs text-[#8CA3BA]">
            <strong className="text-white">{bookedApartments}</strong> already booked
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-lg border border-white/15 bg-[#C9A45C]/10 px-3 py-2 text-xs font-semibold text-[#E7D3A8]">
            Elevation
          </span>
          <Link href="/3d-design" className="rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-[#9FB3C8] transition-colors hover:border-[#C9A45C]/50 hover:text-white">
            3D model
          </Link>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-[74px_repeat(3,minmax(0,1fr))] gap-2 sm:grid-cols-[100px_repeat(3,minmax(0,1fr))] sm:gap-3">
        <div />
        {["Apartment A", "Apartment B", "Apartment C"].map((label) => (
          <div key={label} className="text-center text-[9px] font-semibold uppercase tracking-[0.16em] text-[#5C7288] sm:text-[10px]">
            {label}
          </div>
        ))}
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="min-w-[650px]">
          {FLOOR_ROWS.map((row) => {
            const special = row.apartments === 1 || row.apartments === 2;
            const booked = row.status === "BOOKED";

            return (
              <div
                key={row.level}
                className="grid grid-cols-[74px_repeat(3,minmax(0,1fr))] gap-2 py-1.5 sm:grid-cols-[100px_repeat(3,minmax(0,1fr))] sm:gap-3"
              >
                <div className="flex items-center text-[9px] font-semibold uppercase tracking-[0.12em] text-[#7F94A8] sm:text-[10px]">
                  {row.label}
                </div>

                {special ? (
                  <>
                    {row.apartments === 2 ? (
                      <>
                        <Link
                          href="/enquire"
                          className="col-span-1 flex h-[62px] flex-col items-center justify-center rounded-xl bg-[#7A252D] px-2 text-center text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.08)] transition-transform hover:-translate-y-0.5 sm:h-[68px]"
                        >
                          <span className="text-sm font-semibold">Penthouse 1</span>
                          <span className="mt-1 text-[10px] uppercase tracking-wider text-[#FFB7B7]">Booked</span>
                        </Link>
                        <Link
                          href="/enquire"
                          className="col-span-1 flex h-[62px] flex-col items-center justify-center rounded-xl bg-[#7A252D] px-2 text-center text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.08)] transition-transform hover:-translate-y-0.5 sm:h-[68px]"
                        >
                          <span className="text-sm font-semibold">Penthouse 2</span>
                          <span className="mt-1 text-[10px] uppercase tracking-wider text-[#FFB7B7]">Booked</span>
                        </Link>
                        <div className="rounded-xl border border-dashed border-white/[0.06]" />
                      </>
                    ) : (
                      <>
                        <Link
                          href="/enquire"
                          className="col-span-3 flex h-[62px] flex-col items-center justify-center rounded-xl bg-[#7A252D] px-2 text-center text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.08)] transition-transform hover:-translate-y-0.5 sm:h-[68px]"
                        >
                          <span className="text-sm font-semibold">
                            {row.level === "8" ? "Rooftop" : row.label}
                          </span>
                          <span className="mt-1 text-[10px] uppercase tracking-wider text-[#FFB7B7]">
                            Booked
                          </span>
                        </Link>
                      </>
                    )}
                  </>
                ) : (
                  ["A", "B", "C"].map((wing) => (
                    <Link
                      key={`${row.level}-${wing}`}
                      href="/enquire"
                      className={`flex h-[62px] flex-col items-center justify-center rounded-xl px-2 text-center text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.08)] transition-transform hover:-translate-y-0.5 sm:h-[68px] ${
                        booked ? "bg-[#A56612]" : "bg-[#136F48]"
                      }`}
                    >
                      <span className="text-sm font-semibold">
                        {wing}{row.level}
                      </span>
                      {row.bedrooms > 0 && (
                        <span className="mt-0.5 text-[9px] text-white/75">
                          {row.bedrooms} bedroom{row.bedrooms > 1 ? "s" : ""}
                        </span>
                      )}
                      <span className="mt-0.5 text-[10px] font-medium">
                        {row.priceUsd !== null ? formatUsdCompact(row.priceUsd) : "—"}
                      </span>
                    </Link>
                  ))
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-white/[0.07] pt-5">
        <span className="inline-flex items-center gap-2 text-xs text-[#B9C8D8]">
          <span className="h-3 w-3 rounded-[3px] bg-[#136F48]" /> Available
        </span>
        <span className="inline-flex items-center gap-2 text-xs text-[#B9C8D8]">
          <span className="h-3 w-3 rounded-[3px] bg-[#A56612]" /> Booked
        </span>
        <span className="inline-flex items-center gap-2 text-xs text-[#B9C8D8]">
          <span className="h-3 w-3 rounded-[3px] bg-[#7A252D]" /> Penthouse &amp; rooftop
        </span>
      </div>
    </div>
  );
}
