export default function BuyerLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading your portal">
      <div className="space-y-2.5 border-b border-[#E2E6DF] pb-6">
        <div className="ui-skeleton h-3 w-32" />
        <div className="ui-skeleton h-10 w-80 max-w-full" />
        <div className="ui-skeleton h-3.5 w-[460px] max-w-full" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <div className="space-y-5">
          <div className="ui-skeleton h-[190px] w-full rounded-[22px]" />
          <div className="ui-surface space-y-4 p-6">
            <div className="ui-skeleton h-4 w-36" />
            <div className="ui-skeleton h-10 w-56" />
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="ui-skeleton h-16 w-full" />
              ))}
            </div>
          </div>
        </div>
        <div className="space-y-5">
          <div className="ui-surface space-y-3 p-6">
            <div className="ui-skeleton h-3 w-24" />
            <div className="ui-skeleton h-14 w-full" />
          </div>
          <div className="ui-surface space-y-3 p-6">
            <div className="ui-skeleton h-3 w-24" />
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="ui-skeleton h-11 w-full" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
