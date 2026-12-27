import { STATUS_META, type UnitStatus } from "@/lib/types";

/** The 5 semantic unit status tokens, shared by the admin panel and public site. */
export function StatusBadge({ status, className = "" }: { status: UnitStatus; className?: string }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none ${className}`}
      style={{ backgroundColor: meta.color, color: meta.text }}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-white/80" />
      {meta.label}
    </span>
  );
}
