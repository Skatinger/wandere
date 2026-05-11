import type { Metadata } from "next";
import "./globals.css";
import TopNav from "@/components/TopNav";
import PwaRegistration from "@/components/PwaRegistration";

export const metadata: Metadata = {
  title: "Wandere",
  description: "Persönliche Routen-Sammlung für draussen",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="de" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <PwaRegistration />
        <TopNav />
        <div className="flex-1">{children}</div>
      </body>
    </html>
  );
}
