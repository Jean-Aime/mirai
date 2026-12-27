import Link from "next/link";

interface FooterSettings {
  address: string;
  phone: string;
  email: string;
  whatsapp: string;
  facebookUrl: string;
  instagramUrl: string;
  developerName: string;
  contractorName: string;
}

export function SiteFooter({
  settings,
  frontendOnly,
}: {
  settings: FooterSettings;
  frontendOnly: boolean;
}) {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-white/10 bg-[#071019]">
      <div className="mx-auto max-w-6xl px-5 py-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <div className="display text-[20px] tracking-[0.3em] text-[#C9A45C]">MIRAI</div>
            <div className="mt-1.5 text-[9px] uppercase tracking-[0.18em] text-[#8CA3BA]">
              Golf View Apartment · Kigali
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#9FB3C8]">
              Twenty-eight one, two and three-bedroom residences and penthouses in the heart of
              Kimihurura. Elevated living, above Kigali.
            </p>
            <div className="mt-5 flex gap-2">
              {settings.facebookUrl && (
                <a
                  href={settings.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="chip transition-colors hover:text-white"
                >
                  Facebook
                </a>
              )}
              {settings.instagramUrl && (
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="chip transition-colors hover:text-white"
                >
                  Instagram
                </a>
              )}
            </div>
          </div>

          <div>
            <div className="eyebrow mb-4">Explore</div>
            <ul className="space-y-2.5 text-sm text-[#9FB3C8]">
              <li><Link href="/residences" className="transition-colors hover:text-white">The residences</Link></li>
              <li><Link href="/buying" className="transition-colors hover:text-white">Payment plan</Link></li>
              <li><Link href="/amenities" className="transition-colors hover:text-white">Amenities</Link></li>
              <li><Link href="/location" className="transition-colors hover:text-white">Location</Link></li>
              <li><Link href="/gallery" className="transition-colors hover:text-white">Gallery</Link></li>
              <li><Link href="/3d-design" className="transition-colors hover:text-white">3D design &amp; film</Link></li>
            </ul>
          </div>

          <div>
            <div className="eyebrow mb-4">Contact</div>
            <ul className="space-y-2.5 text-sm text-[#9FB3C8]">
              <li>{settings.address}</li>
              {settings.phone && (
                <li>
                  <a href={`tel:${settings.phone.replace(/\s/g, "")}`} className="transition-colors hover:text-white">
                    {settings.phone}
                  </a>
                </li>
              )}
              {settings.email && (
                <li>
                  <a href={`mailto:${settings.email}`} className="transition-colors hover:text-white">
                    {settings.email}
                  </a>
                </li>
              )}
              {settings.whatsapp && (
                <li>
                  <a
                    href={`https://wa.me/${settings.whatsapp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-white"
                  >
                    WhatsApp us
                  </a>
                </li>
              )}
              {frontendOnly && (
                <li className="text-xs text-[#8CA3BA]">Contact details will be added before launch.</li>
              )}
            </ul>
          </div>

          <div>
            <div className="eyebrow mb-4">More</div>
            <ul className="space-y-2.5 text-sm text-[#9FB3C8]">
              <li><Link href="/enquire" className="transition-colors hover:text-white">Enquire</Link></li>
              <li><Link href="/privacy" className="transition-colors hover:text-white">Privacy policy</Link></li>
              <li><Link href="/terms" className="transition-colors hover:text-white">Terms of use</Link></li>
              {!frontendOnly && (
                <li><Link href="/admin/login" className="transition-colors hover:text-white">Admin login</Link></li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-white/10 pt-6 text-[11px] text-[#5C7288] sm:flex-row sm:items-center sm:justify-between">
          <div>
            © {year} MIRAI Golf View APARTMENT.
            {settings.developerName && <> Developed by {settings.developerName}.</>}
            {settings.contractorName && <> Built by {settings.contractorName}.</>}
          </div>
          <div>All prices in USD. Images and renders are illustrative.</div>
        </div>
      </div>
    </footer>
  );
}
