import Link from "next/link";
import { notFound } from "next/navigation";
import { BuyerProgramSettings } from "@/components/admin/BuyerProgramSettings";
import { getSessionActor } from "@/lib/authz";
import { assertPermission } from "@/lib/rbac";
import { getProgramReadiness, getProgramSettings } from "@/lib/buyer-program";
import {
  listAgreementTemplatesForAdmin,
  listLegalDocumentsForAdmin,
} from "@/lib/services/buyer-portal";

export const dynamic = "force-dynamic";
export const metadata = { title: "Buyer program settings" };

export default async function AdminBuyerProgramSettingsPage() {
  const actor = await getSessionActor();
  if (!actor) notFound();
  assertPermission(actor, "manageBuyerReservations");

  const settings = await getProgramSettings();
  const readiness = getProgramReadiness(settings);
  const documents = await listLegalDocumentsForAdmin(actor);
  const templates = await listAgreementTemplatesForAdmin(actor);
  const serialized = JSON.parse(JSON.stringify({ settings, readiness, documents, templates })) as {
    settings: import("@/components/admin/BuyerProgramSettings").ProgramSettingsForm;
    readiness: import("@/components/admin/BuyerProgramSettings").ProgramReadinessView;
    documents: import("@/components/admin/BuyerProgramSettings").AdminLegalDocument[];
    templates: import("@/components/admin/BuyerProgramSettings").AdminAgreementTemplate[];
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">BUYER PROGRAM CONFIGURATION</p>
          <h1 className="display mt-2 text-3xl text-white">Buyer program settings &amp; legal documents</h1>
          <p className="mt-2 max-w-4xl text-sm leading-6 text-[#9FB3C8]">
            Step 1 of 3: publish the active legal documents the buyer must review, configure company and bank details,
            and publish versioned reservation agreement templates. Publishing does not confirm that a buyer has read or
            signed anything; each buyer completes those actions in their own portal.
          </p>
        </div>
        <Link href="/admin/buyers" className="btn btn-ghost btn-sm">
          Back to buyers &amp; applications
        </Link>
      </header>
      <BuyerProgramSettings
        initialSettings={serialized.settings}
        initialReadiness={serialized.readiness}
        initialDocuments={serialized.documents}
        initialTemplates={serialized.templates}
      />
    </div>
  );
}
