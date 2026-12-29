import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "MIRAI Golf View APARTMENT — Elevated living in Kimihurura, Kigali",
    template: "%s · MIRAI Golf View APARTMENT",
  },
  description:
    "Eighteen two- and three-bedroom apartments and two penthouses in Kimihurura, Kigali. From $290,000 with a 30/30/30/10 payment plan.",
};

export const viewport: Viewport = {
  themeColor: "#0A1622",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0A1622] text-[#E8EEF5] antialiased">{children}</body>
    </html>
  );
}
