"use client";

export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="ui-surface mx-auto max-w-lg p-7 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-[#E5BEBE] bg-[#FBEFEF] text-[#A13F3F]">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-5 w-5" aria-hidden="true">
          <path d="M12 8v5m0 3h.01M10.3 3.8L2.6 17a2 2 0 001.7 3h15.4a2 2 0 001.7-3L13.7 3.8a2 2 0 00-3.4 0z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <p className="eyebrow mt-4 text-[10px]">SOMETHING WENT WRONG</p>
      <h1 className="display mt-1.5 text-[24px] text-[#202321]">This page could not be loaded</h1>
      <p className="mt-2 text-sm leading-6 text-[#6E746F]">
        Your data is safe. Try the request again. If the problem continues, refresh the page or sign in again.
      </p>
      <button type="button" className="btn btn-primary mt-5" onClick={() => reset()}>
        Try again
      </button>
    </div>
  );
}
