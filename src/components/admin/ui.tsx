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
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="eyebrow mb-1.5">{eyebrow}</div>
        <h1 className="display text-[28px] leading-tight text-white sm:text-[32px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#8CA3BA]">{description}</p>}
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
      ? "border-[#C82829]/50 bg-[#C82829]/10 text-[#FFB4B4]"
      : kind === "success"
        ? "border-[#136F48]/60 bg-[#136F48]/15 text-[#9BE3C1]"
        : "border-[#9FD0F2]/30 bg-[#9FD0F2]/10 text-[#C9E6FA]";
  return <div className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${styles}`}>{children}</div>;
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-white/12 px-6 py-10 text-center">
      <div className="text-sm font-medium text-[#C9D6E4]">{title}</div>
      {hint && <div className="mt-1 text-xs text-[#8CA3BA]">{hint}</div>}
    </div>
  );
}
