import Link from "next/link";
import { formatUsdCompact } from "@/lib/format";
import {
  STATUS_META,
  UNIT_STATUSES,
  UNIT_TYPE_SHORT,
  type ResidenceDTO,
} from "@/lib/types";

const COLS = ["A", "B", "C", "D"];
const FLOORS = [8, 7, 6, 5, 4, 3, 2, 1];

type MatrixUnit = Pick<
  ResidenceDTO,
  "id" | "status" | "type" | "floor" | "columnSlot" | "priceUsd"
>;

/**
 * Public building elevation matrix. Uses the exact same 5 status tokens and
 * column/floor slots as the admin matrix.
 */
export function PublicMatrix({ units }: { units: MatrixUnit[] }) {
  const byCell = new Map(units.map((u) => [`${u.floor}:${u.columnSlot}`, u]));
  const counts = new Map<string, number>();
  for (const unit of units) counts.set(unit.status, (counts.get(unit.status) ?? 0) + 1);

  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-x-5 gap-y-2">
        {UNIT_STATUSES.map((status) => (
          <span key={status} className="inline-flex items-center gap-2 text-xs text-[#B9C8D8]">
            <span
              className="h-3 w-3 rounded-[3px]"
              style={{ backgroundColor: STATUS_META[status].color }}
            />
            {STATUS_META[status].label}
            <span className="text-[#5C7288]">({counts.get(status) ?? 0})</span>
          </span>
        ))}
      </div>

      <div className="grid grid-cols-[48px_repeat(4,minmax(0,1fr))] gap-2 sm:grid-cols-[86px_repeat(4,minmax(0,1fr))] sm:gap-2.5">
        <div />
        {COLS.map((col) => (
          <div
            key={col}
            className="pb-1 text-center text-[10px] font-semibold uppercase tracking-[0.18em] text-[#5C7288]"
          >
            Wing {col}
          </div>
        ))}
        {FLOORS.map((floor) => (
          <div key={floor} className="contents">
            <div className="flex items-center text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5C7288]">
              {floor === 8 ? "Penthouse" : `Floor ${floor}`}
            </div>
            {COLS.map((col) => {
              const unit = byCell.get(`${floor}:${col}`);
              if (!unit) {
                return (
                  <div
                    key={`${floor}-${col}`}
                    className="flex h-[62px] items-center justify-center rounded-xl border border-dashed border-white/[0.06] text-[10px] text-white/15 sm:h-[72px]"
                  >
                    ·
                  </div>
                );
              }
              return (
                <Link
                  key={unit.id}
                  href={`/enquire?unit=${encodeURIComponent(unit.id)}`}
                  className="flex h-[62px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.10)] transition duration-200 hover:-translate-y-0.5 hover:brightness-110 sm:h-[72px]"
                  style={{ backgroundColor: STATUS_META[unit.status].color }}
                  title={`${unit.id} · ${STATUS_META[unit.status].label} · ${unit.priceUsd !== null ? `$${unit.priceUsd.toLocaleString("en-US")}` : "Price on request"}`}
                >
                  <span className="text-sm font-semibold sm:text-base">{unit.id}</span>
                  <span className="text-[10px] uppercase tracking-wider opacity-85">
                    {UNIT_TYPE_SHORT[unit.type]}
                  </span>
                  <span className="text-[10px] font-medium opacity-90">
                    {unit.priceUsd !== null ? formatUsdCompact(unit.priceUsd) : "—"}
                  </span>
                </Link>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
