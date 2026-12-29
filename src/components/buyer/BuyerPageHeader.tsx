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
    <header className="mb-5 flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-1.5 font-sans text-3xl font-semibold tracking-tight text-white sm:text-4xl">{title}</h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-6 text-[#9FB3C8]">{description}</p>
      </div>
      <Link href="/residences" className="btn btn-gold w-full sm:w-auto">
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
          <path d="M3 17h14M5 17V6l5-3 5 3v11M8 9h1m2 0h1m-4 3h1m2 0h1m-4 5v-3h3v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Browse residences
      </Link>
    </header>
  );
}
