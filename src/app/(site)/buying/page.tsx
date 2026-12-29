import type { Metadata } from "next";
import { getMilestones, getPublishedFaqs, getResidences, getSettings } from "@/lib/data";
import { formatUsd } from "@/lib/format";
import { availableUnitOptions } from "@/lib/units";
import { EnquiryForm } from "@/components/public/EnquiryForm";
import { renderMarkdown } from "@/lib/markdown";
import type { BuyingStep } from "@/lib/types";
import { isFrontendOnly } from "@/lib/demo-mode";

export const metadata: Metadata = { title: "Buying & Payment Plan" };
export const dynamic = "force-dynamic";

export default async function BuyingPage() {
  const [settingsRaw, milestones, faqs, units] = await Promise.all([
    getSettings(),
    getMilestones(),
    getPublishedFaqs(),
    getResidences(),
  ]);
  const settings = settingsRaw!;
  const frontendOnly = isFrontendOnly();

  const steps = (settings.buyingSteps as unknown as BuyingStep[]) ?? [];

  const twoBrPrices = units
    .filter((u) => u.type === "TWO_BR" && u.status === "AVAILABLE" && u.priceUsd !== null)
    .map((u) => u.priceUsd!);
  const threeBrPrices = units
    .filter((u) => u.type === "THREE_BR" && u.status === "AVAILABLE" && u.priceUsd !== null)
    .map((u) => u.priceUsd!);
  const twoBrPrice = twoBrPrices.length ? Math.min(...twoBrPrices) : 290000;
  const threeBrPrice = threeBrPrices.length ? Math.min(...threeBrPrices) : 320000;

  return (
    <main>
      <section className="border-b border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
          <div className="eyebrow">Buying at MIRAI Golf View Apartment</div>
          <h1 className="display mt-3 max-w-3xl text-4xl leading-tight text-white sm:text-6xl">
            A clear path from enquiry to keys.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#B9C8D8]">
            {frontendOnly
              ? "This draft outlines the planned purchase process. Details will be confirmed before launch. Handover is currently planned for "
              : "One payment plan, five simple steps and a team that answers. Handover is planned for "}
            <span className="font-semibold text-white">{settings.handoverLabel}</span>.
          </p>
        </div>
      </section>

      {/* 5 steps */}
      <section className="border-y border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
          <div className="eyebrow">From enquiry to keys</div>
          <h2 className="display mt-3 text-3xl text-white sm:text-4xl">Five steps</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-5">
            {steps.map((step, index) => (
              <div key={index} className="card p-5">
                <div className="font-mono text-xs text-[#C9A45C]">
                  {String(index + 1).padStart(2, "0")}
                </div>
                <h3 className="display mt-3 text-xl text-white">{step.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#8CA3BA]">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Expandable blocks */}
      <section className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
        <div className="grid gap-5 lg:grid-cols-2">
          <details className="card group p-6 open:pb-6" open>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
              <span className="display text-2xl text-white">Reserving a residence</span>
              <span className="text-lg text-[#C9A45C] transition-transform group-open:rotate-45">＋</span>
            </summary>
            <div
              className="prose-almasi mt-4"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(settings.reservingCopy) }}
            />
          </details>
          <details className="card group p-6 open:pb-6">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
              <span className="display text-2xl text-white">Buying from abroad</span>
              <span className="text-lg text-[#C9A45C] transition-transform group-open:rotate-45">＋</span>
            </summary>
            <div
              className="prose-almasi mt-4"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(settings.buyingAbroadCopy) }}
            />
          </details>
        </div>
      </section>

      {(settings.developerName || settings.contractorName) && (
        <section className="border-y border-white/[0.07] bg-[#0B1928]">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-8 sm:py-12 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <div className="eyebrow">Building MIRAI</div>
              <h2 className="display mt-3 text-3xl text-white sm:text-4xl">The developer</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {settings.developerName && (
                <div className="card p-5">
                  <div className="label">Developer</div>
                  <div className="display mt-2 text-xl text-white">{settings.developerName}</div>
                </div>
              )}
              {settings.contractorName && (
                <div className="card p-5">
                  <div className="label">Contractor</div>
                  <div className="display mt-2 text-xl text-white">{settings.contractorName}</div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Payment plan */}
      <section className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
        <div className="mb-8">
          <div className="eyebrow">Payment plan</div>
          <h2 className="display mt-3 text-3xl text-white sm:text-4xl">30 · 30 · 30 · 10</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#8CA3BA]">
            The total price is split across four construction milestones. Each payment is confirmed in
            writing before it is due.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {milestones.map((m) => (
            <div key={m.id} className="card p-5">
              <div className="display text-5xl text-[#E7D3A8]">{m.percentage}%</div>
              <div className="mt-3 text-sm font-semibold text-white">{m.title}</div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#8CA3BA]">{m.subtitle}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {(
            [
              ["2 Bedrooms", twoBrPrice],
              ["3 Bedrooms", threeBrPrice],
            ] as [string, number][]
          ).map(([label, base]) => (
            <div key={label} className="card-flat p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-white">{label}</div>
                <span className="chip">From {formatUsd(base)}</span>
              </div>
              <div className="mt-3 space-y-2">
                {milestones.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-[#B9C8D8]">
                      {m.percentage}% · {m.title}
                    </span>
                    <span className="font-semibold text-white">
                      {formatUsd(Math.round((base * m.percentage) / 100))}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-3 border-t border-white/10 pt-2 text-[11px] text-[#8CA3BA]">
                Illustrative example using the current starting price.
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="border-t border-white/[0.07] bg-[#0B1928]">
        <div className="mx-auto max-w-4xl px-5 py-8 sm:py-12">
          <div className="eyebrow">Questions</div>
          <h2 className="display mt-3 text-3xl text-white sm:text-4xl">Seven questions, answered</h2>
          <div className="mt-8 space-y-3">
            {faqs.map((faq, index) => (
              <details key={faq.id} className="card group p-5" open={index === 0}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
                  <span className="text-sm font-medium text-white sm:text-base">{faq.question}</span>
                  <span className="shrink-0 text-lg text-[#C9A45C] transition-transform group-open:rotate-45">＋</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-[#B9C8D8]">{faq.answer}</p>
              </details>
            ))}
            {faqs.length === 0 && (
              <p className="text-sm text-[#8CA3BA]">Questions will be published here soon.</p>
            )}
          </div>
        </div>
      </section>

      {/* Enquiry */}
      <section className="relative mx-auto max-w-6xl px-5 py-8 sm:py-12">
        <div className="mb-8 text-center">
          <div className="eyebrow">Talk to sales</div>
          <h2 className="display mt-3 text-3xl text-white sm:text-4xl">Ask us anything about buying</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#8CA3BA]">
            {frontendOnly
              ? "The enquiry form is shown for layout review and is not connected in this preview."
              : "Payment timing, reservation paperwork, buying from abroad — send your question and we reply within one working day."}
          </p>
        </div>
        <div className="mx-auto max-w-3xl">
          <EnquiryForm
            sourcePath="/buying"
            units={availableUnitOptions(units)}
            defaultIntent="DETAILS"
            whatsapp={settings.whatsapp}
            frontendOnly={frontendOnly}
          />
        </div>
      </section>
    </main>
  );
}
