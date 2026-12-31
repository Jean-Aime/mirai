import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="eyebrow mb-2 text-[10px] uppercase">{eyebrow}</div>
        <h1 className="display text-[30px] leading-[1.1] text-[#202321] sm:text-[36px]" style={{ color: "#202321" }}>{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-[13.5px] leading-6 text-[#6E746F]" style={{ color: "#6E746F" }}>{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Notice({
  kind = "error",
  children,
}: {
  kind?: "error" | "success" | "info";
  children: ReactNode;
}) {
  const styles =
    kind === "error"
      ? "border-[#E5BEBE] bg-[#FBEFEF] text-[#A13F3F]"
      : kind === "success"
        ? "border-[#BBD9C9] bg-[#EDF6F1] text-[#26654A]"
        : "border-[#D6C7A6] bg-[#FAF6EC] text-[#7F6330]";
  return <div className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${styles}`}>{children}</div>;
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="ui-empty">
      <div className="text-sm font-semibold text-[#343A35]">{title}</div>
      {hint && <div className="mt-1 text-xs text-[#6E746F]">{hint}</div>}
    </div>
  );
}
