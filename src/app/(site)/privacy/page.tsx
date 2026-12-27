import type { Metadata } from "next";
import { getSettings } from "@/lib/data";
import { renderMarkdown } from "@/lib/markdown";

export const metadata: Metadata = { title: "Privacy Policy" };
export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const settings = (await getSettings())!;

  return (
    <main className="mx-auto max-w-3xl px-5 py-14 sm:py-20">
      <div className="eyebrow">Legal</div>
      <div
        className="prose-almasi mt-4"
        dangerouslySetInnerHTML={{ __html: renderMarkdown(settings.privacyMd) }}
      />
    </main>
  );
}
