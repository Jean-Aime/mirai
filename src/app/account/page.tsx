import Link from "next/link";
import { requireBuyerPageActor } from "@/lib/buyer-page-auth";
import { prisma } from "@/lib/prisma";
import { getBuyerPortalOverview } from "@/lib/services/buyer-portal";
import { buyerProgramSummary, formatUsd, getProgramSettings } from "@/lib/buyer-program";
import {
  COMMITMENT_STAGES,
  buyerTrackerStepIndex,
  caseStatusDescription,
  caseStatusLabel,
  isLegacyCaseStatus,
} from "@/lib/buyer-workflow";
import { BuyerCopyButton } from "@/components/buyer/BuyerCopyButton";
import { BuyerResidenceChanger } from "@/components/buyer/BuyerResidenceChanger";

export const dynamic = "force-dynamic";
export const metadata = { title: "My commitment" };

function formatDate(value: Date | null | undefined) {
  if (!value) return "-";
  return value.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

function shortDate(value: Date | null | undefined) {
  if (!value) return "Not yet";
  return value.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function statusBadgeClass(status: string) {
  if (status === "COMPLETE") return "border-[#BBD9C9] bg-[#EDF6F1] text-[#26654A]";
  if (status === "REJECTED" || status === "CLOSED") return "border-[#E5BEBE] bg-[#FBEFEF] text-[#A13F3F]";
  if (status === "APPROVED" || status === "PAYMENT_SENT") return "border-[#DCCBA8] bg-[#FAF5E9] text-[#7F6330]";
  if (status === "CHANGES_REQUESTED") return "border-[#E8D3B0] bg-[#FCF5E8] text-[#96651F]";
  return "border-[#DCE3DA] bg-[#F3F6F2] text-[#3F5B4C]";
}

export default async function BuyerDashboardPage() {
  const actor = await requireBuyerPageActor();
  const [overview, settings, residences] = await Promise.all([
    getBuyerPortalOverview(actor.id),
    getProgramSettings(),
    prisma.residence.findMany({
      where: { status: "AVAILABLE", priceUsd: { not: null } },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true, bedrooms: true, floorLabel: true, viewLabel: true, priceUsd: true },
    }),
  ]);
  const { buyer, currentCase } = overview;
  const program = buyerProgramSummary(settings);
  const firstName = buyer.firstName || buyer.name.split(/\s+/)[0] || "Client";

  if (!currentCase) {
    return (
      <div className="space-y-5">
        <header className="rounded-[24px] border border-[#E2E6DF] bg-white p-7 shadow-[0_20px_50px_-38px_rgba(32,45,38,0.3)] sm:p-9">
          <p className="eyebrow text-[10.5px]">PRIVATE CLIENT PORTAL</p>
          <h1 className="display mt-2 text-[34px] text-[#202321] sm:text-[40px]">Welcome, {firstName}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6E746F]">
            No application is linked to this account yet. Contact the MIRAI team for help, or browse the available
            residences to begin.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/residences" className="btn btn-primary">Browse residences</Link>
            <Link href="/account/help" className="btn btn-ghost">Help &amp; privacy</Link>
          </div>
        </header>
      </div>
    );
  }

  const status = currentCase.status;
  const label = caseStatusLabel(status);
  const legacy = isLegacyCaseStatus(status);
  const stepIndex = buyerTrackerStepIndex(status);
  const allDone = status === "COMPLETE";
  const locked = ["APPROVED", "PAYMENT_SENT", "COMPLETE"].includes(status);
  const canChange =
    !legacy &&
    ["PLEDGE_CREATED", "LEGAL_READ", "KYC_COMPLETED", "AWAITING_REVIEW", "CHANGES_REQUESTED"].includes(status);
  const signedNotice = status === "AWAITING_REVIEW" || status === "CHANGES_REQUESTED";
  const latestNote = currentCase.notes.length ? currentCase.notes[currentCase.notes.length - 1] : null;
  const residenceOptions = residences
    .filter((residence) => residence.priceUsd !== null)
    .map((residence) => ({
      id: residence.id,
      label: `${residence.bedrooms} bed · ${residence.floorLabel} · ${residence.viewLabel}`,
      priceUsd: residence.priceUsd as number,
    }));

  const currentStageNumber = allDone ? 9 : Math.max(1, stepIndex + 1);

  let action = (
    <p className="text-sm leading-6 text-[#C6D3E0]">{caseStatusDescription(status)}</p>
  );
  if (legacy) {
    action = (
      <p className="text-sm leading-6 text-[#E7D3A8]">
        This application uses MIRAI&apos;s earlier process. Contact the MIRAI team through the contact page so staff can
        help you continue or start a new commitment. Your history is still visible under Application history.
      </p>
    );
  } else {
    switch (status) {
      case "REGISTERED":
        action = (
          <p className="text-sm leading-6 text-[#C6D3E0]">
            Open the verification link we emailed you to activate your commitment. It expires in 24 hours. If it
            expired, request a new link on the verify-email page.
          </p>
        );
        break;
      case "PLEDGE_CREATED":
        action = (
          <div className="space-y-3">
            <p className="text-sm leading-6 text-[#C6D3E0]">
              Read the legal documents before signing your reservation agreement.
            </p>
            <Link href="/account/legal" className="btn btn-gold">
              Read legal documents
            </Link>
          </div>
        );
        break;
      case "LEGAL_READ":
        action = (
          <div className="space-y-3">
            <p className="text-sm leading-6 text-[#C6D3E0]">
              Upload a KYC identity document, or skip KYC and sign your reservation agreement.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href="/account/kyc" className="btn btn-gold">Upload KYC</Link>
              <Link href="/account/kyc" className="btn btn-ghost">Skip KYC &amp; sign agreement</Link>
            </div>
          </div>
        );
        break;
      case "KYC_COMPLETED":
        action = (
          <div className="space-y-3">
            <p className="text-sm leading-6 text-[#C6D3E0]">Review and sign your reservation agreement on screen.</p>
            <Link href="/account/agreement" className="btn btn-gold">Review &amp; sign agreement</Link>
          </div>
        );
        break;
      case "AWAITING_REVIEW":
        action = (
          <div className="space-y-3">
            <p className="text-sm leading-6 text-[#C6D3E0]">
              Your signed agreement is with MIRAI staff for review. No action is needed unless staff ask for changes;
              you will receive an email when the review is complete.
            </p>
            <Link href="/account/agreement" className="btn btn-ghost">View signed agreement</Link>
          </div>
        );
        break;
      case "CHANGES_REQUESTED":
        action = (
          <div className="space-y-3">
            <p className="text-sm leading-6 text-[#C6D3E0]">
              Read the message from MIRAI staff below. Update your KYC document or sign your reservation agreement
              again, then resubmit for review.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href="/account/agreement" className="btn btn-gold">Review and sign agreement</Link>
              <Link href="/account/kyc" className="btn btn-ghost">KYC documents</Link>
            </div>
          </div>
        );
        break;
      case "APPROVED":
        action = (
          <div className="space-y-3">
            <p className="text-sm leading-6 text-[#C6D3E0]">
              Your commitment is approved and locked, and your residence is reserved. Request a verification code,
              generate your commitment letter for your bank, then send the wire and upload payment proof.
            </p>
            <Link href="/account/documents" className="btn btn-gold">Generate commitment letter</Link>
          </div>
        );
        break;
      case "PAYMENT_SENT":
        action = (
          <div className="space-y-3">
            <p className="text-sm leading-6 text-[#C6D3E0]">
              Your payment proof was received. MIRAI staff will re-check the receipt and complete your commitment. You
              will receive an email when it is confirmed.
            </p>
            <Link href="/account/documents" className="btn btn-ghost">View payment status</Link>
          </div>
        );
        break;
      case "COMPLETE":
        action = (
          <div className="space-y-3">
            <p className="text-sm leading-6 text-[#B6E3C9]">
              Payment confirmed. Your final password-protected agreements are ready to download. The PDF password is
              your Buyer ID.
            </p>
            <Link href="/account/documents" className="btn btn-gold">Download final documents</Link>
            <p className="text-xs leading-5 text-[#E7D3A8]">
              {program.draft
                ? "Note: company details and agreement text are still marked DRAFT pending legal review and verification. Contact MIRAI staff before relying on the documents for any legal purpose."
                : "Keep your final documents and your Buyer ID private and save your own copies offline."}
            </p>
          </div>
        );
        break;
      case "REJECTED":
      case "CLOSED":
        action = (
          <div className="space-y-3">
            <p className="text-sm leading-6 text-[#FFB4B4]">
              This application is {label.toLowerCase()}. Read the recorded reason below or contact the MIRAI team for
              help.
            </p>
            <Link href="/account/help" className="btn btn-ghost">Help &amp; privacy</Link>
          </div>
        );
        break;
      default:
        break;
    }
  }

  const quickLinks = [
    {
      href: "/account/legal",
      title: "Legal documents",
      detail: currentCase.legalAcceptedAt ? `Confirmed ${shortDate(currentCase.legalAcceptedAt)}` : "Read and confirm",
      state: currentCase.legalAcceptedAt ? "done" : status === "PLEDGE_CREATED" ? "action" : "idle",
      icon: "M6 3.5h6l4 4v9A1.5 1.5 0 0 1 14.5 18h-7A1.5 1.5 0 0 1 6 16.5v-13ZM12 3.5v4h4M8.5 12l1.8 1.8 3.2-3.4",
    },
    {
      href: "/account/kyc",
      title: "KYC verification",
      detail: currentCase.kycCompletedAt ? "Step complete" : "Identity document or skip",
      state: currentCase.kycCompletedAt ? "done" : status === "LEGAL_READ" ? "action" : "idle",
      icon: "M3.5 5.5h13A1.5 1.5 0 0 1 18 7v6a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 2 13V7a1.5 1.5 0 0 1 1.5-1.5ZM7 10a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 7 10Z",
    },
    {
      href: "/account/agreement",
      title: "Reservation agreement",
      detail: currentCase.agreementSignedAt ? `Signed ${shortDate(currentCase.agreementSignedAt)}` : "Review and sign",
      state: currentCase.agreementSignedAt
        ? "done"
        : status === "KYC_COMPLETED" || status === "CHANGES_REQUESTED"
          ? "action"
          : "idle",
      icon: "M4.5 3.5h8l3 3v10a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1ZM12.5 3.5v3h3M6.5 10h6M6.5 13h4",
    },
    {
      href: "/account/documents",
      title: "Payment & documents",
      detail:
        status === "COMPLETE"
          ? "Final documents ready"
          : ["APPROVED", "PAYMENT_SENT"].includes(status)
            ? "Commitment letter & payment proof"
            : "Opens after approval",
      state: status === "COMPLETE" ? "done" : ["APPROVED", "PAYMENT_SENT"].includes(status) ? "action" : "idle",
      icon: "M6 3.5h6l4 4v9A1.5 1.5 0 0 1 14.5 18h-7A1.5 1.5 0 0 1 6 16.5v-13ZM12 3.5v4h4M8.5 11h5m-5 3h5",
    },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-[#E2E6DF] pb-6">
        <div className="min-w-0">
          <p className="eyebrow text-[10.5px]">PRIVATE CLIENT PORTAL</p>
          <h1 className="display mt-2 text-[34px] leading-[1.08] text-[#202321] sm:text-[42px]">
            Welcome back, {firstName}
          </h1>
          <p className="mt-2 max-w-2xl text-[13.5px] leading-6 text-[#6E746F]">
            Track your MIRAI residence commitment from registration to final documents. You receive an email at each
            step.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[11.5px] font-bold ${statusBadgeClass(status)}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
            {label}
          </span>
          <Link href="/residences" className="btn btn-ghost btn-sm">Browse residences</Link>
        </div>
      </header>

      {program.draft && !legacy && (
        <p className="rounded-[14px] border border-[#E0D2B5] bg-[#FBF7EE] px-4 py-3 text-xs leading-5 text-[#7F6330]">
          Company details and the agreement text are still marked DRAFT until MIRAI staff complete legal review. This
          portal records your commitment process; it is not legal advice or confirmation of legal compliance.
        </p>
      )}

      {status === "COMPLETE" && (
        <div className="flex flex-wrap items-center gap-3 rounded-[18px] border border-[#BBD9C9] bg-[#EDF6F1] p-4">
          <span className="rounded-full bg-[#244A3B] px-3 py-1 text-[10.5px] font-bold tracking-[0.18em] text-[#F8F7F3]">
            COMPLETED
          </span>
          <p className="text-sm font-semibold text-[#1F4A39]">Your application is complete</p>
          <p className="text-xs text-[#3E6B58]">
            Completed {formatDate(currentCase.completedAt ?? currentCase.updatedAt)}
          </p>
        </div>
      )}

      {(status === "REJECTED" || status === "CLOSED") && (
        <div className="rounded-[18px] border border-[#E5BEBE] bg-[#FBEFEF] p-4 text-sm leading-6 text-[#A13F3F]">
          <p className="font-semibold">{label}</p>
          <p className="mt-1">{currentCase.decisionReason ?? "Contact the MIRAI team for details."}</p>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <section className="surface-dark relative overflow-hidden rounded-[22px] p-6 shadow-[0_28px_60px_-34px_rgba(20,45,35,0.7)] sm:p-7" style={{ background: "linear-gradient(130deg, #1B362B 0%, #244A3B 58%, #2A5744 100%)" }}>
            <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#B99A62]/25 blur-3xl" aria-hidden="true" />
            <div className="relative flex flex-wrap items-start justify-between gap-5">
              <div className="min-w-0 max-w-2xl flex-1">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.2em]" style={{ color: "#E3C98F" }}>YOUR NEXT STEP</p>
                <h2 className="display mt-2 text-[27px] leading-tight sm:text-[31px]" style={{ color: "#F8F7F3" }}>{label}</h2>
                <div className="mt-3">{action}</div>
                {currentCase.nextStep && (
                  <p className="mt-4 rounded-xl border border-[#FFFFFF]/15 bg-[#FFFFFF]/[0.07] p-3.5 text-[13px] leading-6" style={{ color: "#F1E7D2" }}>
                    <span className="mb-1 block text-[9.5px] font-bold uppercase tracking-[0.16em]" style={{ color: "#E3C98F" }}>Note from MIRAI</span>
                    {currentCase.nextStep}
                  </p>
                )}
              </div>
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[#FFFFFF]/15 bg-[#FFFFFF]/[0.06] px-5 py-4 text-center">
                <span className="text-[9.5px] font-bold uppercase tracking-[0.18em]" style={{ color: "rgba(248,247,243,0.62)" }}>Stage</span>
                <span className="mt-1 font-serif text-[38px] leading-none" style={{ color: "#E3C98F" }}>{currentStageNumber}</span>
                <span className="mt-1 text-[10.5px]" style={{ color: "rgba(248,247,243,0.62)" }}>of 9</span>
              </div>
            </div>
          </section>

          {currentCase.decisionReason && !["REJECTED", "CLOSED"].includes(status) && (
            <section className="rounded-[18px] border border-[#E0D2B5] bg-[#FBF7EE] p-4 text-sm leading-6 text-[#6F5628]">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8E7038]">Message from MIRAI staff</p>
              <p className="mt-1.5 whitespace-pre-wrap">{currentCase.decisionReason}</p>
            </section>
          )}

          <section className="ui-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#ECEFE9] pb-5">
              <div>
                <p className="eyebrow text-[10px]">YOUR RESERVATION</p>
                <p className="display mt-2 text-[36px] leading-none text-[#202321] sm:text-[40px]">
                  {currentCase.priceUsd !== null ? formatUsd(currentCase.priceUsd).replace("USD ", "$") : "To be confirmed"}
                  <span className="ml-2 font-sans text-xs font-semibold uppercase tracking-[0.14em] text-[#7A827C]">USD</span>
                </p>
                {status === "COMPLETE" && currentCase.confirmedAmountUsd > 0 && (
                  <p className="mt-2 text-xs font-medium text-[#26654A]">
                    Confirmed paid: {formatUsd(currentCase.confirmedAmountUsd)}
                  </p>
                )}
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-bold ${statusBadgeClass(status)}`}>
                  {label}
                </span>
                {locked && (
                  <p className="text-[10.5px] font-medium text-[#8E7038]">
                    {status === "COMPLETE" ? "Application complete" : "Commitment approved"}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A827C]">Residence</p>
                <p className="mt-1.5 text-[15px] font-semibold text-[#202321]">
                  {currentCase.residence
                    ? `${currentCase.residence.id} · ${currentCase.residence.bedrooms} bed · ${currentCase.residence.bathrooms} bath · ${currentCase.residence.areaSqm} sqm`
                    : "No residence selected yet"}
                </p>
                {currentCase.residence && (
                  <p className="mt-1 text-xs text-[#6E746F]">
                    {currentCase.residence.floorLabel} · {currentCase.residence.viewLabel}
                  </p>
                )}
                <p className="mt-2 text-[11px] leading-5 text-[#7A827C]">
                  The committed amount follows the residence price snapshot. You can change the residence only before approval.
                </p>
              </div>
              <BuyerResidenceChanger
                currentResidenceId={currentCase.residence?.id ?? null}
                residences={residenceOptions}
                canChange={canChange}
                locked={locked}
                signedNotice={signedNotice}
              />
            </div>

            <dl className="mt-5 grid gap-3 border-t border-[#ECEFE9] pt-5 sm:grid-cols-2">
              <div className="ui-surface-muted p-3.5">
                <dt className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-[#7A827C]">Commitment ID</dt>
                <dd className="mt-1.5 flex items-center gap-2">
                  <span className="break-all font-mono text-[11.5px] text-[#4D554F]">{currentCase.id}</span>
                  <BuyerCopyButton value={currentCase.id} />
                </dd>
              </div>
              <div className="ui-surface-muted p-3.5">
                <dt className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-[#7A827C]">Date initiated</dt>
                <dd className="mt-1.5 text-[13px] font-medium text-[#202321]">{formatDate(currentCase.createdAt)}</dd>
              </div>
              <div className="ui-surface-muted p-3.5">
                <dt className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-[#7A827C]">Currency</dt>
                <dd className="mt-1.5 text-[13px] font-medium text-[#202321]">{currentCase.currency || "USD"}</dd>
              </div>
              <div className="ui-surface-muted p-3.5">
                <dt className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-[#7A827C]">Legal &amp; agreement</dt>
                <dd className="mt-1.5 text-[12.5px] font-medium leading-5 text-[#202321]">
                  {currentCase.legalAcceptedAt ? `Legal read ${shortDate(currentCase.legalAcceptedAt)}` : "Legal documents not confirmed"}
                  {" · "}
                  {currentCase.agreementSignedAt ? `Agreement signed ${shortDate(currentCase.agreementSignedAt)}` : "Agreement not signed"}
                </dd>
              </div>
            </dl>
          </section>

          <section className="ui-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="eyebrow text-[10px]">YOUR JOURNEY</p>
                <h2 className="display mt-1.5 text-[22px] text-[#202321]">Commitment progress</h2>
              </div>
              <span className="ui-badge">{allDone ? "All stages complete" : `Stage ${currentStageNumber} of 9`}</span>
            </div>
            <ol className="mt-5 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {COMMITMENT_STAGES.map((stage, index) => {
                const done = allDone || (stepIndex >= 0 && index < stepIndex);
                const active = !allDone && stepIndex >= 0 && index === stepIndex;
                return (
                  <li
                    key={stage.key}
                    aria-current={active ? "step" : undefined}
                    className={`flex items-start gap-3 rounded-[13px] border p-3.5 transition-colors ${
                      done
                        ? "border-[#C8DDD1] bg-[#F0F6F2]"
                        : active
                          ? "border-[#D9C49A] bg-[#FBF6EC] shadow-[0_8px_22px_-18px_rgba(150,112,48,0.5)]"
                          : "border-[#E8ECE5] bg-[#FAFBF8]"
                    }`}
                  >
                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                        done
                          ? "bg-[#244A3B] text-[#F8F7F3]"
                          : active
                            ? "bg-[#B99A62] text-[#202321]"
                            : "bg-[#ECEFE9] text-[#7A827C]"
                      }`}
                    >
                      {done ? (
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" className="h-3 w-3" aria-hidden="true">
                          <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      ) : (
                        index + 1
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-[12.5px] font-semibold ${done || active ? "text-[#202321]" : "text-[#6E746F]"}`}>
                        {stage.label}
                        {active && (
                          <span className="ml-2 text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#8E7038]">Current</span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-[10.5px] leading-4 text-[#7A827C]">{stage.detail}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className="mt-4 text-[11px] leading-5 text-[#7A827C]">
              The tracker shows process status only. Approval does not transfer ownership, and nothing here promises
              returns, dividends, rental income or a buy-back.
            </p>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="ui-surface p-5 sm:p-6">
            <p className="eyebrow text-[10px]">CLIENT IDENTITY</p>
            <h2 className="display mt-1.5 text-[20px] text-[#202321]">Your Buyer ID</h2>
            <div className="mt-4 rounded-[14px] border border-[#E3D5BA] bg-[#FAF6EC] p-4">
              <p className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-[#8E7038]">PDF password</p>
              {buyer.buyerCode ? (
                <div className="mt-2 flex items-center gap-2">
                  <code className="rounded-lg border border-[#E0D2B5] bg-white px-3 py-1.5 font-mono text-[15px] font-semibold tracking-[0.22em] text-[#202321]">
                    {buyer.buyerCode}
                  </code>
                  <BuyerCopyButton value={buyer.buyerCode} />
                </div>
              ) : (
                <p className="mt-2 text-xs leading-5 text-[#7F6330]">
                  Issued by email after you verify your email address.
                </p>
              )}
              <p className="mt-2 text-[11px] leading-5 text-[#7A827C]">
                Keep it private. It unlocks your final password-protected PDF documents.
              </p>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#6E746F]">
              <span className="ui-badge">{buyer.email}</span>
              {buyer.twoFactorEnabled && <span className="ui-badge ui-badge-success">2FA enabled</span>}
            </div>
          </section>

          <section className="ui-surface p-3">
            <p className="px-2 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#8E7038]">QUICK ACCESS</p>
            <div className="space-y-0.5">
              {quickLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="group flex items-center gap-3 rounded-[11px] px-2.5 py-2.5 transition-colors hover:bg-[#F6F8F4]"
                >
                  <span
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border ${
                      link.state === "done"
                        ? "border-[#C8DDD1] bg-[#F0F6F2] text-[#244A3B]"
                        : link.state === "action"
                          ? "border-[#E0D2B5] bg-[#FBF6EC] text-[#8E7038]"
                          : "border-[#E4E8E1] bg-[#FAFBF8] text-[#7A827C]"
                    }`}
                  >
                    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-4 w-4" aria-hidden="true">
                      <path d={link.icon} strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-semibold text-[#202321]">{link.title}</span>
                    <span className="block truncate text-[10.5px] text-[#7A827C]">{link.detail}</span>
                  </span>
                  {link.state === "action" && (
                    <span className="shrink-0 rounded-full bg-[#F5E9D3] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#8A6324]">
                      Action
                    </span>
                  )}
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-3.5 w-3.5 shrink-0 text-[#B0B8B1] transition-transform group-hover:translate-x-0.5 group-hover:text-[#244A3B]" aria-hidden="true">
                    <path d="M6 10h8M10 6l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Link>
              ))}
            </div>
          </section>

          {latestNote && (
            <section className="ui-surface p-5">
              <p className="eyebrow text-[10px]">FROM YOUR ADVISOR</p>
              <p className="mt-2 text-sm leading-6 text-[#343A35] whitespace-pre-wrap">{latestNote.body}</p>
              <p className="mt-2 text-[10.5px] text-[#7A827C]">Latest staff note · {formatDate(latestNote.createdAt)}</p>
            </section>
          )}

          <section className="rounded-[18px] border border-[#E2E6DF] bg-[#F5F6F2] p-5">
            <p className="text-[12.5px] font-semibold text-[#202321]">Need help with your application?</p>
            <p className="mt-1 text-[11.5px] leading-5 text-[#6E746F]">
              Our client team can guide you through each step of your reservation.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/account/help" className="btn btn-ghost btn-sm">Help &amp; privacy</Link>
              <Link href="/account/reservations" className="btn btn-ghost btn-sm">Application history</Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
