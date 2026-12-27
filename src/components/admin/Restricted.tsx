import Link from "next/link";
import { PageHeader } from "./ui";

/** Shown when a signed-in role opens a module it cannot access. */
export function Restricted({ title, message }: { title: string; message: string }) {
  return (
    <div>
      <PageHeader eyebrow="Access restricted" title={title} description={message} />
      <div className="card p-6 text-sm leading-relaxed text-[#B9C8D8] sm:p-8">
        Your role does not include access to this module. Contact a Super Admin if you need it.{" "}
        <Link href="/admin" className="font-medium text-[#9FD0F2] hover:underline">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
