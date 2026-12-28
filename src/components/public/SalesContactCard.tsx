import Link from "next/link";

export interface SalesContactSettings {
  address: string;
  mapsUrl: string | null;
  phone: string;
  email: string;
  whatsapp: string;
}

export function SalesContactCard({
  settings,
  frontendOnly,
  className = "card p-6 sm:p-7",
}: {
  settings: SalesContactSettings;
  frontendOnly: boolean;
  className?: string;
}) {
  return (
    <aside className={className}>
      <div className="eyebrow">Sales team</div>
      <h2 className="display mt-2 text-2xl text-white">Talk to a person</h2>
      <p className="mt-2 text-sm leading-relaxed text-[#8CA3BA]">
        {frontendOnly
          ? "Contact information will be added when the backend is connected."
          : "Prefer a direct conversation? Reach the sales team through any of these."}
      </p>

      <div className="mt-5 space-y-4 text-sm">
        <div>
          <div className="label">Visit</div>
          <div className="text-[#E8EEF5]">{settings.address}</div>
          {settings.mapsUrl && (
            <a
              href={settings.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block text-xs font-medium text-[#9FD0F2] hover:underline"
            >
              Open in Google Maps ↗
            </a>
          )}
        </div>
        {settings.phone && (
          <div>
            <div className="label">Call</div>
            <a
              href={`tel:${settings.phone.replace(/\s/g, "")}`}
              className="text-[#E8EEF5] hover:text-white hover:underline"
            >
              {settings.phone}
            </a>
          </div>
        )}
        {settings.email && (
          <div>
            <div className="label">Email</div>
            <a
              href={`mailto:${settings.email}`}
              className="text-[#E8EEF5] hover:text-white hover:underline"
            >
              {settings.email}
            </a>
          </div>
        )}
        {settings.whatsapp && (
          <div>
            <div className="label">WhatsApp</div>
            <a
              href={`https://wa.me/${settings.whatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-gold btn-sm"
            >
              Message the sales team
            </a>
          </div>
        )}
      </div>

      <div className="mt-6 border-t border-white/10 pt-4 text-xs leading-relaxed text-[#8CA3BA]">
        Looking for the payment plan first?{" "}
        <Link href="/buying" className="font-medium text-[#9FD0F2] hover:underline">
          See how buying works
        </Link>
        .
      </div>
    </aside>
  );
}
