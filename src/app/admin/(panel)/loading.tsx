export default function AdminLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading admin page">
      <div className="space-y-2.5">
        <div className="ui-skeleton h-3 w-28" />
        <div className="ui-skeleton h-9 w-72 max-w-full" />
        <div className="ui-skeleton h-3.5 w-[520px] max-w-full" />
      </div>
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="ui-surface p-5">
            <div className="ui-skeleton h-2.5 w-24" />
            <div className="ui-skeleton mt-4 h-9 w-20" />
            <div className="ui-skeleton mt-3 h-2.5 w-32" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
        <div className="ui-surface space-y-3.5 p-6">
          <div className="ui-skeleton h-4 w-40" />
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="ui-skeleton h-3 w-full" />
          ))}
        </div>
        <div className="ui-surface space-y-3.5 p-6">
          <div className="ui-skeleton h-4 w-36" />
          <div className="ui-skeleton h-36 w-full" />
        </div>
      </div>
    </div>
  );
}
