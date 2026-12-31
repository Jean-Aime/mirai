import Link from "next/link";

export interface BuyerOpsSummary {
  totalBuyers: number;
  activeApplications: number;
  awaitingReview: number;
  kycPending: number;
  agreementsAwaiting: number;
  approved: number;
  paymentsAwaiting: number;
  completed: number;
  funnel: { label: string; count: number; color: string }[];
  registrationTrend: { label: string; count: number }[];
  statusDistribution: { label: string; count: number; color: string }[];
  recentBuyers: {
    id: string;
    name: string;
    email: string;
    buyerCode: string | null;
    createdAt: string;
    caseId: string | null;
    status: string | null;
  }[];
  pendingActions: {
    label: string;
    count: number;
    href: string;
    tone: "gold" | "forest" | "muted";
  }[];
}

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(1, Math.floor(diff / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

const TONE_DOT: Record<string, string> = {
  gold: "#C58B35",
  forest: "#244A3B",
  muted: "#B3BBB4",
};

export function BuyerOpsPanel({ ops }: { ops: BuyerOpsSummary }) {
  const maxTrend = Math.max(1, ...ops.registrationTrend.map((item) => item.count));
  const totalCases = Math.max(1, ops.funnel[0]?.count ?? 0);
  const totalStatus = Math.max(1, ops.statusDistribution.reduce((sum, item) => sum + item.count, 0));

  const primaryKpis = [
    { label: "Registered buyers", value: ops.totalBuyers, hint: "All buyer accounts", accent: "#B99A62" },
    { label: "Active applications", value: ops.activeApplications, hint: "In progress now", accent: "#244A3B" },
    { label: "Awaiting review", value: ops.awaitingReview, hint: "Staff decision needed", accent: "#5B806C" },
    { label: "Payments to verify", value: ops.paymentsAwaiting, hint: "Proof submitted", accent: "#C58B35" },
  ];

  const secondaryKpis = [
    { label: "KYC pending", value: ops.kycPending, href: "/admin/buyers?queue=kyc" },
    { label: "Agreements to review", value: ops.agreementsAwaiting, href: "/admin/buyers?queue=agreements" },
    { label: "Approved — letter / wire", value: ops.approved, href: "/admin/buyers?queue=approved" },
    { label: "Completed files", value: ops.completed, href: "/admin/buyers?queue=complete" },
  ];

  return (
    <section className="mb-7 space-y-5" aria-label="Buyer operations overview">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-[10px]">BUYER OPERATIONS</p>
          <h2 className="display mt-1.5 text-[22px] leading-tight text-[#202321]">Onboarding at a glance</h2>
        </div>
        <Link href="/admin/buyers" className="btn btn-primary btn-sm">
          Open buyer applications
        </Link>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {primaryKpis.map((kpi) => (
          <div key={kpi.label} className="ui-surface relative overflow-hidden p-5">
            <span
              className="absolute inset-x-0 top-0 h-[3px]"
              style={{ background: `linear-gradient(90deg, transparent, ${kpi.accent}, transparent)` }}
            />
            <p className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-[#6E746F]">{kpi.label}</p>
            <p className="mt-2.5 font-['Manrope'] text-[36px] font-bold leading-none tracking-[-0.04em] text-[#202321]">
              {kpi.value}
            </p>
            <p className="mt-2 text-[11.5px] text-[#7A827C]">{kpi.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {secondaryKpis.map((kpi) => (
          <Link
            key={kpi.label}
            href={kpi.href}
            className="group flex items-center justify-between gap-3 rounded-[13px] border border-[#E2E6DF] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(32,35,33,0.03)] transition-all hover:-translate-y-0.5 hover:border-[#C7D0C4] hover:shadow-[0_12px_28px_-20px_rgba(32,45,38,0.35)]"
          >
            <span>
              <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#6E746F]">{kpi.label}</span>
              <span className="mt-1 block font-['Manrope'] text-[24px] font-bold leading-none text-[#202321]">{kpi.value}</span>
            </span>
            <span className="grid h-8 w-8 place-items-center rounded-full border border-[#E4E8E1] text-[#7A827C] transition-colors group-hover:border-[#244A3B]/30 group-hover:bg-[#EEF3EE] group-hover:text-[#244A3B]">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-3.5 w-3.5" aria-hidden="true">
                <path d="M5 10h10M11 6l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </Link>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="ui-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="eyebrow text-[10px]">CONVERSION</p>
              <h3 className="display mt-1 text-[18px] text-[#202321]">Onboarding funnel</h3>
              <p className="mt-1 text-xs text-[#7A827C]">How registered buyers move through each stage.</p>
            </div>
            <span className="ui-badge">{totalCases} application{totalCases === 1 ? "" : "s"}</span>
          </div>
          <div className="mt-5 space-y-3.5">
            {ops.funnel.map((step) => {
              const pct = Math.round((step.count / totalCases) * 100);
              return (
                <div key={step.label} className="grid grid-cols-[96px_minmax(0,1fr)_42px] items-center gap-3">
                  <span className="truncate text-[11.5px] font-medium text-[#4D554F]">{step.label}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-[#F0F2EE]">
                    <div
                      className="h-full rounded-full transition-[width] duration-700"
                      style={{ width: `${Math.max(2, pct)}%`, backgroundColor: step.color }}
                    />
                  </div>
                  <span className="text-right font-mono text-[11.5px] font-semibold text-[#202321]">{step.count}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="ui-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="eyebrow text-[10px]">GROWTH</p>
              <h3 className="display mt-1 text-[18px] text-[#202321]">Registrations · last 6 months</h3>
            </div>
            <span className="ui-badge ui-badge-gold">
              {ops.registrationTrend.reduce((sum, item) => sum + item.count, 0)} new buyers
            </span>
          </div>
          <div className="mt-6 flex h-[150px] items-end gap-2.5">
            {ops.registrationTrend.map((month) => (
              <div key={month.label} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <span className="font-mono text-[10.5px] font-semibold text-[#4D554F]">{month.count}</span>
                <div
                  className="w-full max-w-[42px] rounded-t-[8px] transition-[height] duration-700"
                  style={{
                    height: `${Math.max(5, (month.count / maxTrend) * 100)}%`,
                    background:
                      month.count === maxTrend && month.count > 0
                        ? "linear-gradient(180deg, #244A3B, #3F6B57)"
                        : "linear-gradient(180deg, #C7B48C, #E4D8BF)",
                  }}
                  title={`${month.label}: ${month.count} new buyer${month.count === 1 ? "" : "s"}`}
                />
                <span className="text-[10px] font-medium uppercase tracking-wider text-[#7A827C]">{month.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 border-t border-[#ECEFE9] pt-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#7A827C]">Status distribution</p>
            {ops.statusDistribution.length === 0 ? (
              <p className="mt-2 text-xs text-[#7A827C]">No applications yet.</p>
            ) : (
              <>
                <div className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-[#F0F2EE]">
                  {ops.statusDistribution.map((item) => (
                    <span
                      key={item.label}
                      title={`${item.label}: ${item.count}`}
                      style={{ width: `${Math.max(2, (item.count / totalStatus) * 100)}%`, backgroundColor: item.color }}
                    />
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
                  {ops.statusDistribution.map((item) => (
                    <span key={item.label} className="inline-flex items-center gap-1.5 text-[10.5px] text-[#5C645E]">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                      {item.label} <span className="font-mono font-semibold text-[#202321]">{item.count}</span>
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="ui-surface p-5 sm:p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="eyebrow text-[10px]">ACTION QUEUE</p>
              <h3 className="display mt-1 text-[18px] text-[#202321]">Needs staff attention</h3>
            </div>
          </div>
          <div className="mt-4 space-y-1.5">
            {ops.pendingActions.map((action) => (
              <Link
                key={action.label}
                href={action.href}
                className="flex items-center justify-between gap-3 rounded-[11px] border border-transparent px-3 py-2.5 transition-colors hover:border-[#E2E6DF] hover:bg-[#FAFAF8]"
              >
                <span className="flex items-center gap-2.5 text-[12.5px] font-medium text-[#343A35]">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: TONE_DOT[action.tone] }} />
                  {action.label}
                </span>
                <span
                  className={`inline-flex min-w-[28px] justify-center rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                    action.count > 0
                      ? action.tone === "gold"
                        ? "bg-[#F6EEDF] text-[#8A6324]"
                        : "bg-[#E7EFE9] text-[#244A3B]"
                      : "bg-[#F1F3EF] text-[#8A928B]"
                  }`}
                >
                  {action.count}
                </span>
              </Link>
            ))}
          </div>
        </div>

        <div className="ui-surface p-5 sm:p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="eyebrow text-[10px]">LATEST</p>
              <h3 className="display mt-1 text-[18px] text-[#202321]">Recent buyer registrations</h3>
            </div>
            <Link href="/admin/buyers" className="text-[11.5px] font-semibold text-[#244A3B] hover:underline">
              View all →
            </Link>
          </div>
          {ops.recentBuyers.length === 0 ? (
            <div className="ui-empty mt-4">No buyer registrations yet.</div>
          ) : (
            <ul className="mt-3 divide-y divide-[#EDF0EA]">
              {ops.recentBuyers.map((buyer) => (
                <li key={buyer.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#EEF2EC] text-[10px] font-bold text-[#244A3B]">
                      {buyer.name
                        .split(/\s+/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((part) => part[0])
                        .join("")
                        .toUpperCase() || "B"}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-semibold text-[#202321]">{buyer.name}</p>
                      <p className="truncate text-[10.5px] text-[#7A827C]">{buyer.email}</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[10.5px] font-medium text-[#4D554F]">{relativeTime(buyer.createdAt)}</p>
                    {buyer.buyerCode ? (
                      <p className="mt-0.5 font-mono text-[9.5px] tracking-wider text-[#8A6C36]">{buyer.buyerCode}</p>
                    ) : (
                      <p className="mt-0.5 text-[9.5px] text-[#9AA19B]">Unverified</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
