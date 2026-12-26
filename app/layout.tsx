import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: "Plane Tracker: live flights on a map",
  description:
    "See aircraft moving live around the world, with routes, altitude, speed and rain radar.",
};

export const viewport: Viewport = {
  themeColor: "#cfe3ee",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={figtree.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
