"use client";

import Link from "next/link";

export default function BuyerError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="ui-surface mx-auto max-w-lg p-7 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-[#E0D2B5] bg-[#FBF6EC] text-[#8E7038]">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-5 w-5" aria-hidden="true">
          <path d="M12 8v5m0 3h.01M12 2.5l7 3v4.8c0 3.9-2.7 6.7-7 8.2-4.3-1.5-7-4.3-7-8.2V5.5l7-3z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <p className="eyebrow mt-4 text-[10px]">WE APOLOGISE</p>
      <h1 className="display mt-1.5 text-[26px] text-[#202321]">We could not open this page</h1>
      <p className="mt-2 text-sm leading-6 text-[#6E746F]">
        Your application and documents are safe. Try again, or return to your overview. If the problem continues, contact
        the MIRAI client team.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button type="button" className="btn btn-primary" onClick={() => reset()}>
          Try again
        </button>
        <Link href="/account" className="btn btn-ghost">
          Back to overview
        </Link>
      </div>
    </div>
  );
}
