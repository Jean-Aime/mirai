import Link from "next/link";

export function BuyerPageHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 border-b border-[#E2E6DF] pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="eyebrow text-[10.5px]">{eyebrow}</p>
        <h1 className="display mt-2 text-[32px] leading-[1.1] text-[#202321] sm:text-[38px]">{title}</h1>
        <p className="mt-2 max-w-3xl text-[13.5px] leading-6 text-[#6E746F]">{description}</p>
      </div>
      <Link href="/residences" className="btn btn-ghost btn-sm w-full shrink-0 sm:w-auto">
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-3.5 w-3.5">
          <path d="M3 17h14M5 17V6l5-3 5 3v11M8 9h1m2 0h1m-4 3h1m2 0h1m-4 5v-3h3v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Browse residences
      </Link>
    </header>
  );
}
