import type { Metadata } from "next";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";
import ScrollToTop from "@/components/layout/ScrollToTop";

// Space Grotesk for the interface; JetBrains Mono only for machine identifiers
// (test IDs, environments, counts, timestamps).
const sans = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});
const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "QA Hub",
  description:
    "Test cases, automated runs, defects and release readiness for every project and environment, in one place.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="antialiased font-sans">
        <Providers>{children}</Providers>
        <ScrollToTop />
      </body>
    </html>
  );
}
