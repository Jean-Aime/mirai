import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "MIRAI Golf View APARTMENT — Elevated living in Kimihurura, Kigali",
    template: "%s · MIRAI Golf View APARTMENT",
  },
  description:
    "Eighteen two- and three-bedroom apartments and two penthouses in Kimihurura, Kigali. From $290,000 with a 50/20/20/10 payment plan.",
};

export const viewport: Viewport = {
  themeColor: "#202321",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=Inter:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="min-h-screen bg-[#0A1622] text-[#E8EEF5] antialiased">{children}</body>
    </html>
  );
}
